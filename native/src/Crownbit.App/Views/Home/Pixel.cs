using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Views.Home;

/// <summary>The few pixel-art pieces the Home and Novedades share. Every size is in art pixels (Escala.P).</summary>
internal static class Pixel
{
    public static double U(double n) => Math.Round(n * Escala.P);
    public static Brush Color(string clave) => (Brush)Application.Current.FindResource(clave);

    public static readonly string[] Bajar = ["..#..", "..#..", "#.#.#", ".###.", "..#..", "#####"];
    public static readonly string[] Subir = ["..#..", ".###.", "#.#.#", "..#..", "..#..", "#####"];
    public static readonly string[] Persona = [".###.", ".###.", "..#..", "#####", "#####", "#####"];
    public static readonly string[] Llave = ["##.##.", "##.##.", "#####.", ".###..", "..##..", "..##.."];
    public static readonly string[] Estrella = ["..#..", "..#..", "#####", ".###.", ".#.#.", "#...#"];
    public static readonly string[] Jugar = ["##....", "####..", "######", "######", "####..", "##...."];
    public static readonly string[] Hoja = ["#####.", "#...##", "#.##.#", "#....#", "#.##.#", "######"];
    public static readonly string[] Engrane = ["..##..", "######", ".#..#.", ".#..#.", "######", "..##.."];

    public static FrameworkElement Icono(string[] filas, Brush color, double k = 1)
    {
        var g = new GeometryGroup();
        for (var y = 0; y < filas.Length; y++)
            for (var x = 0; x < filas[y].Length; x++)
                if (filas[y][x] == '#') g.Children.Add(new RectangleGeometry(new Rect(U(x * k), U(y * k), U(k), U(k))));
        return new Path { Data = g, Fill = color, Width = U(filas[0].Length * k), Height = U(filas.Length * k), SnapsToDevicePixels = true };
    }

    /// <summary>A multi-colour sprite of the prototype (Sprites.cs): one Path per colour, every cell a whole art pixel (× k).</summary>
    public static FrameworkElement Sprite(string[] filas, double k = 1)
    {
        var lienzo = new Canvas { Width = U(16 * k), Height = U(filas.Length * k), SnapsToDevicePixels = true };
        foreach (var grupo in filas.SelectMany((f, y) => f.Select((c, x) => (c, x, y))).Where(t => t.c != '.').GroupBy(t => t.c))
        {
            var g = new GeometryGroup();
            foreach (var (_, x, y) in grupo) g.Children.Add(new RectangleGeometry(new Rect(U(x * k), U(y * k), U(k), U(k))));
            var hex = Sprites.Paleta.GetValueOrDefault(grupo.Key, "#38283f");
            lienzo.Children.Add(new Path { Data = g, Fill = new SolidColorBrush((System.Windows.Media.Color)ColorConverter.ConvertFromString(hex)) });
        }
        return lienzo;
    }

    public static TextBlock Titulo(string texto, double alto, Brush? color = null) => new()
    {
        Style = (Style)Application.Current.FindResource("Titulo"), Text = texto, FontSize = U(alto),
        Foreground = color ?? Color("Blanco"), TextTrimming = TextTrimming.CharacterEllipsis,
    };

    public static TextBlock Texto(string texto, double alto = 4, Brush? color = null) => new()
    {
        Style = (Style)Application.Current.FindResource("Texto"), Text = texto, FontSize = U(alto),
        Foreground = color ?? Color("Txt2"), TextWrapping = TextWrapping.Wrap,
    };

    private static readonly Brush Luz = Congelar(new SolidColorBrush(System.Windows.Media.Color.FromArgb(0x48, 0xFF, 0xFF, 0xFF)));
    private static readonly Brush Sombra = Congelar(new SolidColorBrush(System.Windows.Media.Color.FromArgb(0x55, 0x10, 0x08, 0x18)));
    private static Brush Congelar(Brush b) { b.Freeze(); return b; }

    /// <summary>
    /// The prototype's pixel button (estilo-pixel.css .bt-pixel): a face with one art pixel of light on top and one of shadow below, pressed
    /// one pixel down. Marcar(true) draws the focus frame (keyboard and controller); the mouse just clicks.
    /// </summary>
    public static Border Boton(UIElement contenido, Brush fondo, Action accion)
    {
        var cara = new Grid { Background = fondo };
        cara.Children.Add(new Border { Background = Luz, Height = U(1), VerticalAlignment = VerticalAlignment.Top, IsHitTestVisible = false });
        cara.Children.Add(new Border { Background = Sombra, Height = U(1), VerticalAlignment = VerticalAlignment.Bottom, IsHitTestVisible = false });
        cara.Children.Add(contenido);
        var b = new Border
        {
            Child = cara, BorderThickness = new Thickness(U(1)), BorderBrush = Color("MarcoNormal"),
            Cursor = Cursors.Hand, SnapsToDevicePixels = true, RenderTransform = new TranslateTransform(),
        };
        var abajo = false;
        b.MouseLeftButtonDown += (_, e) => { e.Handled = true; abajo = true; ((TranslateTransform)b.RenderTransform).Y = U(1); };
        b.MouseLeftButtonUp += (_, e) =>
        {
            e.Handled = true; ((TranslateTransform)b.RenderTransform).Y = 0;
            if (!abajo) return;
            abajo = false; Services.Sonido.Tocar("ok"); accion();
        };
        b.MouseEnter += (_, _) => b.Opacity = 0.9;
        b.MouseLeave += (_, _) => { b.Opacity = 1; abajo = false; ((TranslateTransform)b.RenderTransform).Y = 0; };
        return b;
    }

    public static void Marcar(Border b, bool foco) => b.BorderBrush = Color(foco ? "MarcoFoco" : "MarcoNormal");

    /// <summary>The pink halo under the focused card (app.css .bloque.centro .halo).</summary>
    public static System.Windows.Media.Effects.DropShadowEffect Halo() => new()
    {
        Color = System.Windows.Media.Color.FromRgb(0xD6, 0x3D, 0x9E), BlurRadius = 24, ShadowDepth = 0, Opacity = 0.55,
    };

    public static void Poner(Canvas lienzo, FrameworkElement e, double x, double y, double ancho = 0, double alto = 0)
    {
        if (ancho > 0) e.Width = U(ancho);
        if (alto > 0) e.Height = U(alto);
        Canvas.SetLeft(e, U(x));
        Canvas.SetTop(e, U(y));
        lienzo.Children.Add(e);
    }
}
