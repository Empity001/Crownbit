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
            UserDataFolder = Path.Combine(App.CarpetaPropia, "web"),
            AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required",
        },
    };
    private static Launcher L => Launcher.Instance;
    private TrayIcon? _bandeja;
    private bool _paginaLista, _cerrar, _ocultoPorJuego, _ocupado, _corriendo, _lanzando, _pararAlLanzar, _parando;
    private long _pidioCerrar;

    public WebShell()
    {
        Title = "Crownbit";
        // no frame and see-through: the page's own opening and closing run over the real desktop
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true;
        Background = System.Windows.Media.Brushes.Transparent;
        Width = 1280; Height = 760; WindowStartupLocation = WindowStartupLocation.CenterScreen; WindowState = WindowState.Maximized;
        Opacity = 0; // until the page says it has painted its first frame
        var carga = new VentanaCarga();   // meanwhile, something on screen
        _carga = carga; carga.Show();
        Closed += (_, _) => _carga?.Close();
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
        core.AddWebResourceRequestedFilter(Fotos + "*", CoreWebView2WebResourceContext.Image);
        core.WebResourceRequested += ServirCaptura;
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
            (_ocupado, _corriendo) = (L.Game.Busy, L.Game.Running);   // a Minecraft left open by another session is not "just started"
            L.GameChanged += AlCambiarJuego;
            L.Changed += () => { Js("cbCuentas", Cuentas()); _ = Intentar(CarasAsync); };
            L.JavaNeeded += n => { if (!IsVisible) VolverDeBandeja(); Js("cbPideJava", new { id = n.ServerId, major = n.SuggestedMajor }); };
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

    private bool _yaBuscada, _instalando;

    private Services.SteamMando? _steam;

    private void ConectarSteam()
    {
        if (_steam is not null || Environment.GetEnvironmentVariable("CROWNBIT_DEMO") == "1") return;
        _steam = new Services.SteamMando();
        if (!_steam.Iniciar()) return;   // no Steam: the page reads the pad by itself
        var reloj = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        reloj.Tick += (_, _) => Js("cbMandoSteam", new { fam = _steam.Familia() });
        reloj.Start();
        Closed += (_, _) => { reloj.Stop(); _steam.Dispose(); };
    }

    /// <summary>Release notes as published on GitHub. Without a network there are none to show, and none are made up.</summary>
    private async Task NotasAsync()
    {
        var c = await L.ChangelogAsync();
        if (c.Entries.Count > 0) Js("cbNotas", c.Entries.Select(e => new { version = e.Version, name = e.Name, date = e.Date, body = e.Body }));
    }

    private async Task BuscarAlArrancarAsync()
    {
        if (_yaBuscada || Environment.GetEnvironmentVariable("CROWNBIT_DEMO") == "1") return;
        _yaBuscada = true;
        await Task.Delay(3000);   // let the entrance finish
        L.NoticesChanged += () => _ = Intentar(AvisosAsync);
        L.GameCrashed += fin => Dispatcher.BeginInvoke(() => _ = Intentar(FalloAsync));
        L.Changed += () => Jugadores();
        var cada = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMinutes(1) };
        cada.Tick += (_, _) => _ = L.RefreshStatusAsync();
        cada.Start();
        Closed += (_, _) => cada.Stop();
        EnviarAjustes();
        _ = L.RefreshStatusAsync();
        var vivo = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(30) };   // live modpacks
        vivo.Tick += (_, _) => _ = SondearAsync();
        vivo.Start();
        Closed += (_, _) => vivo.Stop();
        _ = SondearAsync();   // the first look only sets what later ones are compared with
        var reloj = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMinutes(5) };
        reloj.Tick += (_, _) => _ = Intentar(() => L.RefreshNoticesAsync());
        reloj.Start();
        Closed += (_, _) => reloj.Stop();
        await L.RefreshNoticesAsync();
        if (await L.CheckUpdateAsync() && L.Update?.Current?.EndsWith("native-dev") != true) OfrecerActualizacion(pedida: false);   // a test build would install the published one over the real app
    }

    private bool _sondeando;

    /// <summary>Every 30 s: did the published modpacks change? Only then they are read again, with a frame around the window. Never bothers the player.</summary>
    private async Task SondearAsync()
    {
        if (_sondeando || _cerrar || !L.Connected) return;
        _sondeando = true;
        try
        {
            var r = await L.PollDistroAsync();
            if (!r.Cambio) return;
            Js("cbRecarga", true);
            var visible = Task.Delay(1500);   // long enough to be seen
            try
            {
                await L.ReloadDistroAsync();
                await L.RefreshNoticesAsync();
                var juegos = await JuegosAsync();
                Js("cbJuegos", new { juegos, novedades = await NovedadesAsync(), nuevos = r.Nuevos ?? [], quitados = r.Quitados ?? [], cambiados = r.Cambiados ?? [] });
                await AvisosAsync();   // after cbJuegos: a modpack that is new gets its maintenance too
            }
            finally { await visible; Js("cbRecarga", false); }
        }
        catch (Exception ex) { App.Log("modpacks en vivo", ex); }
        finally { _sondeando = false; }
    }

    /// <summary>Maintenance (global and per modpack) and the minimum version, as the engine reads them from avisos.json.</summary>
    private async Task AvisosAsync()
    {
        Js("cbAvisos", await L.Client.CallAsync<JsonElement>("notices.get"));
        if (L.ActiveNotices.FirstOrDefault() is { } n) Js("cbAvisoSuelto", new { id = n.Id, titulo = n.Title, texto = n.Summary });
    }

    private Services.ReportePendiente? _reporte;

    private async Task FalloAsync()
    {
        var r = await L.BuildReportAsync(L.SelectedId);
        _reporte = new(r.Text, r.Code);
        Show(); Activate();
        Js("cbFallo", new { texto = r.Text });
    }

    private void EnviarAjustes() { if (L.Config is { } c) Js("cbAjustes", c.Settings); }

    private void Jugadores()
    {
        if (L.Status is not { } s || L.SelectedId is not { } id) return;
        Js("cbJugadores", new { id, texto = !s.Online ? "Servidor apagado" : s.Players is { } p ? $"{p.Online} de {p.Max}" : "En línea" });
    }

    private void OfrecerActualizacion(bool pedida)
    {
        if (L.Update is not { } u || L.Game.Running || L.Game.Busy) return;
        Js("cbNueva", new { v = u.Version, actual = u.Current, pedida });
    }

    private async Task InstalarActualizacionAsync()
    {
        if (_instalando) return;
        _instalando = true;
        void Avance(long r, long t) => Dispatcher.BeginInvoke(() => Js("cbActProg", new { r, t }));
        L.UpdateProgress += Avance;
        var ok = false;
        try
        {
            ok = await L.InstallUpdateAsync();
            Js("cbActFin", new { ok });
            if (ok) { await Task.Delay(1500); _cerrar = true; Close(); }
        }
        catch (Exception ex) { App.Log("actualizar", ex); Js("cbActFin", new { ok = false }); }
        finally { L.UpdateProgress -= Avance; _instalando = false; }
    }

    private VentanaCarga? _carga;

    private void Mostrar()
    {
        _carga?.Close(); _carga = null;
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

    /// <summary>What the player picked when closing: "bandeja" keeps everything running by the clock, anything else closes all of it.</summary>
    private async Task CerrarAsync(string modo)
    {
        _pidioCerrar = 0;
        if (modo == "bandeja") { _ocultoPorJuego = false; ABandeja(); return; }
        await SalirDelTodoAsync(forzar: modo == "forzar");
    }

    /// <summary>Asks Minecraft to close (it saves). False if it did not: the page asks the player whether to force it or keep waiting.</summary>
    private async Task<bool> PararAsync(bool forzar = false, bool saliendo = false)
    {
        var r = await L.Client.CallAsync<JsonElement>("game.stop", new { force = forzar }, TimeSpan.FromSeconds(60));
        if (!(r.TryGetProperty("unresponsive", out var u) && u.GetBoolean())) return true;
        if (saliendo) _cerrar = false;
        if (saliendo || !IsVisible) VolverDeBandeja();
        Js("cbSinRespuesta", new { saliendo, forzado = forzar });
        return false;
    }

    /// <summary>The download is left paused and Minecraft is closed (never forced without the player's say-so); then the window goes.</summary>
    private async Task SalirDelTodoAsync(bool forzar = false)
    {
        if (_cerrar) return;
        _cerrar = true;
        _ocultoPorJuego = false;
        _abriendo?.Retirar();
        Hide();
        _bandeja?.Hide();
        try { if (L.Connected) await L.Client.CallAsync("game.pause", timeout: TimeSpan.FromSeconds(60)); } catch (Exception ex) { App.Log("salir: pausa", ex); }
        try { if (L.Connected && !await PararAsync(forzar, saliendo: true)) return; } catch (Exception ex) { App.Log("salir: stop", ex); }
        Close();
    }

    /// <summary>A second Crownbit was opened: this one comes forward instead.</summary>
    public void Traer()
    {
        if (_cerrar) return;
        if (!_paginaLista && Opacity == 0) { _carga?.Activate(); return; }
        VolverDeBandeja();
    }

    private void ABandeja()
    {
        if (_bandeja == null)
        {
            _bandeja = new TrayIcon();
            _bandeja.OpenRequested += () => VolverDeBandeja();
            _bandeja.StopRequested += () => _ = Intentar(() => PararAsync());
            _bandeja.ExitRequested += () => _ = Intentar(() => SalirDelTodoAsync());
        }
        _bandeja.Show(L.Game.Running ? "Crownbit: Minecraft en marcha" : "Crownbit", L.Game.Running, true);
        Hide();
        L.TrimMemory();
    }

    /// <param name="deJuego">Minecraft just closed: the window stays invisible until the page plays its short entrance.</param>
    private void VolverDeBandeja(bool deJuego = false)
    {
        _ocultoPorJuego = false;
        _abriendo?.Retirar();   // the launcher is back: nothing left to announce
        if (deJuego) { Opacity = 0; _ = Task.Delay(2500).ContinueWith(_ => Dispatcher.BeginInvoke(Mostrar)); } // never left invisible
        Show();
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Maximized;
        if (!deJuego) _ = TraerAlFrenteAsync(); // otherwise Mostrar does it
        _bandeja?.Hide();
        Js("cbVolver", new { rapido = deJuego });
        EnviarJuego();
    }

    private async Task SiNoArrancoAsync()
    {
        try { if ((await L.Client.CallAsync<GameStatus>("game.status")).Phase != "idle") return; }
        catch (Exception ex) { App.Log("game.status", ex); }
        Js("cbNoArranco", true);
    }

    private async Task Intentar(Func<Task> accion)
    {
        try { await accion(); }
        catch (Exception ex) { App.Log("web", ex); Avisar(ex.Message); }
    }

    // ---- game -------------------------------------------------------------------------------------------------------

    private void EnviarJuego() => Js("cbJuego", new
    {
        modo = L.Game.Mode, fase = L.Game.Phase, busy = L.Game.Busy, corriendo = L.Game.Running, pct = L.Game.Percent, texto = L.Game.Text,
        rec = L.Game.Received, total = L.Game.Total, bps = L.Game.BytesPerSecond,
        id = L.Game.Phase is "running" or "stopping" ? L.Game.ServerId ?? L.SelectedId : L.SelectedId,
    });

    private async void AlCambiarJuego()
    {
        var antes = (_ocupado, _corriendo);
        (_ocupado, _corriendo) = (L.Game.Busy, L.Game.Running);
        var seguia = _parando;   // "running" again after "stopping": it did not close, the launcher stays where the player is
        _parando = L.Game.Phase == "stopping";
        EnviarJuego();
        if (L.Game.Phase != "running") _abriendo?.Retirar();   // closed, crashed or being stopped
        if (_ocupado) return;
        if (antes._ocupado && L.SelectedId is { } id) await Intentar(() => EnviarVersionAsync(id));
        if (_corriendo && !antes._corriendo && !seguia)
        {
            await Task.Delay(1100); // the page shows "Minecraft is open" for a moment, then hides
            if (L.Game.Running && IsVisible) { _ocultoPorJuego = true; ABandeja(); await AvisarAperturaAsync(); }
        }
        else if (!_corriendo && _ocultoPorJuego) VolverDeBandeja(deJuego: true);
        else if (!_corriendo && !IsVisible && !_cerrar) _bandeja?.Show("Crownbit", false, true);
    }

    private VentanaAbriendo? _abriendo;

    /// <summary>Java is up but Minecraft's window takes a while: a corner notice says so until it shows.</summary>
    private async Task AvisarAperturaAsync()
    {
        try
        {
            var pid = (await L.Client.CallAsync<GameStatus>("game.status")).Pid;
            if (pid is not { } p || !_ocultoPorJuego || _cerrar || L.Game.Phase != "running") return;
            _abriendo?.Retirar();
            _abriendo = new VentanaAbriendo(p, _ => { _abriendo = null; L.TrimMemory(); });
            _abriendo.Show();
        }
        catch (Exception ex) { App.Log("aviso de apertura", ex); }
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
            id, v = "v" + (st.InstalledVersion ?? st.RemoteVersion), instalada = st.Installed, capturas = Capturas(id), pausa = st.Paused,
            act = st is { Installed: true, NeedsUpdate: true } ? new { v = "v" + st.RemoteVersion, forzar = false, mb = 0 } : null,
        });
    }

    private void Js(string funcion, object dato) => _ = _web.CoreWebView2?.ExecuteScriptAsync($"window.{funcion} && window.{funcion}({JsonSerializer.Serialize(dato)})");
    private void Avisar(string texto) => Js("cbAviso", texto);

    private static readonly System.Net.Http.HttpClient Mojang = new() { Timeout = TimeSpan.FromSeconds(15) };
    private readonly Dictionary<string, string> _pieles = [];   // account name -> its skin as a data URI

    /// <summary>The real skin of each Microsoft account, asked to Mojang once per run; without it the sample face stays.</summary>
    private async Task CarasAsync()
    {
        foreach (var c in (L.Config?.Accounts.Accounts ?? []).Where(c => c.Type == "microsoft").ToList())
        {
            if (_pieles.ContainsKey(c.DisplayName)) continue;
            try
            {
                using var perfil = JsonDocument.Parse(await Mojang.GetStringAsync("https://sessionserver.mojang.com/session/minecraft/profile/" + c.Uuid.Replace("-", "")));
                var b64 = perfil.RootElement.GetProperty("properties")[0].GetProperty("value").GetString()!;
                using var texturas = JsonDocument.Parse(Convert.FromBase64String(b64));
                var url = new Uri(texturas.RootElement.GetProperty("textures").GetProperty("SKIN").GetProperty("url").GetString()!);
                if (url.Host != "textures.minecraft.net") continue;
                var png = await Mojang.GetByteArrayAsync("https://textures.minecraft.net" + url.AbsolutePath);
                _pieles[c.DisplayName] = "data:image/png;base64," + Convert.ToBase64String(png);
            }
            catch (Exception) { /* offline or no skin of their own */ }
        }
        Js("cbCaras", _pieles);
    }

    private static object Cuentas() => new
    {
        cuenta = L.Account?.DisplayName,
        cuentas = (L.Config?.Accounts.Accounts ?? []).Select(c => new { id = c.Uuid, nombre = c.DisplayName, sinConexion = c.Type == "offline", piel = c.Skin?.Id, frente = Frente(c.Skin?.Front) }),
    };

    /// <summary>The offline skin's preview as a data URI; only a file of the launcher's own skins folder is ever read.</summary>
    private static string? Frente(string? archivo)
    {
        if (archivo is null || L.Config is not { } c) return null;
        try
        {
            var dentro = Path.GetFullPath(Path.Combine(c.LauncherDirectory, "skins")) + Path.DirectorySeparatorChar;
            var ruta = Path.GetFullPath(archivo);
            return ruta.StartsWith(dentro, StringComparison.OrdinalIgnoreCase) ? "data:image/png;base64," + Convert.ToBase64String(File.ReadAllBytes(ruta)) : null;
        }
        catch (Exception ex) { App.Log("skin", ex); return null; }
    }

    /// <summary>The offline player's skin, from what was typed or pasted. The answer (or why not) goes to the accounts sheet.</summary>
    private async Task PonerPielAsync(string texto)
    {
        try
        {
            var leida = await L.ParseSkinAsync(texto);
            if (!leida.Valid) { Js("cbPiel", new { ok = false, error = leida.Reason }); return; }
            var vista = await L.FetchSkinAsync(texto);
            var error = await L.ApplySkinAsync(vista.Id);
            Js("cbPiel", new { ok = error == null, id = vista.Id, error });
        }
        catch (Exception ex) { App.Log("piel", ex); Js("cbPiel", new { ok = false, error = ex.Message }); }
    }

    private readonly HashSet<string> _midiendo = [];

    /// <summary>The disk numbers of one modpack, in MB. One measure at a time each: counting a big folder takes a while.</summary>
    private async Task EnviarDiscoAsync(string id)
    {
        if (!_midiendo.Add(id)) return;
        try
        {
            var d = await L.PackSizeAsync(id);
            static long Mb(long bytes) => (long)Math.Ceiling(bytes / 1048576.0);
            Js("cbDisco", new { id, usado = Mb(d.UsedBytes), necesario = Mb(d.NeededBytes), libre = d.FreeBytes / 1048576 });
        }
        catch (Exception ex) { App.Log("disco " + id, ex); }   // a modpack that just left the index: nothing to say
        finally { _midiendo.Remove(id); }
    }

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
            case "listo":   // every entrance of the page ends up here
                var primera = !_paginaLista;
                _paginaLista = true; Mostrar(); Js("cbArranque", true);   // the startup sound, now that the window is visible
                if (primera && L.Game.Running) EnviarJuego();   // a Minecraft left open: say which one, with its way to close it
                if (primera) { _ = Intentar(NotasAsync); _ = Intentar(BuscarAlArrancarAsync); _ = Intentar(CarasAsync); ConectarSteam(); }
                break;
            case "cerrar": await CerrarAsync(S("modo")); break;
            case "preguntando": _pidioCerrar = 0; break;   // the page is asking the player: not stuck
            case "pref": if (S("k") == "alCerrar") Services.NativeSettings.AlCerrar = S("v"); break;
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
            case "ajuste":
            {
                var k = S("k");
                if (k is not ("gameWidth" or "gameHeight" or "fullscreen" or "autoConnect" or "launchDetached")) break;
                await L.Client.CallAsync("config.set", new { key = k, value = m.GetProperty("v") });
                await L.RefreshConfigAsync();
                break;
            }
            case "leido": await L.MarkNoticeAsync(S("id"), "closed"); break;
            case "informe":   // nothing is ever sent: the player copies it or saves it to a file
            {
                var texto = _reporte?.Texto is { } hecho && S("como") == "copiar" ? hecho : (await L.BuildReportAsync(L.SelectedId)).Text;
                if (S("como") == "copiar") { Clipboard.SetText(texto); Avisar("Informe copiado."); break; }
                var guardar = new Microsoft.Win32.SaveFileDialog { Filter = "Texto (*.txt)|*.txt", FileName = $"crownbit-informe-{DateTime.Now:yyyyMMdd-HHmm}.txt", Title = "Guardar informe" };
                if (guardar.ShowDialog(this) != true) break;
                await File.WriteAllTextAsync(guardar.FileName, texto);
                Avisar("Informe guardado.");
                break;
            }
            case "offline":
            {
                if (await L.UseOfflineAsync(S("nombre")) is { } motivo) { Avisar(motivo); break; }
                if (S("piel") is { Length: > 0 } piel)
                {
                    await PonerPielAsync(piel);   // the account is already in use: a bad skin only says why
                }
                Js("cbCuentas", Cuentas());
                break;
            }
            case "piel": await PonerPielAsync(S("texto")); break;
            case "pielQuitar":
                await L.ClearSkinAsync();
                Js("cbPiel", new { ok = true });
                break;
            case "disco": await EnviarDiscoAsync(S("id")); break;
            case "quitarCuenta":
            {
                if (L.Game.Running || L.Game.Busy) { Avisar("Cierra Minecraft antes de quitar una cuenta."); break; }
                var id = S("id");
                if (L.Config?.Accounts.Accounts.Any(c => c.Uuid == id) != true) break;
                if (await L.RemoveAccountAsync(id)) Avisar("Cuenta quitada.");
                Js("cbCuentas", Cuentas());
                break;
            }
            case "elegirJava":
            {
                var dialogo = new Microsoft.Win32.OpenFileDialog { Filter = "Java (javaw.exe; java.exe)|javaw.exe;java.exe", Title = "Elige tu Java" };
                if (dialogo.ShowDialog(this) != true) break;
                var id = Conocido(S("id"));
                await L.Client.CallAsync("settings.java.set", new { serverId = id, javaExecutable = dialogo.FileName });
                await EnviarJavaAsync(id);
                break;
            }
            case "jugar":
            case "instalar":   // downloads only: the engine never opens the game in this mode
                try
                {
                    // "Jugar" while it runs would stop the game: only the panel's own button does that
                    if (L.Game.Running || L.Game.Busy) { Avisar(L.Game.Running ? "Minecraft ya está abierto." : "Espera a que termine la descarga en marcha, o páusala."); if (S("t") == "jugar") Js("cbNoArranco", true); break; }
                    await Elegir();
                    var acceso = L.Access(L.SelectedId);
                    if (Services.Launcher.BlocksPlaying(acceso))
                    {
                        Avisar(acceso.Message ?? acceso.State switch { "upcoming" => "Este modpack todavía no se estrena.", "retired" => "Este modpack ya se retiró.", "maintenance" => "Está en mantenimiento.", _ => "Necesitas actualizar Crownbit." });
                        break;
                    }
                    if (S("t") == "jugar") { _lanzando = true; _pararAlLanzar = false; }
                    await L.PrimaryActionAsync(S("t") == "instalar" ? "install" : "auto");
                    // Cancelar pressed before the engine had the request (choosing the modpack takes a moment): stop what just started
                    if (S("t") == "jugar" && _pararAlLanzar) await PararAsync();
                }
                // the page is showing its loading screen: if nothing started, it has to take it down
                finally { if (S("t") == "jugar") { _lanzando = false; await SiNoArrancoAsync(); } }
                break;
            case "parar":
                if (_lanzando) _pararAlLanzar = true;
                await PararAsync(m.TryGetProperty("forzar", out var f) && f.GetBoolean());
                break;
            case "cancelar":
            {
                var id = Conocido(S("id"));
                try { await L.Client.CallAsync("game.cancel", new { serverId = id }, TimeSpan.FromMinutes(2)); }
                catch (Exception ex) { App.Log("cancelar", ex); Avisar(ex.Message); Js("cbCancelado", new { id, fallo = true }); break; }
                Js("cbCancelado", new { id });
                await EnviarVersionAsync(id);
                break;
            }
            case "pausar":
            {
                var id = Conocido(S("id"));
                var r = await L.Client.CallAsync("game.pause", timeout: TimeSpan.FromMinutes(2));
                Js("cbPausado", new { id, paused = r.GetProperty("paused").GetBoolean() });
                await EnviarVersionAsync(id);
                break;
            }
            case "reanudar":
            {
                var id = Conocido(S("id"));
                if (L.Game.Running || L.Game.Busy) { Avisar("Espera a que termine lo que está en marcha."); await EnviarVersionAsync(id); break; }
                await Elegir();
                try { await L.Client.CallAsync("game.resume", new { serverId = id }); }
                catch (EngineException ex) { Avisar(ex.Message); await EnviarVersionAsync(id); }
                break;
            }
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
            case "ficha": await EnviarFichaAsync(Conocido(S("id"))); break;
            case "instalarJava": await L.InstallJavaAsync(); break;
            case "noJava": await L.Client.CallAsync("java.dismiss"); break;
            case "javaAuto":
            {
                var id = Conocido(S("id"));
                await L.Client.CallAsync("settings.java.set", new { serverId = id, javaExecutable = "" });
                await EnviarJavaAsync(id);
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
            case "galeria": EnviarGaleria(); break;
            case "captura": Captura(S("que"), Conocido(S("id")), S("n")); break;
            case "buscarAct":
            {
                var ok = await L.CheckUpdateAsync();
                Js("cbAct", new { ok, v = L.Update?.Version });
                OfrecerActualizacion(pedida: true);
                break;
            }
            case "instalarAct": await InstalarActualizacionAsync(); break;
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
        Js("cbJava", new { id, max = j.MaxRAMGb, args = string.Join(' ', j.JvmOptions), auto = L.Prefs?.AutoJava ?? true, major = j.SuggestedMajor, ruta = j.JavaExecutable, rec = j.RecommendedRAMGb });
    }

    /// <summary>The real numbers of the detail panel. Each one on its own: what cannot be read stays empty, never made up.</summary>
    private async Task EnviarFichaAsync(string id)
    {
        static async Task<T?> Pedir<T>(string metodo, object datos) where T : class
        {
            try { return await L.Client.CallAsync<T>(metodo, datos, TimeSpan.FromSeconds(60)); }
            catch (Exception ex) { App.Log("ficha " + metodo, ex); return null; }
        }
        var jugado = await Pedir<PlaytimeResult>("stats.playtime", new { serverId = id, days = 366 });
        var lista = await Pedir<ModsList>("mods.list", new { serverId = id });
        var memoria = await Pedir<JavaSettings>("settings.java", new { serverId = id });
        var java = await Pedir<JavaCheck>("java.check", new { serverId = id });
        static IEnumerable<ModNode> Todos(IEnumerable<ModNode> n) => n.SelectMany(x => Todos(x.Children ?? []).Prepend(x));
        var opcionales = lista == null ? null : Todos(lista.Optional).ToList();
        Js("cbFicha", new
        {
            id,
            ultima = jugado?.Days.LastOrDefault(d => d.Seconds > 0)?.Date,
            segundos = jugado?.TotalSeconds,
            mods = opcionales == null ? null : new { total = opcionales.Count, activos = opcionales.Count(m => m.Enabled) },
            memoria = memoria?.MaxRAMGb,
            recomendada = memoria?.RecommendedRAMGb,
            mc = L.Distro?.Servers.FirstOrDefault(s => s.Id == id)?.MinecraftVersion,
            java = java == null ? null : new { major = java.Required.Major, ok = java.Current?.Ok == true || java.Found != null, auto = java.AutoInstall },
        });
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

    // ---- gallery ----------------------------------------------------------------------------------------------------

    private const string Fotos = "https://capturas.crownbit.local/";   // /m/<id>/<file> thumbnail, /g/<id>/<file> full picture
    private readonly SemaphoreSlim _miniaturas = new(2);

    private async void ServirCaptura(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        using var espera = e.GetDeferral();
        var entorno = _web.CoreWebView2.Environment;
        try
        {
            var partes = new Uri(e.Request.Uri).AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries).Select(Uri.UnescapeDataString).ToArray();
            if (partes is [var talla and ("m" or "g"), var id, var nombre] && L.Config is { } c && Galeria.Resolver(c.InstanceDirectory, Conocido(id), nombre) is { } ruta)
            {
                await _miniaturas.WaitAsync();
                byte[] bytes;
                try { bytes = await Task.Run(() => talla == "m" ? Galeria.Miniatura(ruta) : File.ReadAllBytes(ruta)); }
                finally { _miniaturas.Release(); }
                e.Response = entorno.CreateWebResourceResponse(new MemoryStream(bytes), 200, "OK",
                    $"Content-Type: image/{(talla == "m" ? "jpeg" : "png")}\nCache-Control: max-age=31536000");
                return;
            }
        }
        catch (Exception ex) { App.Log("captura", ex); }
        e.Response = entorno.CreateWebResourceResponse(null, 404, "Not Found", "");
    }

    /// <summary>One catalogue per modpack: all its profiles together, each in its own section, the most recent section first.</summary>
    private void EnviarGaleria()
    {
        if (L.Config is not { } c) { Js("cbGaleria", Array.Empty<object>()); return; }
        var packs = (L.Distro?.Servers ?? []).Where(s => s.ProfileOf == null).Select(p =>
        {
            var lista = p.Profiles?.List is { Count: > 1 } l ? l.Select(v => (v.Id, v.Name)).ToList() : [(p.Id, p.Name)];
            var perfiles = lista.Select(v => (v.Id, v.Name, Fotos: Galeria.Listar(c.InstanceDirectory, v.Id)))
                .Where(v => v.Fotos.Count > 0).OrderByDescending(v => v.Fotos[0].T).ToList();
            return new
            {
                id = p.Id, nombre = p.Name, varios = lista.Count > 1, ultima = perfiles.Count > 0 ? perfiles[0].Fotos[0].T : DateTime.MinValue,
                perfiles = perfiles.Select(v => new { id = v.Id, nombre = v.Name, fotos = v.Fotos.Select(f => new { n = f.N, v = f.V.ToString(), t = f.T.ToString("yyyy-MM-dd'T'HH:mm") }) }),
            };
        }).OrderByDescending(p => p.ultima);
        Js("cbGaleria", packs);
    }

    /// <summary>What can be done with one capture. The page names it; the path is built and checked in Galeria.</summary>
    private void Captura(string que, string id, string nombre)
    {
        if (L.Config is not { } c || Galeria.Resolver(c.InstanceDirectory, id, nombre) is not { } ruta)
        {
            Avisar("Esa captura ya no está.");
            EnviarGaleria();
            return;
        }
        switch (que)
        {
            case "copiar":
                Clipboard.SetImage(Galeria.Imagen(ruta));
                Avisar("Imagen copiada.");
                break;
            case "guardar":
                var guardar = new Microsoft.Win32.SaveFileDialog { Filter = "Imagen PNG (*.png)|*.png", FileName = nombre, Title = "Guardar una copia" };
                if (guardar.ShowDialog(this) != true) break;
                if (!string.Equals(Path.GetFullPath(guardar.FileName), ruta, StringComparison.OrdinalIgnoreCase)) File.Copy(ruta, guardar.FileName, overwrite: true);
                Avisar("Copia guardada.");
                break;
            case "carpeta":
                System.Diagnostics.Process.Start("explorer.exe", $"/select,\"{ruta}\"");
                break;
            case "borrar":
                Galeria.APapelera(ruta);
                var quedo = File.Exists(ruta);
                Avisar(quedo ? "No pude eliminar la captura." : "Captura enviada a la Papelera.");
                if (!quedo) Js("cbCapturaBorrada", new { id, n = nombre });
                _ = Intentar(() => EnviarVersionAsync(id));
                break;
        }
    }

    /// <summary>The page is https: hand it the icon's bytes, whether the distribution points at http, https or a file.</summary>
    private static async Task<string?> ImagenAsync(string? icono)
    {
        if (!Uri.TryCreate(icono, UriKind.Absolute, out var url)) return null;
        // the same address can hold another picture after a change: go past any cache, and keep the last one if it cannot be read
        if (!url.IsFile) url = new Uri(ConVersion(url.AbsoluteUri, DateTime.UtcNow.Ticks.ToString())!);
        try
        {
            using var http = new System.Net.Http.HttpClient { Timeout = TimeSpan.FromSeconds(8), MaxResponseContentBufferSize = 4 << 20 };
            var b = url.IsFile ? await File.ReadAllBytesAsync(url.LocalPath) : await http.GetByteArrayAsync(url);
            var tipo = b is [0x89, 0x50, ..] ? "png" : b is [0xFF, 0xD8, ..] ? "jpeg" : b is [0x47, 0x49, ..] ? "gif" : "webp";
            return _iconos[icono!] = $"data:image/{tipo};base64,{Convert.ToBase64String(b)}";
        }
        catch (Exception ex) { App.Log("icono " + url, ex); return _iconos.GetValueOrDefault(icono!); }
    }

    private static readonly Dictionary<string, string> _iconos = [];

    /// <summary>A picture that keeps its name keeps its address: its hash in the query makes the page load the new one.</summary>
    private static string? ConVersion(string? url, string? v) =>
        url is null || v is null || !url.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? url : url + (url.Contains('?') ? "&v=" : "?v=") + Uri.EscapeDataString(v);

    private static async Task<List<object>> JuegosAsync()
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
                    instalada = st?.Installed ?? false, pausa = st?.Paused ?? false,
                    act = st is { Installed: true, NeedsUpdate: true } ? new { v = "v" + st.RemoteVersion, forzar = false, mb = 0 } : null,
                });
            }
            juegos.Add(new { id = p.Id, nombre = p.Name, desc = p.Description, icono = await ImagenAsync(p.Icon), banner = ConVersion(p.Visuals?.Banner?.Url, p.Visuals?.Banner?.Md5), fondo = ConVersion(p.Visuals?.Background?.Url, p.Visuals?.Background?.Md5), versiones });
        }
        return juegos;
    }

    private static async Task<List<object>> NovedadesAsync()
    {
        var todos = L.Distro?.Servers ?? [];
        try { await Datos.LeerAsync(); } catch (Exception ex) { App.Log("novedades", ex); }
        return Datos.Novedades.SelectMany(n => todos.Where(s => s.ProfileOf == null && (n.Targets.Contains("*") || n.Targets.Contains(s.Id))).Select(s => new
        {
            j = s.Id, etq = n.Version ?? s.Name, f = (n.Date ?? n.PublishedAt ?? "").Split('T')[0], h = n.Time, t = n.Title, x = n.Body ?? "",
            nivel = n.Severity == "critical" ? "critica" : n.Severity == "important" ? "importante" : "normal",
        })).ToList<object>();
    }

    private static async Task<object> DatosAsync()
    {
        var juegos = await JuegosAsync();
        var novedades = await NovedadesAsync();
        var c = JsonSerializer.SerializeToElement(Cuentas());
        var carpetas = L.Config is { } dirs ? new { instancias = dirs.InstanceDirectory, datos = dirs.LauncherDirectory } : null;
        return new { version = EngineLocator.InstalledVersion(), alCerrar = Services.NativeSettings.AlCerrar, carpetas, juegos, novedades, cuenta = c.GetProperty("cuenta"), cuentas = c.GetProperty("cuentas") };
    }
}
