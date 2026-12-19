using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace Crownbit.App.Services;

/// <summary>
/// T3. Microsoft's sign-in page in a WebView2 window instead of the Electron helper: same URL and same redirect detection as
/// engine/auth-helper/main.js. Only the redirect's query (a one-time code) goes to the engine; the password is typed by the player in
/// Microsoft's own page and never passes through the launcher. The cookies live in their own profile folder, so "sign out" = delete it.
/// If WebView2 cannot start (no runtime), callers fall back to the Electron helper (diseno.md: Electron stays for login until tested).
/// </summary>
public static class LoginMicrosoft
{
    private const string Redirect = "https://login.microsoftonline.com/common/oauth2/nativeclient";

    public static string Perfil(string launcherDir) => Path.Combine(launcherDir, "login-webview2");

    /// <summary>True if the Evergreen runtime is installed (it ships with Windows 11).</summary>
    public static bool Disponible()
    {
        try { return !string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString()); }
        catch { return false; }
    }

    /// <summary>Shows the page and returns the redirect's query, or null if the player closed the window.</summary>
    public static async Task<Dictionary<string, string>?> PedirCodigoAsync(string clientId, string launcherDir)
    {
        var url = "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize?prompt=select_account&client_id=" + clientId
            + "&response_type=code&scope=XboxLive.signin%20offline_access&redirect_uri=" + Redirect;
        var fin = new TaskCompletionSource<Dictionary<string, string>?>();
        var web = new WebView2 { CreationProperties = new CoreWebView2CreationProperties { UserDataFolder = Perfil(launcherDir) } };
        var ventana = new Window
        {
            Title = "Iniciar sesión con Microsoft",
            Width = 520, Height = 700,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Owner = Application.Current.MainWindow,
            ShowInTaskbar = false,
            Content = web,
        };
        ventana.Closed += (_, _) => { fin.TrySetResult(null); web.Dispose(); };
        ventana.Show();
        try
        {
            await web.EnsureCoreWebView2Async();
            web.CoreWebView2.NavigationStarting += (_, e) =>
            {
                if (!e.Uri.StartsWith(Redirect, StringComparison.OrdinalIgnoreCase)) return;
                e.Cancel = true;
                var q = new Dictionary<string, string>();
                var i = e.Uri.IndexOf('?');
                if (i >= 0)
                    foreach (var par in e.Uri[(i + 1)..].Split('&', StringSplitOptions.RemoveEmptyEntries))
                    {
                        var kv = par.Split('=', 2);
                        q[Uri.UnescapeDataString(kv[0])] = kv.Length > 1 ? Uri.UnescapeDataString(kv[1].Replace('+', ' ')) : "";
                    }
                fin.TrySetResult(q);
                ventana.Dispatcher.BeginInvoke(ventana.Close);   // not from inside the WebView2's own event: Closed disposes it
            };
            web.CoreWebView2.Navigate(url);
        }
        catch
        {
            if (fin.Task.IsCompleted) return null;   // the player closed the window while it was starting
            ventana.Close(); throw;
        }
        return await fin.Task;
    }

    /// <summary>
    /// Sign-out: deletes the Microsoft cookies, ours and the 3.10.x helper's (login-session). The browser process may still be letting
    /// go of a folder: retry briefly. False if something is left.
    /// </summary>
    public static async Task<bool> BorrarPerfilAsync(string launcherDir)
    {
        var propio = await BorrarAsync(Perfil(launcherDir));
        var clasico = await BorrarAsync(Path.Combine(launcherDir, "login-session"));
        return propio && clasico;
    }

    private static async Task<bool> BorrarAsync(string dir)
    {
        for (var i = 0; i < 10 && Directory.Exists(dir); i++)
        {
            try { Directory.Delete(dir, true); return true; }
            catch (IOException) { await Task.Delay(300); }
            catch (UnauthorizedAccessException) { await Task.Delay(300); }
        }
        return !Directory.Exists(dir);
    }
}
