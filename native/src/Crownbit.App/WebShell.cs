using System.IO;
using System.Text.Json;
using System.Windows;
using Crownbit.App.Services;
using Crownbit.App.Views.Home;
using EmpiLauncher.Ipc;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace Crownbit.App;

/// <summary>Version B: the approved prototype itself (Assets\Web), fed with the engine's data through puente.js.</summary>
internal sealed class WebShell : Window
{
    private const string Origen = "https://crownbit.local/";
    private readonly WebView2CompositionControl _web = new()
    {
        CreationProperties = new CoreWebView2CreationProperties
        {
            UserDataFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EmpiLauncher.Native", "web"),
            AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required",
        },
    };
    private static Launcher L => Launcher.Instance;
    private TrayIcon? _bandeja;
    private bool _paginaLista, _cerrar, _ocultoPorJuego, _ocupado, _corriendo;
    private long _pidioCerrar;

    public WebShell()
    {
        Title = "Crownbit";
        // no frame and see-through: the page's own opening and closing run over the real desktop
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true;
        Background = System.Windows.Media.Brushes.Transparent;
        Width = 1280; Height = 760; WindowStartupLocation = WindowStartupLocation.CenterScreen; WindowState = WindowState.Maximized;
        Opacity = 0; // until the page says it has painted its first frame
        _web.DefaultBackgroundColor = System.Drawing.Color.Transparent;
        StateChanged += (_, _) => { if (WindowState != WindowState.Minimized) Js("cbVentana", WindowState == WindowState.Maximized); };
        Closing += AlCerrar;
        Content = _web;
        Loaded += async (_, _) => { try { await ArrancarAsync(); } catch (Exception ex) { Fallar("web", ex, "Crownbit no pudo arrancar: " + ex.Message); } };
        Closed += async (_, _) => { _bandeja?.Dispose(); _web.Dispose(); await L.DisposeAsync(); };
    }

    private async Task ArrancarAsync()
    {
        await _web.EnsureCoreWebView2Async();
        var core = _web.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping("crownbit.local", Path.Combine(AppContext.BaseDirectory, "Assets", "Web"), CoreWebView2HostResourceAccessKind.Allow);
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        // only our own page runs in here, and only it may talk to the app
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(Origen, StringComparison.OrdinalIgnoreCase)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.WebMessageReceived += async (_, e) =>
        {
            if (!e.Source.StartsWith(Origen, StringComparison.OrdinalIgnoreCase)) return;
            try { await AtenderAsync(JsonDocument.Parse(e.WebMessageAsJson).RootElement); }
            catch (Exception ex) { App.Log("web message", ex); Avisar(ex.Message); }
        };

        if (Environment.GetEnvironmentVariable("CROWNBIT_DEMO") != "1")
        {
            await L.StartAsync();
            await core.AddScriptToExecuteOnDocumentCreatedAsync("window.__cb = " + JsonSerializer.Serialize(await DatosAsync()) + ";");
            L.Notice += Avisar;
            L.Failure += f => Avisar($"{f.Title}: {f.Message}");
            L.GameChanged += AlCambiarJuego;
            L.Changed += () => Js("cbCuentas", Cuentas());
            L.JavaNeeded += async _ =>
            {
                if (MessageBox.Show(this, "Este modpack necesita Java. ¿Lo instalo?", "Crownbit", MessageBoxButton.YesNo) == MessageBoxResult.Yes) await L.InstallJavaAsync();
            };
        }
        // if the page never reports (demo mode, a script error) the window still shows up
        core.NavigationCompleted += async (_, e) =>
        {
            if (!e.IsSuccess && !_paginaLista) { Fallar("web page", null, "Crownbit no pudo cargar su interfaz: " + e.WebErrorStatus); return; }
            await Task.Delay(4000); Mostrar();
        };
        // without its renderer the see-through window would be an invisible, click-through one
        core.ProcessFailed += (_, e) =>
        {
            if (e.ProcessFailedKind is CoreWebView2ProcessFailedKind.BrowserProcessExited or CoreWebView2ProcessFailedKind.RenderProcessExited)
                Fallar("web process", null, "La interfaz de Crownbit se cerró de la nada.");
        };
        core.Navigate(Origen + "index.html");
    }

    private void Fallar(string donde, Exception? ex, string texto)
    {
        if (_cerrar) return;
        _cerrar = true;
        App.Log(donde, ex ?? new InvalidOperationException(texto));
        MessageBox.Show(texto, "Crownbit");
        Close();
    }

    private void Mostrar()
    {
        if (Opacity == 1) return;
        Opacity = 1;
        _ = TraerAlFrenteAsync();
    }

