using System.IO;
using System.Text.Json;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Home;

internal sealed record Acceso(string State, bool Allowed, bool? EnLista, string? Message);
internal sealed record Mantenimiento(string? Message, string? Until, bool UntilHasTime, bool Allowed);
internal sealed record EstadoPack(Acceso Acceso, Mantenimiento? Mantenimiento);
internal sealed record Novedad(string Id, string? Severity, List<string> Targets, string Title, string? Body, string? Date, string? Time, string? Version, string? PublishedAt);

/// <summary>
/// What notices.get says about each modpack (packs) and the novedades. Read as raw JSON because NoticesView does not carry these two
/// fields. Also the favourites, which only this interface has.
/// </summary>
internal static class Datos
{
    public static Dictionary<string, EstadoPack> Packs { get; private set; } = [];
    public static List<Novedad> Novedades { get; private set; } = [];
    public static event Action? Cambio;

    static Datos() => Launcher.Instance.NoticesChanged += () => _ = LeerAsync();

    public static async Task LeerAsync()
    {
        if (!Launcher.Instance.Connected) return;
        try { Aplicar(await Launcher.Instance.Client.CallAsync<JsonElement>("notices.get", timeout: TimeSpan.FromSeconds(25))); }
        catch (Exception ex) { App.Log("notices.get", ex); }
    }

    public static void Aplicar(JsonElement vista)
    {
        if (vista.TryGetProperty("packs", out var p) && p.ValueKind == JsonValueKind.Object) Packs = p.Deserialize<Dictionary<string, EstadoPack>>(Json.Options) ?? [];
        if (vista.TryGetProperty("novedades", out var n) && n.ValueKind == JsonValueKind.Array) Novedades = n.Deserialize<List<Novedad>>(Json.Options) ?? [];
        Cambio?.Invoke();
    }

    private static readonly string Archivo = Path.Combine(Path.GetDirectoryName(App.LogPath)!, "crownbit-favoritos.json");
    private static HashSet<string>? _favoritos;

    public static HashSet<string> Favoritos
    {
        get
        {
            if (_favoritos != null) return _favoritos;
            try { _favoritos = JsonSerializer.Deserialize<HashSet<string>>(File.ReadAllText(Archivo)); } catch { }
            return _favoritos ??= [];
        }
    }

    public static void AlternarFavorito(string id)
    {
        if (!Favoritos.Remove(id)) Favoritos.Add(id);
        try { Directory.CreateDirectory(Path.GetDirectoryName(Archivo)!); File.WriteAllText(Archivo, JsonSerializer.Serialize(Favoritos)); }
        catch (Exception ex) { App.Log("favoritos", ex); }
    }
}
