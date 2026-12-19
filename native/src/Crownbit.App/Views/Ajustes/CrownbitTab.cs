using System.Diagnostics;
using System.IO;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Ajustes;

/// <summary>Launcher version and update, "Verificar y reparar", the folders and the last five release notes.</summary>
internal sealed class CrownbitTab : Tab
{
    private ChangelogResult? _notas;
    private string? _estado;

    internal override async Task CargarAsync() => _notas ??= await Launcher.Instance.ChangelogAsync() is { Reason: null } n ? n : null;

    internal override void Llenar(Hoja h)
    {
        var l = Launcher.Instance;
        var nueva = l.Update is { Available: true };
        h.Boton("Versión", _estado ?? $"Crownbit {l.Config?.AppVersion}", nueva ? "Actualizar" : "Buscar actualizaciones", Actualizar);
        h.Boton("Verificar y reparar", l.Game.Busy ? l.Game.Text : $"Comprueba los archivos de {l.Selected?.Name}",
            l.Game.Busy ? $"{l.Game.Percent} %" : "Reparar", () => _ = l.RepairAsync());
        if (l.Config is { } c)
        {
            h.Boton("Carpeta de juego e instancias", c.InstanceDirectory, "Abrir", () => Abrir(c.InstanceDirectory));
            h.Boton("Carpeta de configuración", c.LauncherDirectory, "Abrir", () => Abrir(c.LauncherDirectory));
        }
        if (_notas == null) { h.Nota("Notas: sin conexión o cargando…"); return; }
        foreach (var n in _notas.Entries.Take(5))
            h.Boton($"{n.Version} · {n.Name}", n.Body?.Trim(), "", () => { }, "nota:" + n.Version);
    }

    private async void Actualizar()
    {
        var l = Launcher.Instance;
        try
        {
            if (l.Update is { Available: true }) { _estado = "Descargando la actualización…"; Repintar(); await l.InstallUpdateAsync(); return; }
            _estado = "Buscando actualizaciones…"; Repintar();
            await l.CheckUpdateAsync();
            _estado = l.Update is { Available: true } u ? $"Hay una versión nueva: {u.Version}" : "Estás al día";
        }
        catch (Exception ex) { _estado = ex.Message; }
        Repintar();
    }

    private static void Abrir(string carpeta)
    {
        if (Directory.Exists(carpeta)) Process.Start(new ProcessStartInfo(carpeta) { UseShellExecute = true });
        else Launcher.Instance.RaiseNotice("Esa carpeta todavía no existe.");
    }
}
