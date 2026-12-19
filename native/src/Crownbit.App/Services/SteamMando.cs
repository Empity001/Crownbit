using Steamworks;

namespace Crownbit.App.Services;

/// <summary>Presents Crownbit to Steam as Spacewar (app 480) so Steam's controller setup applies to it.
/// Without Steam (or without the library) nothing happens and the page detects the pad on its own.</summary>
public sealed class SteamMando : IDisposable
{
    private bool _activo;

    public bool Iniciar()
    {
        try
        {
            Environment.SetEnvironmentVariable("SteamAppId", "480");
            Environment.SetEnvironmentVariable("SteamGameId", "480");
            _activo = SteamAPI.Init();
            if (_activo) SteamInput.Init(false);
        }
        catch (Exception) { _activo = false; }
        return _activo;
    }

    /// <summary>"switch", "ps" or "xbox" for the first pad Steam manages; null when Steam reports none.</summary>
    public string? Familia()
    {
        if (!_activo) return null;
        SteamAPI.RunCallbacks();
        SteamInput.RunFrame();
        var mandos = new InputHandle_t[Constants.STEAM_INPUT_MAX_COUNT];
        if (SteamInput.GetConnectedControllers(mandos) == 0) return null;
        var tipo = SteamInput.GetInputTypeForHandle(mandos[0]).ToString();
        return tipo.Contains("Switch") ? "switch" : tipo.Contains("_PS") ? "ps" : "xbox";
    }

    public void Dispose()
    {
        if (!_activo) return;
        _activo = false;
        SteamInput.Shutdown();
        SteamAPI.Shutdown();
    }
}
