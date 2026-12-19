using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace Crownbit.App.Views.Home;

/// <summary>One mark of a card: its 5×5 icon, colour and the lines it opens to (estilo-pixel.css .marca, app.js marcaCarta).</summary>
internal sealed record Marca(string[] Icono, Brush Fondo, string[] Lineas);

/// <summary>
/// The marks in the top left of a card and the heart in its top right. Pointing at a mark's icon opens it to the right in 4 whole
/// steps (.12 s) to show its name; the one under the pointer wins and the others shut at once; leaving to nothing shuts it after .2 s.
/// </summary>
internal static class Marcas
{
    private static readonly Brush Tinta = Pieza.Hex("#141116"), Oscuro = Pieza.Hex("#DB141116");
    private static FontFamily Fuente => (FontFamily)Application.Current.FindResource("FuenteTexto");

    private static TextBlock Linea(string t, double tam, FontWeight peso, double alto, Brush color) => new()
    {
        Text = t, FontFamily = Fuente, FontSize = Pieza.S(tam), FontWeight = peso, Foreground = color, Height = alto,
        LineHeight = alto, LineStackingStrategy = LineStackingStrategy.BlockLineHeight, TextTrimming = TextTrimming.CharacterEllipsis,
    };

    public static FrameworkElement Fila(double anchoCarta, IReadOnlyList<Marca> marcas, bool vivas)
    {
        int q = Pieza.Q;
        double tb = 7 * q;
        var fila = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(3 * q) };
        var cierres = new List<Action>();
        double x = 0;
        foreach (var m in marcas)
        {
            var ranura = new Canvas { Width = tb, Height = tb, Margin = new Thickness(0, 0, q, 0) };
            var caja = new Grid { Width = tb, Height = tb };
            caja.Children.Add(new Border { Background = Pieza.Sombra, RenderTransform = new TranslateTransform(0, q) });
            var cara = new Grid { Background = m.Fondo, ClipToBounds = true };
            var pix = Pieza.Pix(m.Icono, Tinta, q);
            pix.HorizontalAlignment = HorizontalAlignment.Center; pix.VerticalAlignment = VerticalAlignment.Center;
            var ico = new Border { Width = tb, Height = tb, Background = Brushes.Transparent, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Child = pix };
            var txt = new StackPanel { Margin = new Thickness(tb, 0, 0, 0), HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top };
            var lineas = m.Lineas.Where(l => !string.IsNullOrEmpty(l)).ToList();
            for (var i = 0; i < lineas.Count; i++)
                txt.Children.Add(i == 0 ? Linea(lineas[i], 14, FontWeights.Medium, 7 * q, Tinta)
                    : i == 1 ? Linea(lineas[i], 14, FontWeights.Normal, 5 * q, Tinta) : Linea(lineas[i], 12, FontWeights.Normal, 4 * q, Tinta));
            cara.Children.Add(txt);
            cara.Children.Add(ico);
            caja.Children.Add(cara);
            ranura.Children.Add(caja);
            fila.Children.Add(ranura);
            if (!vivas) { x += tb + q; continue; }

            var enX = x;
            var varias = lineas.Count > 1;
            void Cerrar(bool ya)
            {
                if (ya || caja.Width <= tb && caja.ActualWidth <= tb)
                {
                    caja.BeginAnimation(FrameworkElement.WidthProperty, null); caja.BeginAnimation(FrameworkElement.HeightProperty, null);
                    Panel.SetZIndex(ranura, 1);
                    return;
                }
                caja.BeginAnimation(FrameworkElement.WidthProperty, Movimiento.Pasos(caja.ActualWidth, tb, 4, 120, 200));
                if (varias) caja.BeginAnimation(FrameworkElement.HeightProperty, Movimiento.Pasos(caja.ActualHeight, tb, 4, 120, 200));
                Panel.SetZIndex(ranura, 1);
            }
            cierres.Add(() => Cerrar(true));
            ico.MouseEnter += (_, _) =>
            {
                foreach (var c in cierres) c();   // the icon under the pointer wins
                var u = 4 * q;
                var texto = 0.0;
                foreach (TextBlock t in txt.Children) { t.Width = double.NaN; t.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity)); texto = Math.Max(texto, t.DesiredSize.Width); }
                var tmax = Math.Max(0, Math.Floor((anchoCarta - (enX + 3 * q) - 13 * q) / u) * u);
                var tw = Math.Min(Math.Ceiling((texto + 1 + 3 * q) / u) * u, tmax);
                foreach (TextBlock t in txt.Children) t.Width = Math.Max(0, tw - 3 * q);
                Panel.SetZIndex(ranura, 3);
                caja.BeginAnimation(FrameworkElement.WidthProperty, Movimiento.Pasos(tb, tb + tw, 4, 120));
                if (varias) caja.BeginAnimation(FrameworkElement.HeightProperty, Movimiento.Pasos(tb, 18 * q, 4, 120));
            };
            ico.MouseLeave += (_, _) => Cerrar(false);
            x += tb + q;
        }
        return fila;
    }

    /// <summary>The heart (.fav-marca.tip): 32 px, opens to the left over a dark plate in 6 steps (.18 s).</summary>
    public static FrameworkElement Favorito(bool vivo)
    {
        double tb = Pieza.S(32);
        var caja = new Grid { Width = tb, Height = tb, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(0, Pieza.S(10), Pieza.S(10), 0), ClipToBounds = true, Background = Brushes.Transparent };
        var corazon = Pieza.Png("favorito", Pieza.K2);
        corazon.HorizontalAlignment = HorizontalAlignment.Right; corazon.VerticalAlignment = VerticalAlignment.Center;
        var t = new TextBlock { Text = "Favorito", FontFamily = Fuente, FontSize = Pieza.S(14), FontWeight = FontWeights.Medium, Foreground = Pixel.Color("Blanco"), VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(3 * Pieza.Q, 0, 0, 0) };
        caja.Children.Add(t);
        caja.Children.Add(corazon);
        if (!vivo) return caja;
        t.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var tw = Math.Ceiling(t.DesiredSize.Width + 3 * Pieza.Q);
        caja.MouseEnter += (_, _) => { caja.Background = Oscuro; caja.BeginAnimation(FrameworkElement.WidthProperty, Movimiento.Pasos(caja.ActualWidth, tb + tw, 6, 180)); };
        caja.MouseLeave += (_, _) =>
        {
            var a = Movimiento.Pasos(caja.ActualWidth, tb, 6, 180);
            a.Completed += (_, _) => { if (!caja.IsMouseOver) caja.Background = Brushes.Transparent; };
            caja.BeginAnimation(FrameworkElement.WidthProperty, a);
        };
        return caja;
    }

    // ---- .bloque .halo::before: box-shadow 0 0 24px 8px rgba(214,61,158,.35), 3p inside the card ---------------------------------

    private static readonly Dictionary<(int, int), BitmapSource> Halos = [];

    /// <summary>The focused card's pink glow, blurred once into a bitmap per size (no live effect). Margin: how far it reaches out.</summary>
    public static (BitmapSource Imagen, double Margen) Halo(double w, double h)
    {
        var margen = Pieza.S(64);
        var clave = ((int)w, (int)h);
        if (Halos.TryGetValue(clave, out var b)) return (b, margen);
        var dpi = Application.Current.MainWindow is { } v ? VisualTreeHelper.GetDpi(v) : new DpiScale(1, 1);
        double W = w + 2 * margen, H = h + 2 * margen, inset = 3 * Pieza.Q, spread = Pieza.S(8);
        var lienzo = new Grid { Width = W, Height = H };
        lienzo.Children.Add(new Border
        {
            Margin = new Thickness(margen + inset - spread), Background = new SolidColorBrush(Color.FromArgb(0x59, 0xD6, 0x3D, 0x9E)),
            Effect = new BlurEffect { Radius = Pieza.S(24), KernelType = KernelType.Gaussian },
        });
        lienzo.Measure(new Size(W, H)); lienzo.Arrange(new Rect(0, 0, W, H)); lienzo.UpdateLayout();
        var rtb = new RenderTargetBitmap((int)Math.Round(W * dpi.DpiScaleX), (int)Math.Round(H * dpi.DpiScaleY), 96 * dpi.DpiScaleX, 96 * dpi.DpiScaleY, PixelFormats.Pbgra32);
        rtb.Render(lienzo);
        rtb.Freeze();
        return (Halos[clave] = rtb, margen);
    }
}
