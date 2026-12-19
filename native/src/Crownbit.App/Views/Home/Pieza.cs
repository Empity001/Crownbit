using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Views.Home;

/// <summary>
/// The prototype's pixel pieces (app.js marcoDe/esquinasDe, estilo-pixel.css .bt/#jugar/.cara): a stepped-corner frame, the face with
/// its two relief bands, the hard shadow one pixel below. Layout sizes are the prototype's 1920×1080 pixels (S); the pixel-art step is
/// Q, the prototype's --p, always a whole number of screen pixels (4 at 1080p, 3 at 720p, 5 at 1440p).
/// </summary>
internal sealed class Pieza : Grid
{
    /// <summary>n pixels of the prototype at 1920×1080, in screen pixels.</summary>
    public static double S(double n) => Math.Round(n * Escala.P / 6.0);
    public static int Q => Math.Max(1, (int)Math.Round(Escala.P * 2 / 3.0));
    /// <summary>The 16-px icons at the prototype's 48 px (k=3 at 1080p) and 32 px (k=2).</summary>
    public static int K3 => Math.Max(1, (int)Math.Round(Escala.P / 2.0));
    public static int K2 => Math.Max(1, (int)Math.Round(Escala.P / 3.0));

    public static Brush Hex(string hex) { var b = new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex)); b.Freeze(); return b; }
    public static readonly Brush Sombra = Hex("#990A080B");

    private static readonly Dictionary<string, int[][]> Esquinas = new()
    {
        ["lisa"] = [[0, 0]],
        ["XS"] = [[0, 1], [1, 1], [1, 0]],
        ["S"] = [[0, 2], [1, 2], [1, 1], [2, 1], [2, 0]],
        ["M"] = [[0, 3], [1, 3], [1, 2], [2, 2], [2, 1], [3, 1], [3, 0]],
    };
    private static readonly Dictionary<string, string> Interior = new() { ["XS"] = "lisa", ["S"] = "XS", ["M"] = "S" };

    private static List<Point> Contorno(double w, double h, double paso, string talla, double o = 0)
    {
        var e = Esquinas[talla].Select(c => (x: c[0] * paso, y: c[1] * paso)).ToList();
        var r = new List<Point>();
        r.AddRange(e.Select(c => new Point(o + c.x, o + c.y)));
        r.AddRange(e.Select(c => new Point(o + w - c.y, o + c.x)));
        r.AddRange(e.Select(c => new Point(o + w - c.x, o + h - c.y)));
        r.AddRange(e.Select(c => new Point(o + c.y, o + h - c.x)));
        return r;
    }

    private static PathFigure Figura(List<Point> p) => new(p[0], [new PolyLineSegment(p.Skip(1), true)], true);

    public static (Geometry Fuera, Geometry Anillo) Marco(double w, double h)
    {
        var lado = Math.Min(w, h) / Q;
        var talla = lado < 7 ? "XS" : lado < 13 ? "S" : "M";
        var paso = Math.Max(1, Math.Min(Q, Math.Floor(Math.Min(w, h) / 3)));
        var fuera = Contorno(w, h, paso, talla);
        var dentro = Contorno(w - 2 * paso, h - 2 * paso, paso, Interior[talla], paso);
        var g1 = new PathGeometry([Figura(fuera)]); g1.Freeze();
        var g2 = new PathGeometry([Figura(fuera), Figura(dentro)]) { FillRule = FillRule.EvenOdd }; g2.Freeze();
        return (g1, g2);
    }

    public readonly Path Borde;
    private readonly Rectangle _cara, _luz, _sombra, _brillo = new() { Fill = Brushes.Transparent, IsHitTestVisible = false };
    private Brush _marco;
    private bool _foco;

    /// <param name="luz">null: no relief bands (cards).</param>
    public Pieza(double w, double h, Brush cara, Brush marco, UIElement? contenido = null, Brush? luz = null, Brush? sombra = null, bool conSombra = true)
    {
        Width = w; Height = h;
        SnapsToDevicePixels = true;
        var (fuera, anillo) = Marco(w, h);
        if (conSombra) Children.Add(new Path { Data = fuera, Fill = Sombra, RenderTransform = new TranslateTransform(0, Q), IsHitTestVisible = false });
        var dentro = new Grid { Clip = fuera };
        _cara = new Rectangle { Fill = cara };
        dentro.Children.Add(_cara);
        _luz = new Rectangle { Fill = luz, Height = 2 * Q, VerticalAlignment = VerticalAlignment.Top, IsHitTestVisible = false };
        _sombra = new Rectangle { Fill = sombra, Height = 2 * Q, VerticalAlignment = VerticalAlignment.Bottom, IsHitTestVisible = false };
        if (luz != null) { dentro.Children.Add(_luz); dentro.Children.Add(_sombra); }
        if (contenido != null) dentro.Children.Add(contenido);
        dentro.Children.Add(_brillo);
        Children.Add(dentro);
        _marco = marco;
        Borde = new Path { Data = anillo, Fill = marco, IsHitTestVisible = false };
        Children.Add(Borde);
    }

    public void Colores(Brush cara, Brush? luz, Brush? sombra, Brush marco)
    {
        _cara.Fill = cara; _luz.Fill = luz; _sombra.Fill = sombra; _marco = marco;
        Borde.Fill = _foco ? Color("MarcoFoco") : marco;
    }

    /// <summary>Keyboard / controller focus: the frame turns marco-foco.</summary>
    public void Foco(bool si) { _foco = si; Borde.Fill = si ? Color("MarcoFoco") : _marco; }
    public void CambiarMarco(Brush b) { _marco = b; if (!_foco) Borde.Fill = b; }

    private static readonly Brush Claro = Hex("#17FFFFFF"), Oscuro = Hex("#1A000000");

    /// <summary>Makes it a button: brightness on hover, one pixel down and darker while pressed (.bt:hover / .pieza:active).</summary>
    public Pieza Boton(Action accion)
    {
        Cursor = Cursors.Hand;
        var abajo = false;
        var t = new TranslateTransform();
        RenderTransform = t;
        MouseEnter += (_, _) => _brillo.Fill = Claro;
        MouseLeave += (_, _) => { _brillo.Fill = Brushes.Transparent; abajo = false; t.Y = 0; };
        MouseLeftButtonDown += (_, e) => { e.Handled = true; abajo = true; t.Y = Q; _brillo.Fill = Oscuro; };
        MouseLeftButtonUp += (_, e) =>
        {
            e.Handled = true; t.Y = 0; _brillo.Fill = IsMouseOver ? Claro : Brushes.Transparent;
            if (!abajo) return;
            abajo = false; Services.Sonido.Tocar("ok"); accion();
        };
        return this;
    }

    public static Brush Color(string clave) => (Brush)Application.Current.FindResource(clave);

    // ---- icons ----------------------------------------------------------------------------------------------------

    private static readonly Dictionary<string, BitmapImage> Pngs = [];

    /// <summary>One of the prototype's 16-px icons (assets/ui), k screen pixels per icon pixel.</summary>
    public static Image Png(string nombre, int k)
    {
        if (!Pngs.TryGetValue(nombre, out var b))
        {
            b = new BitmapImage(new Uri($"pack://application:,,,/Assets/Ui/{nombre}.png"));
            b.Freeze();
            Pngs[nombre] = b;
        }
        var i = new Image { Source = b, Width = 16 * k, Height = 16 * k, Stretch = Stretch.Fill, SnapsToDevicePixels = true };
        RenderOptions.SetBitmapScalingMode(i, BitmapScalingMode.NearestNeighbor);
        return i;
    }

    public static readonly string[] Arriba = ["...X...", "..XXX..", ".XX.XX.", "XX...XX", "X.....X"];
    public static readonly string[] Abajo = ["X.....X", "XX...XX", ".XX.XX.", "..XXX..", "...X..."];
    public static readonly string[] Subir = ["..X..", ".XXX.", "X.X.X", "..X..", "..X.."];
    public static readonly string[] Bajar = ["..X..", "..X..", "X.X.X", ".XXX.", "..X.."];
    public static readonly string[] Personita = [".XXX.", ".XXX.", ".....", ".XXX.", "XXXXX"];
    public static readonly string[] Llave = ["XX.XX", "XXXXX", ".XXX.", "..X..", "..X.."];
    public static readonly string[] Puntos = ["XX.XX.XX", "XX.XX.XX"];

    /// <summary>The prototype's pix(): one cell = c screen pixels.</summary>
    public static FrameworkElement Pix(string[] filas, Brush color, int c)
    {
        var g = new GeometryGroup();
        for (var y = 0; y < filas.Length; y++)
            for (var x = 0; x < filas[y].Length; x++)
                if (filas[y][x] is 'X' or '#') g.Children.Add(new RectangleGeometry(new Rect(x * c, y * c, c, c)));
        g.Freeze();
        return new Path { Data = g, Fill = color, Width = filas[0].Length * c, Height = filas.Length * c, SnapsToDevicePixels = true };
    }

    // ---- the account's face (app.js caraDe; the real skin comes later) ---------------------------------------------

    private static readonly string[] CaraBase = ["HHHHHHHH", "HHHHHHHH", "HSSSSSSH", "SSSSSSSS", "SWESSEWS", "SSSssSSS", "SSMMMMSS", "SSSSSSSS"];
    private static readonly Dictionary<char, string>[] CaraPal =
    [
        new() { ['H'] = "#3B1E1A", ['S'] = "#F0B080", ['s'] = "#C46A3C", ['W'] = "#F7F3F5", ['E'] = "#8E2468", ['M'] = "#7A3A26" },
        new() { ['H'] = "#E8C15A", ['S'] = "#E8A98A", ['s'] = "#B9684A", ['W'] = "#F7F3F5", ['E'] = "#2B6FB5", ['M'] = "#8E3B3B" },
        new() { ['H'] = "#C2411F", ['S'] = "#F6D2B8", ['s'] = "#D99A78", ['W'] = "#F7F3F5", ['E'] = "#2E8B57", ['M'] = "#9A4A4A" },
        new() { ['H'] = "#202028", ['S'] = "#8D5A3C", ['s'] = "#5F3A24", ['W'] = "#F7F3F5", ['E'] = "#1D1D1D", ['M'] = "#4A2616" },
        new() { ['H'] = "#D63D9E", ['S'] = "#F0B080", ['s'] = "#C46A3C", ['W'] = "#F7F3F5", ['E'] = "#3B1E1A", ['M'] = "#7A3A26" },
    ];

    public static FrameworkElement Cara(string nombre, int c)
    {
        uint n = 0;
        foreach (var ch in nombre) n = n * 31 + ch;
        var pal = CaraPal[n % (uint)CaraPal.Length];
        var lienzo = new Canvas { Width = 8 * c, Height = 8 * c };
        // hard shadow one step below (.sombra)
        lienzo.Children.Add(new Rectangle { Width = 8 * c, Height = 8 * c, Fill = Sombra, RenderTransform = new TranslateTransform(0, Q) });
        foreach (var grupo in CaraBase.SelectMany((f, y) => f.Select((v, x) => (v, x, y))).GroupBy(t => t.v))
        {
            var g = new GeometryGroup();
            foreach (var (_, x, y) in grupo) g.Children.Add(new RectangleGeometry(new Rect(x * c, y * c, c, c)));
            lienzo.Children.Add(new Path { Data = g, Fill = Hex(pal[grupo.Key]) });
        }
        return lienzo;
    }
}
