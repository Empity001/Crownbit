using System.IO;
using System.Windows;

namespace Crownbit.App;

public partial class App : Application
{
    /// <summary>Same log as EmpiLauncher.App, so a crash is never silent.</summary>
    public static string LogPath { get; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EmpiLauncher.Native", "launcher.log");

    /// <summary>Version B (the prototype itself) by default; CROWNBIT_UI=a opens the native WPF screens (version A).</summary>
    private void AlArrancar(object sender, StartupEventArgs e)
    {
        var a = Environment.GetEnvironmentVariable("CROWNBIT_UI") == "a" || Environment.GetEnvironmentVariable("CROWNBIT_PANTALLA") != null || !Services.LoginMicrosoft.Disponible();
        MainWindow = a ? new MainWindow() : new WebShell();
        MainWindow.Show();
    }

    public App()
    {
        DispatcherUnhandledException += (_, e) => { Log("UI thread", e.Exception); e.Handled = true; };
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Log("unhandled", e.ExceptionObject as Exception);
        TaskScheduler.UnobservedTaskException += (_, e) => { Log("task", e.Exception); e.SetObserved(); };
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
