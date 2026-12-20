using System.IO;
using System.Runtime.InteropServices;
using EmpiLauncher.Ipc;

namespace Crownbit.App;

internal static class NativeMethods
{
    [DllImport("psapi.dll")] internal static extern bool EmptyWorkingSet(nint process);

    [StructLayout(LayoutKind.Sequential)] internal struct POINT { public int X, Y; }
    /// <summary>Where the pointer is on the screen, in pixels, wherever it is (also over the title bar, which Windows handles, not the window).</summary>
    [DllImport("user32.dll")] internal static extern bool GetCursorPos(out POINT point);
}

/// <summary>
/// Finds the engine (engine/src/main.js) and a runtime to run it.
///
/// Installed (what the installer lays down): "runtime\node.exe" sits next to the launcher and runs the engine;
/// no Node has to be installed. "runtime\electron.exe" beside it is only the fallback sign-in window. The data is the
/// classic launcher's, shared, so accounts, settings and game files carry over, and the version is the real one.
///
/// Development (from the repository): Node from PATH (else the repository's Electron, ELECTRON_RUN_AS_NODE), and an isolated sandbox folder,
/// game files included, so a development build can never repair or launch the real installation.
///
/// Environment overrides: EMPI_ENGINE_MAIN, EMPI_ENGINE_RUNTIME, EMPI_USER_DATA ("shared" = the real data; any other
/// value = that folder as a sandbox, also when installed).
/// </summary>
internal static class EngineLocator
{
    public static EngineHostOptions Resolve()
    {
        var main = Environment.GetEnvironmentVariable("EMPI_ENGINE_MAIN") ?? FindUp("engine", "src", "main.js")
            ?? throw new FileNotFoundException("engine/src/main.js not found (set EMPI_ENGINE_MAIN)");

        var bundled = Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe");
        var installed = File.Exists(bundled);

        var runtime = Environment.GetEnvironmentVariable("EMPI_ENGINE_RUNTIME")
            ?? (installed ? bundled : FindOnPath("node.exe") ?? FindUp("node_modules", "electron", "dist", "electron.exe"))
            ?? throw new FileNotFoundException("no Node runtime found (install Node or set EMPI_ENGINE_RUNTIME)");
        var electronAsNode = Path.GetFileName(runtime).Equals("electron.exe", StringComparison.OrdinalIgnoreCase);

        var data = Environment.GetEnvironmentVariable("EMPI_USER_DATA");
        var shared = installed ? data is null or "shared" : data == "shared";
        var sandbox = data is null or "shared" ? Path.Combine(Services.Migracion.Nativo, "dev-userdata") : data;
        // shared: said out loud, so the engine uses the old folder while the move to Crownbit has not been possible
        string? userData = shared ? Services.Migracion.Datos : sandbox;
        string? dataDir = shared ? null : Path.Combine(sandbox, "data");
        Directory.CreateDirectory(userData);
        var packaged = Path.Combine(AppContext.BaseDirectory, "runtime", "electron.exe");
        var electronPath = installed ? (File.Exists(packaged) ? packaged : null) : FindUp("node_modules", "electron", "dist", "electron.exe");
        return new EngineHostOptions(runtime, main, electronAsNode, userData, installed ? InstalledVersion() : "0.0.0-native-dev", dataDir, electronPath);
    }

    /// <summary>The version the build stamped on this program (build.mjs passes it to dotnet publish); the source-control suffix is dropped.</summary>
    internal static string InstalledVersion()
    {
        var text = System.Reflection.Assembly.GetEntryAssembly()?.GetCustomAttributes(typeof(System.Reflection.AssemblyInformationalVersionAttribute), false)
            .OfType<System.Reflection.AssemblyInformationalVersionAttribute>().FirstOrDefault()?.InformationalVersion;
        var plus = text?.IndexOf('+') ?? -1;
        return string.IsNullOrWhiteSpace(text) ? "0.0.0" : plus > 0 ? text![..plus] : text!;
    }

    private static string? FindUp(params string[] parts)
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            var candidate = Path.Combine(new[] { dir.FullName }.Concat(parts).ToArray());
            if (File.Exists(candidate)) return candidate;
        }
        return null;
    }

    private static string? FindOnPath(string exe) =>
        (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries)
            .Select(p => { try { return Path.Combine(p.Trim(), exe); } catch { return null; } })
            .FirstOrDefault(p => p != null && File.Exists(p));
}
