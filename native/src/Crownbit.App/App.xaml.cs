using System.IO;
using System.Windows;

namespace Crownbit.App;

public partial class App : Application
{
    /// <summary>Same log as EmpiLauncher.App, so a crash is never silent.</summary>
    public static string LogPath => Path.Combine(CarpetaPropia, "launcher.log");

    /// <summary>Where the window keeps its log and web profile: a test run (EMPI_USER_DATA) stays inside its own folder.</summary>
    public static string CarpetaPropia => Environment.GetEnvironmentVariable("EMPI_USER_DATA") is { Length: > 0 } prueba && prueba != "shared" ? prueba : Services.Migracion.Nativo;

    /// <summary>Version B (the prototype itself) by default; CROWNBIT_UI=a opens the native WPF screens (version A).</summary>
    private void AlArrancar(object sender, StartupEventArgs e)
    {
        if (e.Args.Contains("--solo-migracion"))   // tests: move the folders and leave; without stand-in roots it does nothing
        {
            if (Services.Migracion.RaicesDePrueba) MigrarCarpetas();
            Shutdown();
            return;
        }
        if (!SoyLaUnica()) { Shutdown(); return; }
        MigrarCarpetas();   // before anything opens them (log, preferences, web profile, engine)
        var a = Environment.GetEnvironmentVariable("CROWNBIT_UI") == "a" || Environment.GetEnvironmentVariable("CROWNBIT_PANTALLA") != null || !Services.LoginMicrosoft.Disponible();
        MainWindow = a ? new MainWindow() : new WebShell();
        MainWindow.Show();
    }

    private System.Threading.Mutex? _unica;
    private System.Threading.EventWaitHandle? _mostrar;

    /// <summary>One Crownbit at a time: a second one asks the first to come forward and leaves. A test run (EMPI_USER_DATA) counts apart.</summary>
    private bool SoyLaUnica()
    {
        var aparte = Environment.GetEnvironmentVariable("EMPI_USER_DATA") is { Length: > 0 } d && d != "shared" ? "-" + d.ToLowerInvariant().Replace('\\', '_').Replace('/', '_').Replace(':', '_') : "";
        _mostrar = new System.Threading.EventWaitHandle(false, System.Threading.EventResetMode.AutoReset, @"Local\Crownbit-Mostrar" + aparte);
        _unica = new System.Threading.Mutex(true, @"Local\Crownbit-UI" + aparte, out var primera);
        if (!primera) { AllowSetForegroundWindow(-1); _mostrar.Set(); return false; }
        System.Threading.ThreadPool.RegisterWaitForSingleObject(_mostrar, (_, _) => Dispatcher.BeginInvoke(() => (MainWindow as WebShell)?.Traer()), null, -1, false);
        return true;
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(int proceso);

    public App()
    {
        DispatcherUnhandledException += (_, e) => { Log("UI thread", e.Exception); e.Handled = true; };
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Log("unhandled", e.ExceptionObject as Exception);
        TaskScheduler.UnobservedTaskException += (_, e) => { Log("task", e.Exception); e.SetObserved(); };
    }

    /// <summary>Only an installed Crownbit on the real data moves folders: a development or sandbox run never does (test roots aside).</summary>
    private static void MigrarCarpetas()
    {
        var instalado = File.Exists(Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe"));
        if (!Services.Migracion.RaicesDePrueba && !(instalado && Environment.GetEnvironmentVariable("EMPI_USER_DATA") is null or "shared")) return;
        var notas = new List<string>();   // logged afterwards: writing the log first would create a folder that is about to be moved
        Services.Migracion.Ejecutar(notas.Add);
        foreach (var nota in notas) Log("migracion", new InvalidOperationException(nota));
    }

    public static void Log(string where, Exception? ex)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(LogPath)!);
            File.AppendAllText(LogPath, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} [crownbit {where}] {ex}\n");
        }
        catch { }
    }
}
