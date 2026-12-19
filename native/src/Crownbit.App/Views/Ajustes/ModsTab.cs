using System.Windows.Controls;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Ajustes;

/// <summary>The optional mods of the selected modpack, with a search box.</summary>
internal sealed class ModsTab : Tab
{
    private ModsList? _m;
    private string _busca = "";

    internal override async Task CargarAsync()
    {
        _m = null;
        _m = await Launcher.Instance.Client.CallAsync<ModsList>("mods.list", new { serverId = Launcher.Instance.SelectedId });
    }

    private static IEnumerable<ModNode> Opcionales(IEnumerable<ModNode> nodos) =>
        nodos.SelectMany(n => (n.Required ? [] : new[] { n }).Concat(Opcionales(n.Children)));

    internal override void Llenar(Hoja h)
    {
        if (_m is not { } m) { h.Nota("Cargando…"); return; }
        var todos = Opcionales(m.Required.Concat(m.Optional)).ToList();
        h.FichasPacks();
        h.Nota($"{todos.Count(x => x.Enabled)} de {todos.Count} opcionales activados");
        var caja = new TextBox { Text = _busca };
        h.Campo("Buscar mod", caja, () => _busca = caja.Text.Trim());
        var ver = todos.Where(x => x.Name.Contains(_busca, StringComparison.OrdinalIgnoreCase)).ToList();
        if (ver.Count == 0) h.Nota(todos.Count == 0 ? "Este modpack no tiene mods opcionales." : "Ningún mod coincide.");
        foreach (var x in ver) h.Interruptor(x.Name, x.Version, x.Enabled, v => Cambiar(m, x, v), x.Id);
    }

    private async void Cambiar(ModsList m, ModNode x, bool v)
    {
        try
        {
            await Launcher.Instance.Client.CallAsync("mods.set", new { serverId = m.ServerId, path = x.Path, enabled = v });
            _m = await Launcher.Instance.Client.CallAsync<ModsList>("mods.list", new { serverId = m.ServerId });
        }
        catch (Exception ex) { Launcher.Instance.RaiseNotice(ex.Message); }
        Repintar();
    }
}
