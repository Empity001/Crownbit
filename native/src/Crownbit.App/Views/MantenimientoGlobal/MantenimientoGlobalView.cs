using System.Globalization;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;

namespace Crownbit.App.Views.MantenimientoGlobal;

/// <summary>
/// T10. The global maintenance overlay: fixed yellow frame, countdown, date and Cerrar (which closes the launcher). It reads
/// mantenimientoGlobal from the engine's notices view and lifts itself when the engine stops reporting it.
/// </summary>
public sealed class MantenimientoGlobalView : UserControl, INavegable
{
    private static MantenimientoGlobalView? _vista;
    private static bool _escuchando;

    private readonly Image _corona = new() { Source = new BitmapImage(new Uri("pack://application:,,,/Assets/Marca/corona-blanca-48.png")), HorizontalAlignment = HorizontalAlignment.Center };
    private readonly TextBlock _titulo = Linea("En mantenimiento", "Blanco", FontWeights.SemiBold);
    private readonly TextBlock _nota = Linea("", "Txt2", FontWeights.Normal);
    private readonly TextBlock _cuenta = Linea("", "Blanco", FontWeights.SemiBold);
    private readonly TextBlock _fecha = Linea("", "Txt2", FontWeights.Normal);
    private readonly Border _cerrar = new() { HorizontalAlignment = HorizontalAlignment.Center, Cursor = System.Windows.Input.Cursors.Hand };
    private readonly TextBlock _cerrarTexto = Linea("Cerrar", "Blanco", FontWeights.SemiBold);
    private readonly Border _marco = new();
    private readonly DispatcherTimer _reloj = new() { Interval = TimeSpan.FromSeconds(1) };
    private DateTimeOffset? _fin;
    private int _segundos;

    private MantenimientoGlobalView()
    {
        Focusable = false;
        _cerrar.SetResourceReference(Border.BackgroundProperty, "Sup2");
        _cerrar.SetResourceReference(Border.BorderBrushProperty, "MarcoFoco");   // the only control: always focused
        _cerrar.Child = _cerrarTexto;
        _cerrar.MouseLeftButtonUp += (_, _) => Aceptar();
        var columna = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        foreach (var hijo in new UIElement[] { _corona, _titulo, _nota, _cuenta, _fecha, _cerrar }) columna.Children.Add(hijo);
        _marco.SetResourceReference(Border.BackgroundProperty, "Negro");
        _marco.SetResourceReference(Border.BorderBrushProperty, "Aviso");
        _marco.Child = columna;
        Content = _marco;
        _reloj.Tick += (_, _) => Tic();
        Escala.Cambio += _ => Medir();
        Medir();
    }

    private static TextBlock Linea(string texto, string color, FontWeight peso)
    {
        var t = new TextBlock { Text = texto, FontWeight = peso, TextAlignment = TextAlignment.Center, TextWrapping = TextWrapping.Wrap };
        t.SetResourceReference(TextBlock.ForegroundProperty, color);
        t.SetResourceReference(TextBlock.FontFamilyProperty, "FuenteTexto");
        return t;
    }

    private void Medir()
    {
        var p = Escala.P;
        _corona.Width = _corona.Height = 48 * Math.Max(1, p / 2);
        RenderOptions.SetBitmapScalingMode(_corona, BitmapScalingMode.NearestNeighbor);
        _marco.BorderThickness = new Thickness(2 * p);
        _titulo.FontSize = 8 * p; _cuenta.FontSize = 6 * p;
        _nota.FontSize = _fecha.FontSize = 3.5 * p;
        _cerrarTexto.FontSize = 4 * p;
        _titulo.Margin = _cerrar.Margin = new Thickness(0, 4 * p, 0, 0);
        _nota.Margin = _cuenta.Margin = _fecha.Margin = new Thickness(4 * p, 2 * p, 4 * p, 0);
        _cerrar.BorderThickness = new Thickness(p);
        _cerrar.Padding = new Thickness(8 * p, 2 * p, 8 * p, 2 * p);
    }

    /// <summary>Called by MainWindow after the engine starts and on Launcher.Changed; also on every new read of avisos.json.</summary>
    public static async void Revisar()
    {
        var launcher = Launcher.Instance;
        if (!_escuchando) { _escuchando = true; launcher.NoticesChanged += Revisar; }
        if (!launcher.Connected) return;
        try
        {
            var avisos = await launcher.Client.CallAsync<JsonElement>("notices.get", timeout: TimeSpan.FromSeconds(10));
            if (avisos.TryGetProperty("mantenimientoGlobal", out var m) && m.ValueKind == JsonValueKind.Object) Poner(m);
            else if (_vista != null && ReferenceEquals(Navegador.Activo, _vista)) Navegador.MostrarCapa(null);
        }
        catch (Exception ex) { App.Log("global maintenance", ex); }   // what is on screen stays
    }

    private static void Poner(JsonElement m)
    {
        var v = _vista ??= new MantenimientoGlobalView();
        v._fin = m.TryGetProperty("until", out var u) && u.ValueKind == JsonValueKind.String && DateTimeOffset.TryParse(u.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var fin) ? fin : null;
        var conHora = m.TryGetProperty("untilHasTime", out var h) && h.ValueKind == JsonValueKind.True;
        v._nota.Text = v._fin == null ? "Estamos haciendo unos ajustes. Vuelve en un rato." : "Estamos haciendo unos ajustes. Cuando terminemos, esta pantalla se quita sola.";
        v._cuenta.Visibility = v._fecha.Visibility = v._fin == null ? Visibility.Collapsed : Visibility.Visible;
        if (v._fin is { } f) v._fecha.Text = "Termina el " + f.ToLocalTime().ToString(conHora ? "d MMM yyyy, HH:mm" : "d MMM yyyy", CultureInfo.GetCultureInfo("es-ES"));
        v.Contar();
        if (!ReferenceEquals(Navegador.Activo, v)) Navegador.MostrarCapa(v);
    }

    private TimeSpan? Contar()
    {
        if (_fin is not { } fin) return null;
        var queda = fin - Launcher.Instance.ServerNow;
        int d = (int)queda.TotalDays, h = queda.Hours, min = queda.Minutes;
        _cuenta.Text = queda.TotalMinutes < 1 ? "Falta menos de 1 min"
            : d > 0 ? $"Faltan {d} d" + (h > 0 ? $" {h} h" : "")
            : h > 0 ? $"Faltan {h} h" + (min > 0 ? $" {min} min" : "")
            : min == 1 ? "Falta 1 min" : $"Faltan {min} min";
        return queda;
    }

    private void Tic()
    {
        var queda = Contar();
        // a fresh read every minute (the author may lift it early), and every 5 s once the time is up
        if (++_segundos % (queda <= TimeSpan.Zero ? 5 : 60) == 0) _ = Launcher.Instance.RefreshNoticesAsync();
    }

    public void AlEntrar() => _reloj.Start();
    public void AlSalir() => _reloj.Stop();
    public void Mover(Direccion direccion) { }
    public void Aceptar() => Window.GetWindow(this)?.Close();
    public bool Atras() => true;   // the overlay closes only with its own Cerrar
    public bool Mantener => true;  // Cerrar closes the launcher: held 1 s on the pad (prototype b-mant-cerrar, data-mantener)
}
