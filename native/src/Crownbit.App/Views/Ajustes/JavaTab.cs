using System.Windows.Controls;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;
using Microsoft.Win32;

namespace Crownbit.App.Views.Ajustes;

/// <summary>Which Java the selected modpack uses, installing it, and the JVM arguments.</summary>
internal sealed class JavaTab : Tab
{
    private JavaSettings? _j;
    private JavaCheck? _c;

    internal override async Task CargarAsync()
    {
        _j = null; _c = null;
        var id = Launcher.Instance.SelectedId;
        if (id == null) return;
        _j = await Launcher.Instance.Client.CallAsync<JavaSettings>("settings.java", new { serverId = id });
        Repintar();
        _c = await Launcher.Instance.CheckJavaAsync(id);
    }

    internal override void Llenar(Hoja h)
    {
        var l = Launcher.Instance;
        if (_j is not { } j) { h.Nota("Cargando…"); return; }
        h.FichasPacks();
        h.Nota($"Java {j.SuggestedMajor} para {l.Selected?.Name}");
        var actual = _c == null ? "Comprobando…" : _c.Current is { Ok: true } u ? $"Java {u.Version} · {u.Path}" : "No instalado";
        h.Boton("Versión de Java", actual, "Buscar…", Elegir);
        if (_c != null && _c.Current is not { Ok: true })
            h.Boton("Instalar Java", l.Game.Busy ? l.Game.Text : null, l.Game.Busy ? $"{l.Game.Percent} %" : "Instalar",
                async () => { if (!l.Game.Busy) try { await l.InstallJavaAsync(j.ServerId, false); } catch (Exception ex) { l.RaiseNotice(ex.Message); } });
        h.Interruptor("Instalar Java automáticamente", "Descarga la versión que pida el modpack", l.Prefs.AutoJava ?? true,
            async v => { try { await l.SetAutoJavaAsync(v); } catch (Exception ex) { l.RaiseNotice(ex.Message); } Repintar(); });
        var args = new TextBox { Text = string.Join(" ", j.JvmOptions) };
        h.Campo("Argumentos", args, () => Guardar(new { serverId = j.ServerId, jvmOptions = args.Text }));
    }

    private void Elegir()
    {
        var d = new OpenFileDialog { Filter = "Java|javaw.exe;java.exe" };
        if (d.ShowDialog() == true && _j != null) Guardar(new { serverId = _j.ServerId, javaExecutable = d.FileName });
    }

    private async void Guardar(object cambio)
    {
        try { await Launcher.Instance.Client.CallAsync("settings.java.set", cambio); await CargarAsync(); }
        catch (Exception ex) { Launcher.Instance.RaiseNotice(ex.Message); }
        Repintar();
    }
}
