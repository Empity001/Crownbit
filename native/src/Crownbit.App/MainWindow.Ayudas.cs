using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using Crownbit.App.Views.Home;

namespace Crownbit.App;

/// <summary>
/// The pad's help bar (mando.js pintarAyudas, mando.css #ayudas): bottom right, only while the pad is in use (a mouse move of more than
/// 12 px, a click or a key hides it). Up to five helps, the most important on the right. Each screen says its own (INavegable.Ayudas).
/// </summary>
public partial class MainWindow
{
    private readonly StackPanel _ayudas = new() { Orientation = Orientation.Horizontal, FlowDirection = FlowDirection.RightToLeft, VerticalAlignment = VerticalAlignment.Center };
    private readonly Border _ayudasCaja = new() { HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Visibility = Visibility.Collapsed, IsHitTestVisible = false };
    private bool _modoMando;
    private Point? _ratonDesde;
    private string _ayudasFirma = "";

    private static readonly Dictionary<string, string[]> Glifos = new()
    {
        ["A"] = ["..XXXXX..", ".XXXXXXX.", "XXXX.XXXX", "XXX.X.XXX", "XX.XXX.XX", "XX.....XX", "XX.XXX.XX", ".XXXXXXX.", "..XXXXX.."],
        ["B"] = ["..XXXXX..", ".XXXXXXX.", "XX....XXX", "XX.XXX.XX", "XX....XXX", "XX.XXX.XX", "XX....XXX", ".XXXXXXX.", "..XXXXX.."],
        ["X"] = ["..XXXXX..", ".XXXXXXX.", "XX.XXX.XX", "XXX.X.XXX", "XXXX.XXXX", "XXX.X.XXX", "XX.XXX.XX", ".XXXXXXX.", "..XXXXX.."],
        ["Y"] = ["..XXXXX..", ".XXXXXXX.", "XX.XXX.XX", "XXX.X.XXX", "XXXX.XXXX", "XXXX.XXXX", "XXXX.XXXX", ".XXXXXXX.", "..XXXXX.."],
        ["Cruceta"] = ["...XXX...", "...X.X...", "...X.X...", "XXXX.XXXX", "X.......X", "XXXX.XXXX", "...X.X...", "...X.X...", "...XXX..."],
        ["Menu"] = ["XXXXXXXXX", "X.......X", "X.XXXXX.X", "X.......X", "X.XXXXX.X", "X.......X", "X.XXXXX.X", "X.......X", "XXXXXXXXX"],
        ["Vista"] = ["XXXXXX...", "X....X...", "X..XXXXXX", "X..X.X..X", "X..X.X..X", "XXXXXX..X", "...X....X", "...XXXXXX", "........."],
        ["RS"] = ["..XXXXX..", ".X.....X.", "X.......X", "X..XXX..X", "X..XXX..X", "X..XXX..X", "X.......X", ".X.....X.", "..XXXXX.."],
    };

    private void PrepararAyudas()
    {
        _ayudasCaja.Child = _ayudas;
        Raiz.Children.Insert(Raiz.Children.IndexOf(_splash), _ayudasCaja);
        Mando.Usado += () => { _modoMando = true; _ratonDesde = null; Dispatcher.BeginInvoke(PintarAyudas, System.Windows.Threading.DispatcherPriority.Background); };
        Navegador.Cambio += _ => Dispatcher.BeginInvoke(PintarAyudas, System.Windows.Threading.DispatcherPriority.Background);
        PreviewKeyDown += (_, _) => SinMando();
        PreviewMouseDown += (_, _) => SinMando();
        PreviewMouseMove += (_, e) =>
        {
            if (!_modoMando) return;
            var p = e.GetPosition(this);
            _ratonDesde ??= p;
            if ((p - _ratonDesde.Value).Length > 12) SinMando();
        };
        Escala.Cambio += _ => { _ayudasFirma = ""; PintarAyudas(); };
    }

    private void SinMando()
    {
        if (!_modoMando) return;
        _modoMando = false;
        _ayudasCaja.Visibility = Visibility.Collapsed;
        _ayudasFirma = "";
    }

    /// <summary>Repaints the bar when what the screen offers changed (call after any pad input).</summary>
    public void PintarAyudas()
    {
        if (!_modoMando) return;
        var lista = (Navegador.Activo?.Ayudas ?? [("A", "Elegir"), ("B", "Volver")]).Take(5).ToList();
        var firma = string.Join("|", lista);
        if (firma == _ayudasFirma && _ayudasCaja.Visibility == Visibility.Visible) return;
        _ayudasFirma = firma;
        double S(double n) => Pieza.S(n);
        int q = Pieza.Q, ig = (int)Math.Max(1, S(2));
        var blanco = (Brush)FindResource("Blanco");
        _ayudas.Children.Clear();
        foreach (var (teclas, texto) in lista)
        {
            var una = new StackPanel { Orientation = Orientation.Horizontal, FlowDirection = FlowDirection.LeftToRight, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(_ayudas.Children.Count == 0 ? 0 : 6 * q, 0, 0, 0) };
            var partes = teclas.Split('|');
            if (partes.Length > 1) una.Children.Add(Etiqueta(partes[0], new Thickness(0, 0, 2 * q, 0)));
            foreach (var k in partes[^1].Split(' '))
            {
                FrameworkElement g;
                if (Glifos.TryGetValue(k, out var m)) g = Pieza.Pix(m, blanco, ig);
                else
                {
                    var t = new TextBlock { Text = k, Style = (Style)FindResource("Titulo"), FontSize = 7 * ig, Foreground = blanco, VerticalAlignment = VerticalAlignment.Center };
                    g = new Border { Height = 9 * ig, Padding = new Thickness(2 * ig, 0, 2 * ig, 0), BorderBrush = blanco, BorderThickness = new Thickness(ig), Child = t };
                }
                g.VerticalAlignment = VerticalAlignment.Center;
                g.Margin = new Thickness(0, 0, 2 * q, 0);
                una.Children.Add(g);
            }
            una.Children.Add(Etiqueta(texto, new Thickness(0)));
            _ayudas.Children.Add(una);
        }
        var x = (Raiz.ActualWidth - Escala.AnchoBase * Escala.P) / 2;
        var y = (Raiz.ActualHeight - Escala.AltoBase * Escala.P) / 2;
        _ayudasCaja.Height = 8 * q;
        _ayudasCaja.Padding = new Thickness(3 * q - q, 0, 3 * q - q, 0);
        _ayudasCaja.Background = new SolidColorBrush(Color.FromArgb(0xB8, 0x14, 0x11, 0x16));
        _ayudasCaja.BorderBrush = (Brush)new BrushConverter().ConvertFromString("#2A2430")!;
        _ayudasCaja.BorderThickness = new Thickness(q);
        _ayudasCaja.Margin = new Thickness(0, 0, Math.Max(0, x) + S(32), Math.Max(0, y) + S(12));
        _ayudasCaja.Visibility = lista.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        _ayudasCaja.BeginAnimation(OpacityProperty, new System.Windows.Media.Animation.DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(120)));

        TextBlock Etiqueta(string t, Thickness m) => new() { Text = t, FontSize = S(14), Foreground = (Brush)FindResource("Txt2"), VerticalAlignment = VerticalAlignment.Center, Margin = m };
    }
}