    /// <summary>
    /// Windows won't let a program that loaded in the background steal the focus: join the foreground window's input queue
    /// for the call, and stay on top while the entrance plays so it is never missed.
    /// </summary>
    private async Task TraerAlFrenteAsync()
    {
        var mia = new System.Windows.Interop.WindowInteropHelper(this).Handle;
        var otro = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
        var yo = GetCurrentThreadId();
        var unido = otro != 0 && otro != yo && AttachThreadInput(yo, otro, true);
        Topmost = true;
        SetForegroundWindow(mia);
        Activate();
        if (unido) AttachThreadInput(yo, otro, false);
        _web.Focus();
        await Task.Delay(2500);
        Topmost = false;
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool AttachThreadInput(uint a, uint b, bool unir);
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr h, int msg, int w, int l);
    [System.Runtime.InteropServices.DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();

    // ---- close, tray ------------------------------------------------------------------------------------------------

    /// <summary>Alt+F4 first runs the page's closing animation (which ends in "cerrar"); with the game busy, closing goes to the tray.</summary>
    private void AlCerrar(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        if (_cerrar) return;
        var ahora = Environment.TickCount64;
        // a second try after 3 s closes anyway: a stuck page must never trap the window
        if (_paginaLista && (_pidioCerrar == 0 || ahora - _pidioCerrar < 3000))
        {
            e.Cancel = true;
            if (_pidioCerrar == 0) { _pidioCerrar = ahora; Js("cbSalir", true); }
        }
    }

    private void Cerrar()
    {
        _pidioCerrar = 0;
        if (L.Game.Running || L.Game.Busy) { ABandeja(); return; }
        _cerrar = true;
        Close();
    }

    private void ABandeja()
    {
        if (_bandeja == null)
        {
            _bandeja = new TrayIcon();
            _bandeja.OpenRequested += VolverDeBandeja;
            _bandeja.StopRequested += () => _ = Intentar(() => L.Client.CallAsync("game.stop"));
            _bandeja.ExitRequested += () => { _cerrar = true; Close(); };
        }
        _bandeja.Show(L.Game.Running ? "Crownbit: Minecraft en marcha" : "Crownbit", L.Game.Running, !L.Game.Busy);
        Hide();
        L.TrimMemory();
    }

    private void VolverDeBandeja()
    {
        _ocultoPorJuego = false;
        Show();
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Maximized;
        _ = TraerAlFrenteAsync();
        _bandeja?.Hide();
        Js("cbVolver", true);
        EnviarJuego();
    }

    private async Task Intentar(Func<Task> accion)
    {
        try { await accion(); }
        catch (Exception ex) { App.Log("web", ex); Avisar(ex.Message); }
    }

    // ---- game -------------------------------------------------------------------------------------------------------

    private void EnviarJuego() => Js("cbJuego", new
    {
        fase = L.Game.Phase, busy = L.Game.Busy, corriendo = L.Game.Running, pct = L.Game.Percent, texto = L.Game.Text,
        rec = L.Game.Received, total = L.Game.Total, bps = L.Game.BytesPerSecond, id = L.SelectedId,
    });

    private async void AlCambiarJuego()
    {
        var antes = (_ocupado, _corriendo);
        (_ocupado, _corriendo) = (L.Game.Busy, L.Game.Running);
        EnviarJuego();
        if (_ocupado) return;
        if (antes._ocupado && L.SelectedId is { } id) await Intentar(() => EnviarVersionAsync(id));
        if (_corriendo && !antes._corriendo)
        {
            await Task.Delay(1100); // the page shows "Minecraft is open" for a moment, then hides
            if (L.Game.Running && IsVisible) { _ocultoPorJuego = true; ABandeja(); }
        }
        else if (!_corriendo && _ocultoPorJuego) VolverDeBandeja();
        else if (!_corriendo && !IsVisible) _bandeja?.Show("Crownbit", false, true);
    }

    private static int Capturas(string id)
    {
        if (L.Config is not { } c) return 0;
        var dir = Path.Combine(c.InstanceDirectory, id, "screenshots");
        return Directory.Exists(dir) ? Directory.GetFiles(dir, "*.png").Length : 0;
    }

    private async Task EnviarVersionAsync(string id)
    {
        var st = await L.Client.CallAsync<PackStatus>("pack.status", new { id });
        Js("cbVersion", new
        {
            id, v = "v" + (st.InstalledVersion ?? st.RemoteVersion), instalada = st.Installed, capturas = Capturas(id),
            act = st is { Installed: true, NeedsUpdate: true } ? new { v = "v" + st.RemoteVersion, forzar = false, mb = 0 } : null,
        });
    }

    private void Js(string funcion, object dato) => _ = _web.CoreWebView2?.ExecuteScriptAsync($"window.{funcion} && window.{funcion}({JsonSerializer.Serialize(dato)})");
    private void Avisar(string texto) => Js("cbAviso", texto);

    private static object Cuentas() => new
    {
        cuenta = L.Account?.DisplayName,
        cuentas = (L.Config?.Accounts.Accounts ?? []).Select(c => new { id = c.Uuid, nombre = c.DisplayName }),
    };

    private async Task AtenderAsync(JsonElement m)
    {
        string S(string n) => m.GetProperty(n).GetString() ?? "";
        async Task Elegir()
        {
            await L.SelectAsync(S("host"));
            if (S("id") != L.SelectedId) await L.ChooseProfileAsync(S("id"));
        }
        switch (S("t"))
        {
            case "listo": _paginaLista = true; Mostrar(); break;
            case "cerrar": Cerrar(); break;
            case "min": WindowState = WindowState.Minimized; break;
            case "arrastrar":
                // restored only: let Windows run its own title-bar drag, so it can go to another screen
                if (WindowState != WindowState.Normal) break;
                ReleaseCapture();
                SendMessage(new System.Windows.Interop.WindowInteropHelper(this).Handle, 0x00A1 /* WM_NCLBUTTONDOWN */, 2 /* HTCAPTION */, 0);
                break;
            case "max":
                if (WindowState == WindowState.Maximized)
                {
                    WindowState = WindowState.Normal;
                    var area = SystemParameters.WorkArea;
                    Width = Math.Min(1280, area.Width); Height = Math.Min(760, area.Height);
                    Left = area.Left + (area.Width - Width) / 2; Top = area.Top + (area.Height - Height) / 2;
                }
                else WindowState = WindowState.Maximized;
                break;
            case "jugar":
                // "Jugar" while it runs would stop the game: only the panel's own button does that
                if (L.Game.Running || L.Game.Busy) break;
                await Elegir();
                await L.PrimaryActionAsync();
                break;
            case "parar": await L.Client.CallAsync("game.stop"); break;
            case "reparar":
                if (L.Game.Running || L.Game.Busy) break;
                await Elegir();
                Avisar("Verificando archivos…"); await L.RepairAsync(); break;
            case "desinstalar_ver":
            {
                var p = await L.UninstallPreviewAsync(Conocido(S("id")));
                Js("cbDesinstalar", new { id = S("id"), mb = (p.GameBytes + p.SavesBytes + p.ScreenshotsBytes) / 1048576 });
                break;
            }
            case "desinstalar":
            {
                var libres = await L.UninstallAsync(Conocido(S("id")), m.GetProperty("personal").GetBoolean());
                await EnviarVersionAsync(S("id"));
                Js("cbDesinstalado", new { mb = libres / 1048576 });
                break;
            }
            case "java": await EnviarJavaAsync(Conocido(S("id"))); break;
            case "memoria":
            {
                var id = Conocido(S("id"));
                var j = await L.Client.CallAsync<JavaSettings>("settings.java", new { serverId = id });
                var gb = m.GetProperty("gb").GetDouble();
                await L.Client.CallAsync("settings.java.set", new { serverId = id, minRAMGb = Math.Min(j.MinRAMGb, gb), maxRAMGb = gb });
                await EnviarJavaAsync(id);
                break;
            }
            case "jvm":
                await L.Client.CallAsync("settings.java.set", new { serverId = Conocido(S("id")), jvmOptions = S("args").Split(' ', StringSplitOptions.RemoveEmptyEntries) });
                break;
            case "autojava": await L.SetAutoJavaAsync(m.GetProperty("v").GetBoolean()); break;
            case "mods": await EnviarModsAsync(Conocido(S("id"))); break;
            case "mod":
                await L.Client.CallAsync("mods.set", new { serverId = Conocido(S("id")), path = m.GetProperty("ruta"), enabled = m.GetProperty("v").GetBoolean() });
                break;
            case "carpeta": Carpeta(S("que"), S("id")); break;
            case "buscarAct":
            {
                var ok = await L.CheckUpdateAsync();
                Js("cbAct", new { ok, v = L.Update?.Version });
                break;
            }
            case "cuenta": await L.UseAccountAsync(S("id")); break;
            case "anadir": await L.LoginAsync(); Js("cbCuentas", Cuentas()); break;
            case "salir": await L.SignOutAsync(); Js("cbCuentas", Cuentas()); break;
        }
    }

    /// <summary>An id from the page is only used when it is one of the distribution's.</summary>
    private static string Conocido(string id) =>
        (L.Distro?.Servers ?? []).Any(s => s.Id == id || s.Profiles?.List?.Any(v => v.Id == id) == true) ? id : throw new InvalidOperationException("Modpack desconocido: " + id);

    private async Task EnviarJavaAsync(string id)
    {
        var j = await L.Client.CallAsync<JavaSettings>("settings.java", new { serverId = id });
        Js("cbJava", new { id, max = j.MaxRAMGb, args = string.Join(' ', j.JvmOptions), auto = L.Prefs?.AutoJava ?? true });
    }

    private async Task EnviarModsAsync(string id)
    {
        var lista = await L.Client.CallAsync<ModsList>("mods.list", new { serverId = id });
        static IEnumerable<ModNode> Todos(IEnumerable<ModNode> n) => n.SelectMany(x => Todos(x.Children ?? []).Prepend(x));
        object Uno(ModNode x) => new { nombre = x.Name, version = x.Version, activo = x.Enabled, ruta = x.Path };
        Js("cbMods", new { id, fijos = Todos(lista.Required).Select(Uno).ToList(), opcionales = Todos(lista.Optional).Select(Uno).ToList() });
    }

    /// <summary>Only these folders, built here: a path never comes from the page.</summary>
    private void Carpeta(string que, string id)
    {
        if (L.Config is not { } c) { Avisar("El motor del launcher no está conectado."); return; }
        var dir = que switch
        {
            "instancia" => Path.Combine(c.InstanceDirectory, Conocido(id)),
            "capturas" => Path.Combine(c.InstanceDirectory, Conocido(id), "screenshots"),
            "instancias" => c.InstanceDirectory,
            "config" => c.LauncherDirectory,
            _ => null,
        };
        if (dir == null || !Directory.Exists(dir)) { Avisar("Todavía no está instalado."); return; }
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(dir) { UseShellExecute = true });
    }

