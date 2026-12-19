using System.Text.Json;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Home;

public sealed partial class HomeView
{
    private List<Modpack>? _demo = null;

#if DEBUG
    /// <summary>
    /// Debug only, with CROWNBIT_DEMO=1: the prototype's sample modpacks (datos.js) with its covers, notices and states, to compare
    /// against it. It wins over the engine's list and never selects, installs or plays anything.
    /// </summary>
    partial void Demo()
    {
        if (Environment.GetEnvironmentVariable("CROWNBIT_DEMO") != "1") return;
        var sin = new Visuals(null, null, null, null, null);
        Modpack M(string id, string nombre, string version, bool lista = false) =>
            new(id, nombre, "Supervivencia nocturna con ruinas, jefes y lunas de sangre.", $"pack://application:,,,/Assets/Demo/cover_{id}.png", "1.21.1", version, lista, null, null, sin);
        _demo = [M("panolis", "Panolis", "v1.0.5", true), M("fulgur", "Fulgur", "v0.17.1", true), M("trworld", "TR world project", "v1.0.0"), M("empanada", "Empanada Craft", "v2.1.0")];
        DemoEstados();
        var fin = DateTimeOffset.UtcNow.AddHours(5).ToString("O");
        Datos.Aplicar(JsonDocument.Parse($$"""
        { "packs": {
            "panolis": { "acceso": {"state":"maintenance","allowed":true,"enLista":true}, "mantenimiento": {"until":"{{fin}}","untilHasTime":true,"allowed":true} },
            "fulgur": { "acceso": {"state":"open","allowed":true,"enLista":true} } },
          "novedades": [
            {"id":"a","severity":"critical","targets":["panolis"],"title":"La luna de sangre ya no perdona","date":"2026-12-16","time":"20:00","version":"1.0.6",
             "body":"Las noches rojas traen oleadas más largas y un jefe nuevo en las ruinas.\n- Lleva *antorchas de sobra*\n- No duermas al raso\n- El jefe suelta el _Corazón carmesí_\n\n1. Junta a tu grupo\n2. Bajen antes de medianoche\n3. Si caen, el botín los espera 5 minutos"},
            {"id":"b","severity":"important","targets":["*"],"title":"Mantenimiento esta noche","date":"2026-12-15","body":"El server se apaga de *03:00 a 05:00*. Guarda tu inventario antes."},
            {"id":"c","severity":"info","targets":["panolis"],"title":"Normas actualizadas","date":"2026-12-01","body":"Se valen las granjas automáticas si las apagas al desconectarte."}
          ] }
        """).RootElement);
        _foco = "trworld";
    }

    partial void DemoEstados()
    {
        if (_demo == null) return;
        _estados["panolis"] = new PackStatus("panolis", true, "1.0.5", "1.0.5", false, false, [], "play");
        _estados["fulgur"] = new PackStatus("fulgur", true, "0.17.1", "0.17.1", false, false, [], "play");
        _estados["trworld"] = new PackStatus("trworld", false, null, "1.0.0", false, false, [], "play");
        _estados["empanada"] = new PackStatus("empanada", true, "2.1.0", "2.1.1", true, false, [], "update");
    }
#endif
}
