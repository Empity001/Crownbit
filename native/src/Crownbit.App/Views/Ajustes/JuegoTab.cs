using Crownbit.App.Services;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Ajustes;

/// <summary>Only the maximum memory, one slider, for the selected modpack.</summary>
internal sealed class JuegoTab : Tab
{
    private JavaSettings? _j;
    private double _gb;

    internal override async Task CargarAsync()
    {
        _j = null;
        _j = await Launcher.Instance.Client.CallAsync<JavaSettings>("settings.java", new { serverId = Launcher.Instance.SelectedId });
        _gb = _j.MaxRAMGb;
    }

    internal override void Llenar(Hoja h)
    {
        if (_j is not { } j) { h.Nota("Cargando…"); return; }
        h.FichasPacks();
        h.Barra("Memoria máxima", $"De {j.AbsoluteMinGb:0.#} a {j.AbsoluteMaxGb:0.#} GB", j.AbsoluteMinGb, j.AbsoluteMaxGb, 0.5,
            () => _gb, v => _gb = v, Guardar, v => $"{v:0.0} GB");
    }

    private async void Guardar()
    {
        if (_j is not { } j || _gb == j.MaxRAMGb) return;
        try { _j = await Launcher.Instance.Client.CallAsync<JavaSettings>("settings.java.set", new { serverId = j.ServerId, minRAMGb = Math.Min(j.MinRAMGb, _gb), maxRAMGb = _gb }); }
        catch (Exception ex) { _gb = j.MaxRAMGb; Launcher.Instance.RaiseNotice(ex.Message); }
        Repintar();
    }
}