    /// <summary>The page is https: hand it the icon's bytes, whether the distribution points at http, https or a file.</summary>
    private static async Task<string?> ImagenAsync(string? icono)
    {
        if (!Uri.TryCreate(icono, UriKind.Absolute, out var url)) return null;
        try
        {
            using var http = new System.Net.Http.HttpClient { Timeout = TimeSpan.FromSeconds(8), MaxResponseContentBufferSize = 4 << 20 };
            var b = url.IsFile ? await File.ReadAllBytesAsync(url.LocalPath) : await http.GetByteArrayAsync(url);
            var tipo = b is [0x89, 0x50, ..] ? "png" : b is [0xFF, 0xD8, ..] ? "jpeg" : b is [0x47, 0x49, ..] ? "gif" : "webp";
            return $"data:image/{tipo};base64,{Convert.ToBase64String(b)}";
        }
        catch (Exception ex) { App.Log("icono " + url, ex); return null; }
    }

    private static async Task<object> DatosAsync()
    {
        var todos = L.Distro?.Servers ?? [];
        var juegos = new List<object>();
        foreach (var p in todos.Where(s => s.ProfileOf == null))
        {
            var lista = p.Profiles?.List is { Count: > 1 } l ? l.Select(v => (v.Id, v.Name, v.Version)).ToList() : [(p.Id, "Versión", p.Version)];
            var versiones = new List<object>();
            foreach (var (id, nombre, version) in lista)
            {
                PackStatus? st = null;
                try { st = await L.Client.CallAsync<PackStatus>("pack.status", new { id }); } catch (Exception ex) { App.Log("pack.status", ex); }
                versiones.Add(new
                {
                    id, nombre, nota = "", mb = 0, capturas = Capturas(id),
                    ruta = L.Config is { } cfg ? Path.Combine(cfg.InstanceDirectory, id) : "",
                    v = "v" + (st?.InstalledVersion ?? version),
                    instalada = st?.Installed ?? false,
                    act = st is { Installed: true, NeedsUpdate: true } ? new { v = "v" + st.RemoteVersion, forzar = false, mb = 0 } : null,
                });
            }
            juegos.Add(new { id = p.Id, nombre = p.Name, icono = await ImagenAsync(p.Icon), versiones });
        }
        try { await Datos.LeerAsync(); } catch (Exception ex) { App.Log("novedades", ex); }
        var novedades = Datos.Novedades.SelectMany(n => todos.Where(s => s.ProfileOf == null && (n.Targets.Contains("*") || n.Targets.Contains(s.Id))).Select(s => new
        {
            j = s.Id, etq = n.Version ?? s.Name, f = (n.Date ?? n.PublishedAt ?? "").Split('T')[0], h = n.Time, t = n.Title, x = n.Body ?? "",
            nivel = n.Severity == "critical" ? "critica" : n.Severity == "important" ? "importante" : "normal",
        }));
        var c = JsonSerializer.SerializeToElement(Cuentas());
        return new { juegos, novedades = novedades.ToList(), cuenta = c.GetProperty("cuenta"), cuentas = c.GetProperty("cuentas") };
    }
}
