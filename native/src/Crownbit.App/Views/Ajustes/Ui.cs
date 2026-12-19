using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using Crownbit.App.Services;
using Crownbit.App.Views.Home;

namespace Crownbit.App.Views.Ajustes;

/// <summary>
/// The prototype's controls for Novedades, Ajustes, Login and the maintenance screen (app.css / estilo-pixel.css / mando.css): .bt,
/// .interruptor, .segmentos, .campo, the dialog and the drop-down menu. Sizes are the prototype's 1920×1080 pixels (S), the pixel step is Q.
/// The frames are Home/Pieza's.
/// </summary>
internal static class Ui
{
    public static double S(double n) => Pieza.S(n);
    public static int Q => Pieza.Q;
    public static Brush Hex(string h) => Pieza.Hex(h);
    public static Brush C(string clave) => Pieza.Color(clave);
    public static FontFamily Fuente => (FontFamily)Application.Current.FindResource("FuenteTexto");
    public static FontFamily Pixel => (FontFamily)Application.Current.FindResource("FuentePixel");
    public static readonly FontFamily Mono = new("Consolas");

    public static readonly Brush Vidrio = Congelar(new LinearGradientBrush(Color.FromArgb(0xF5, 0x36, 0x2C, 0x40), Color.FromArgb(0xF5, 0x29, 0x21, 0x32), 90));
    public static readonly Brush VidrioLuz = Hex("#24A28AAA"), VidrioMarco = Hex("#9F87AA");
    public static readonly Brush Linea = Hex("#14F7F3F5"), Reposo = Hex("#659C88AA"), Tapa = Hex("#B80A080B");
    public static Brush Congelar(Brush b) { b.Freeze(); return b; }

    /// <summary>Monday-proof Spanish dates of the prototype (fmtFecha): "8 dic 2026".</summary>
    public static readonly string[] Meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    public static string Fecha(DateTime d) => $"{d.Day} {Meses[d.Month - 1]} {d.Year}";

    public static TextBlock T(string texto, double talla, string color = "Blanco", FontWeight? peso = null, FontFamily? fuente = null, double alto = 1.5) => new()
    {
        Text = texto, FontFamily = fuente ?? Fuente, FontSize = S(talla), FontWeight = peso ?? FontWeights.Normal, Foreground = C(color),
        LineHeight = Math.Round(S(talla) * alto), LineStackingStrategy = LineStackingStrategy.BlockLineHeight, TextWrapping = TextWrapping.Wrap,
        VerticalAlignment = VerticalAlignment.Center,
    };

    /// <summary>Jersey 10 (the prototype's --f-pix), crisp.</summary>
    public static TextBlock Pix(string texto, double talla, double alto = 1.1)
    {
        var t = T(texto, talla, "Blanco", null, Pixel, alto);
        TextOptions.SetTextRenderingMode(t, TextRenderingMode.Aliased);
        t.TextWrapping = TextWrapping.NoWrap; t.TextTrimming = TextTrimming.CharacterEllipsis;
        return t;
    }

    public static Image Icono(string nombre, int k) => Pieza.Png(nombre, k);

    /// <summary>Stair rectangle of the interruptor (clip-path with --r and --p).</summary>
    public static Geometry Pildora(double w, double h, double r, double p)
    {
        var pts = new[]
        {
            new Point(r, 0), new Point(w - r, 0), new Point(w - r, p), new Point(w - p, p), new Point(w - p, r), new Point(w, r),
            new Point(w, h - r), new Point(w - p, h - r), new Point(w - p, h - p), new Point(w - r, h - p), new Point(w - r, h), new Point(r, h),
            new Point(r, h - p), new Point(p, h - p), new Point(p, h - r), new Point(0, h - r), new Point(0, r), new Point(p, r), new Point(p, p), new Point(r, p),
        };
        var g = new PathGeometry([new PathFigure(pts[0], [new PolyLineSegment(pts.Skip(1), true)], true)]);
        g.Freeze();
        return g;
    }

    /// <summary>The micro frame (--micro-marco): 2 px corners cut.</summary>
    public static Geometry Micro(double w, double h) => Pildora(w, h, Math.Max(1, Math.Round(Q / 2.0)), Math.Max(1, Math.Round(Q / 2.0)));

    /// <summary>cubic-bezier easing of the prototype (E.llega, E.sale, --e-foco).</summary>
    public sealed class Curva(double x1, double y1, double x2, double y2) : IEasingFunction
    {
        public double Ease(double t)
        {
            if (t <= 0) return 0;
            if (t >= 1) return 1;
            double u = t;
            for (var i = 0; i < 8; i++)
            {
                double x = B(u, x1, x2) - t, d = D(u, x1, x2);
                if (Math.Abs(x) < 1e-5 || Math.Abs(d) < 1e-6) break;
                u = Math.Clamp(u - x / d, 0, 1);
            }
            return B(u, y1, y2);
        }
        private static double B(double u, double a, double b) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
        private static double D(double u, double a, double b) => 3 * a * (1 - u) * (1 - u) + 6 * (b - a) * u * (1 - u) + 3 * (1 - b) * u * u;
    }
    public static readonly IEasingFunction Llega = new Curva(.16, 1, .3, 1), Sale = new Curva(.23, 1, .32, 1), Foco = new Curva(.2, .8, .2, 1);

    public static void Animar(UIElement e, DependencyProperty p, double de, double a, int ms, IEasingFunction? curva = null, int retraso = 0, Action? fin = null)
    {
        var an = new DoubleAnimation(de, a, TimeSpan.FromMilliseconds(ms)) { EasingFunction = curva ?? Llega, BeginTime = TimeSpan.FromMilliseconds(retraso), FillBehavior = FillBehavior.Stop };
        if (fin != null) an.Completed += (_, _) => fin();
        e.SetValue(p, a);
        e.BeginAnimation(p, an);
    }

    public static void Animar(Animatable o, DependencyProperty p, double de, double a, int ms, IEasingFunction? curva = null, int retraso = 0)
    {
        var an = new DoubleAnimation(de, a, TimeSpan.FromMilliseconds(ms)) { EasingFunction = curva ?? Llega, BeginTime = TimeSpan.FromMilliseconds(retraso), FillBehavior = FillBehavior.Stop };
        o.SetValue(p, a);
        o.BeginAnimation(p, an);
    }

    /// <summary>"fade up" of the panel's parts (opacity 0, translateY(8px) → none).</summary>
    public static void Subir(UIElement e, double dy, int ms, int retraso)
    {
        var t = e.RenderTransform as TranslateTransform ?? new TranslateTransform();
        e.RenderTransform = t;
        Animar(e, UIElement.OpacityProperty, 0, 1, ms, Llega, retraso);
        Animar(t, TranslateTransform.YProperty, S(dy), 0, ms, Llega, retraso);
        if (retraso > 0) { e.Opacity = 0; t.Y = S(dy); }
    }
}

/// <summary>Anything the cursor of a panel can stand on.</summary>
internal interface IFoco
{
    FrameworkElement Vista { get; }
    void Foco(bool si);
}

/// <summary>.bt: a Pieza with the two relief bands, its text and icon; activo = pink frame (.bt.activo / aria-pressed).</summary>
internal sealed class Bt : Grid, IFoco
{
    public enum Tipo { Normal, Primario, Peligro }
    public readonly Pieza Pieza;
    public readonly Action Accion;
    private readonly Tipo _tipo;
    private bool _activo;
    public FrameworkElement Vista => this;
    public FrameworkElement Contenido { get; }

    public Bt(UIElement contenido, Action accion, double? ancho = null, double alto = 44, Tipo tipo = Tipo.Normal, double pad = 20, bool izquierda = false)
    {
        Accion = accion; _tipo = tipo;
        var caja = new Border { Child = contenido, Padding = new Thickness(Ui.S(pad), 0, Ui.S(pad), 0), HorizontalAlignment = izquierda ? HorizontalAlignment.Stretch : HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        Contenido = caja;
        caja.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var w = ancho ?? Math.Ceiling(caja.DesiredSize.Width);
        var (cara, luz, sombra, marco) = Colores();
        Pieza = new Pieza(w, Ui.S(alto), cara, marco, caja, luz, sombra, conSombra: false);
        Pieza.Boton(() => { if (IsEnabled) Accion(); });
        Children.Add(Pieza);
        Width = w; Height = Ui.S(alto);
        IsEnabledChanged += (_, _) => Opacity = IsEnabled ? 1 : .4;
    }

    /// <summary>Text (and optional icon) the prototype way: gap 10, font --t-sec 16, weight 500.</summary>
    public static Bt Texto(string texto, Action accion, Tipo tipo = Tipo.Normal, string? icono = null, double alto = 44, double talla = 16, double pad = 20, double? ancho = null)
    {
        var fila = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
        if (icono != null) { var i = Ui.Icono(icono, Pieza.K2); i.Margin = new Thickness(0, 0, Ui.S(10), 0); i.VerticalAlignment = VerticalAlignment.Center; fila.Children.Add(i); }
        var color = tipo == Tipo.Primario ? "#141116" : "#FFF7ED";
        var t = new TextBlock { Text = texto, FontFamily = Ui.Fuente, FontSize = Ui.S(talla), FontWeight = tipo == Tipo.Primario ? FontWeights.SemiBold : FontWeights.Medium, Foreground = Ui.Hex(color), VerticalAlignment = VerticalAlignment.Center };
        fila.Children.Add(t);
        return new Bt(fila, accion, ancho, alto, tipo, pad);
    }

    private (Brush, Brush, Brush, Brush) Colores() => _tipo switch
    {
        Tipo.Primario => (Ui.Hex("#D63D9E"), Ui.Hex("#FFC4E6"), Ui.Hex("#8E2468"), Ui.Hex("#F07CC4")),
        Tipo.Peligro => (Ui.Hex("#5A2A33"), Ui.Hex("#8A4450"), Ui.Hex("#3A1A21"), Ui.Hex("#E5484D")),
        _ => (Ui.Hex("#756484"), _activo ? Ui.Hex("#D2ABC6") : Ui.Hex("#D6CAE3"), Ui.Hex("#51415F"), _activo ? Ui.Hex("#F07CC4") : Ui.Hex("#8F7CA6")),
    };

    public bool Activo
    {
        get => _activo;
        set { _activo = value; var (c, l, s, m) = Colores(); Pieza.Colores(c, l, s, m); }
    }

    public void Foco(bool si) => Pieza.Foco(si);
}

/// <summary>.interruptor: stepped pill (16p × 8p) with a knob that slides 8p (transform .18s --e-foco).</summary>
internal sealed class Interruptor : Grid, IFoco
{
    private readonly Path _carril = new(), _mando = new();
    private readonly Rectangle _luz = new(), _sombra = new(), _sombraMando = new();
    private readonly Grid _pomo = new();
    private readonly Border _anillo = new() { IsHitTestVisible = false };
    private readonly TranslateTransform _t = new();
    private bool _valor;
    private readonly Action<bool> _cambio;
    public FrameworkElement Vista => this;
    public bool Valor => _valor;

    public Interruptor(bool valor, Action<bool> cambio)
    {
        _valor = valor; _cambio = cambio;
        var p = Ui.Q;
        double w = 16 * p, h = 8 * p;
        Width = w; Height = h; Cursor = Cursors.Hand; Background = Brushes.Transparent;
        var forma = Ui.Pildora(w, h, 3 * p, p);
        var carril = new Grid { Clip = forma };
        _carril.Data = forma;
        _luz.Height = Math.Max(1, Math.Round(p * .75)); _luz.VerticalAlignment = VerticalAlignment.Top;
        _sombra.Height = p; _sombra.VerticalAlignment = VerticalAlignment.Bottom;
        carril.Children.Add(_carril); carril.Children.Add(_luz); carril.Children.Add(_sombra);
        var fm = Ui.Pildora(6 * p, 6 * p, 2 * p, p);
        _pomo.Width = _pomo.Height = 6 * p; _pomo.Clip = fm; _pomo.HorizontalAlignment = HorizontalAlignment.Left; _pomo.VerticalAlignment = VerticalAlignment.Top;
        _pomo.Margin = new Thickness(p, p, 0, 0); _pomo.RenderTransform = _t;
        _mando.Data = fm; _mando.Fill = Ui.Hex("#FFEDDF");
        _sombraMando.Height = p; _sombraMando.VerticalAlignment = VerticalAlignment.Bottom; _sombraMando.Fill = Ui.Hex("#BCA3BD");
        _pomo.Children.Add(_mando); _pomo.Children.Add(_sombraMando);
        _anillo.Margin = new Thickness(-2); _anillo.BorderThickness = new Thickness(2);
        Children.Add(carril); Children.Add(_pomo); Children.Add(_anillo);
        Pintar(false);
        MouseLeftButtonUp += (_, e) => { e.Handled = true; Alternar(); };
    }

    public void Alternar()
    {
        _valor = !_valor;
        Sonido.Tocar(_valor ? "interruptor-on" : "interruptor-off");
        Pintar(true);
        _cambio(_valor);
    }

    private void Pintar(bool animar)
    {
        _carril.Fill = _valor ? Ui.C("Rosa") : Ui.Hex("#564461");
        _luz.Fill = _valor ? Ui.C("RosaLuz") : Ui.Hex("#8C7599");
        _sombra.Fill = _valor ? Ui.C("RosaHondo") : Ui.Hex("#382C45");
        var x = _valor ? 8 * Ui.Q : 0;
        if (animar) Ui.Animar(_t, TranslateTransform.XProperty, _t.X, x, 180, Ui.Foco); else _t.X = x;
    }

    public void Foco(bool si) => _anillo.BorderBrush = si ? Ui.C("RosaLuz") : null;
}

/// <summary>.segmentos[role=slider]: n squares of 6p; ←/→ only change it while editing (mando.css .editando: white ring, blinking arrows).</summary>
internal sealed class Segmentos : Grid, IFoco
{
    private readonly StackPanel _fila = new() { Orientation = Orientation.Horizontal };
    private readonly List<Path> _segs = [];
    private readonly Border _anillo = new() { IsHitTestVisible = false }, _negro = new() { IsHitTestVisible = false };
    private readonly FrameworkElement _izq, _der;
    private readonly System.Windows.Threading.DispatcherTimer _parpadeo = new() { Interval = TimeSpan.FromMilliseconds(400) };
    private readonly int _n;
    private readonly Func<int, int> _poner;   // index of the square clicked (1..n) → value set; returns how many are lit
    public FrameworkElement Vista => this;
    public Func<int> Encendidos;

    public Segmentos(int n, Func<int> encendidos, Func<int, int> desdeCuadro)
    {
        _n = n; Encendidos = encendidos; _poner = desdeCuadro;
        var p = Ui.Q;
        Background = Brushes.Transparent;
        _fila.Margin = new Thickness(Ui.S(2), Ui.S(8), Ui.S(2), Ui.S(8));
        var lado = 6 * p;
        var forma = Ui.Micro(lado, lado);
        for (var i = 0; i < n; i++)
        {
            var g = new Grid { Width = lado, Height = lado, Clip = forma, Margin = new Thickness(0, 0, i < n - 1 ? p : 0, 0) };
            var cara = new Path { Data = forma };
            g.Children.Add(cara);
            g.Children.Add(new Rectangle { Height = Math.Max(1, Math.Round(p / 2.0)), VerticalAlignment = VerticalAlignment.Bottom, Fill = Ui.Hex("#5830223B") });
            _segs.Add(cara);
            _fila.Children.Add(g);
        }
        _negro.BorderThickness = new Thickness(p); _negro.Margin = new Thickness(-p);
        _anillo.BorderThickness = new Thickness(p); _anillo.Margin = new Thickness(-2 * p);
        string[] flecha = ["X..", "XX.", "XXX", "XX.", "X.."];
        _der = Pieza.Pix(flecha, Ui.C("Blanco"), p);
        _izq = Pieza.Pix(flecha, Ui.C("Blanco"), p);
        _izq.RenderTransform = new ScaleTransform(-1, 1, 1.5 * p, 0);
        foreach (var f in new[] { _izq, _der }) { f.VerticalAlignment = VerticalAlignment.Center; f.Visibility = Visibility.Collapsed; f.IsHitTestVisible = false; }
        _izq.HorizontalAlignment = HorizontalAlignment.Left; _izq.Margin = new Thickness(-6 * p, 0, 0, 0);
        _der.HorizontalAlignment = HorizontalAlignment.Right; _der.Margin = new Thickness(0, 0, -6 * p, 0);
        Children.Add(_negro); Children.Add(_anillo); Children.Add(_fila); Children.Add(_izq); Children.Add(_der);
        var claro = true;
        _parpadeo.Tick += (_, _) => { claro = !claro; foreach (var f in new[] { _izq, _der }) ((Path)f).Fill = claro ? Ui.C("Blanco") : Ui.C("RosaLuz"); };
        Pintar();
        Cursor = Cursors.Hand;
        MouseLeftButtonDown += (_, e) => { e.Handled = true; CaptureMouse(); Desde(e.GetPosition(_fila).X); };
        MouseMove += (_, e) => { if (IsMouseCaptured) Desde(e.GetPosition(_fila).X); };
        MouseLeftButtonUp += (_, e) => { e.Handled = true; if (IsMouseCaptured) { ReleaseMouseCapture(); Suelto?.Invoke(); } };
        MouseWheel += (_, e) => { e.Handled = true; Rueda?.Invoke(e.Delta > 0 ? 1 : -1); };
    }

    public Action? Suelto;
    public Action<int>? Rueda;

    private void Desde(double x)
    {
        var w = _fila.ActualWidth;
        if (w <= 0) return;
        _poner(Math.Clamp((int)Math.Ceiling(x / w * _n), 0, _n));
        Pintar();
    }

    public void Pintar()
    {
        var k = Encendidos();
        for (var i = 0; i < _segs.Count; i++) _segs[i].Fill = i < k ? Ui.C("Rosa") : Ui.Reposo;
    }

    private bool _foco, _editando;
    public void Foco(bool si) { _foco = si; Marco(); }
    public bool Editando { get => _editando; set { _editando = value; Marco(); } }

    private void Marco()
    {
        _anillo.BorderBrush = _editando ? Ui.C("Blanco") : _foco ? Ui.C("RosaLuz") : null;
        _anillo.Margin = new Thickness(_editando ? -2 * Ui.Q : -2 * Ui.Q);
        _negro.BorderBrush = _editando ? Ui.Hex("#141116") : _foco ? Ui.C("RosaLuz") : null;
        Background = _editando ? Ui.Hex("#47374F") : Brushes.Transparent;
        _izq.Visibility = _der.Visibility = _editando ? Visibility.Visible : Visibility.Collapsed;
        if (_editando) _parpadeo.Start(); else _parpadeo.Stop();
    }
}

/// <summary>.campo (and .area): a framed text box; the frame turns marco-foco while it has the cursor.</summary>
internal sealed class Campo : Grid, IFoco
{
    public readonly TextBox Caja;
    private readonly Pieza _pieza;
    public FrameworkElement Vista => this;

    public Campo(string valor, double ancho, string? placeholder = null, bool mono = true, double alto = 44, bool varias = false, UIElement? antes = null)
    {
        Caja = new TextBox
        {
            Text = valor, Background = Brushes.Transparent, BorderThickness = new Thickness(0), Foreground = Ui.C("Blanco"), CaretBrush = Ui.C("Rosa"),
            FontFamily = mono ? Ui.Mono : Ui.Fuente, FontSize = Ui.S(16), VerticalAlignment = varias ? VerticalAlignment.Stretch : VerticalAlignment.Center,
            SelectionBrush = Ui.C("Rosa"), AcceptsReturn = false, TextWrapping = varias ? TextWrapping.Wrap : TextWrapping.NoWrap, Padding = new Thickness(0),
        };
        var dentro = new DockPanel { Margin = varias ? new Thickness(Ui.S(14), Ui.S(10), Ui.S(14), Ui.S(10)) : new Thickness(Ui.S(16), 0, Ui.S(16), 0) };
        if (antes != null) { DockPanel.SetDock(antes, Dock.Left); ((FrameworkElement)antes).Margin = new Thickness(0, 0, Ui.S(10), 0); ((FrameworkElement)antes).VerticalAlignment = VerticalAlignment.Center; dentro.Children.Add(antes); }
        var capa = new Grid();
        if (placeholder != null)
        {
            var ph = new TextBlock { Text = placeholder, FontFamily = Caja.FontFamily, FontSize = Caja.FontSize, Foreground = Ui.C("Txt2"), VerticalAlignment = Caja.VerticalAlignment, IsHitTestVisible = false, Margin = new Thickness(2, 0, 0, 0) };
            void Ver() => ph.Visibility = Caja.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
            Caja.TextChanged += (_, _) => Ver(); Ver();
            capa.Children.Add(ph);
        }
        capa.Children.Add(Caja);
        dentro.Children.Add(capa);
        _pieza = new Pieza(ancho, Ui.S(alto), Ui.Hex("#2B2234"), Ui.Hex("#887391"), dentro, conSombra: false);
        Children.Add(_pieza);
        Width = ancho; Height = Ui.S(alto);
        Caja.GotKeyboardFocus += (_, _) => _pieza.Foco(true);
        Caja.LostKeyboardFocus += (_, _) => _pieza.Foco(_cursor);
    }

    private bool _cursor;
    public void Foco(bool si)
    {
        _cursor = si;
        _pieza.Foco(si || Caja.IsKeyboardFocused);
        if (si && !Caja.IsKeyboardFocused) { Caja.Focus(); Caja.CaretIndex = Caja.Text.Length; }
        else if (!si && Caja.IsKeyboardFocused) Window.GetWindow(this)?.Focus();
    }
}

/// <summary>The prototype's dialog (abrirDialogo + dialogoNuevo): veil, glass box 640 wide, Geist title, buttons in a row.</summary>
internal sealed class Dialogo : Grid
{
    public readonly List<Bt> Botones = [];
    public readonly List<IFoco> Extras = [];   // e.g. the casilla of desinstalar
    public int I;
    public ScrollViewer? Desplazable;
    private readonly Action<Dialogo> _cerrar;
    private readonly Grid _caja;

    public Dialogo(string titulo, IEnumerable<UIElement> cuerpo, Action<Dialogo> cerrar, bool geist = true)
    {
        _cerrar = cerrar;
        var tapa = new Rectangle { Fill = Ui.Tapa };
        tapa.MouseLeftButtonUp += (_, _) => Cerrar();
        Children.Add(tapa);
        var pila = new StackPanel { Margin = new Thickness(Ui.S(40), Ui.S(32), Ui.S(40), Ui.S(32)) };
        var h2 = geist ? Ui.T(titulo, 32, "Blanco", FontWeights.SemiBold, alto: 1.2) : Ui.Pix(titulo, 52, 1.05);
        pila.Children.Add(h2);
        foreach (var c in cuerpo) { if (c is FrameworkElement f) f.Margin = new Thickness(0, Ui.S(20), 0, 0); pila.Children.Add(c); }
        var ancho = Ui.S(640);
        pila.Measure(new Size(ancho, double.PositiveInfinity));
        var alto = Math.Ceiling(pila.DesiredSize.Height);
        var dentro = new Grid { Children = { new Rectangle { Height = Ui.Q, VerticalAlignment = VerticalAlignment.Top, Fill = Ui.VidrioLuz }, pila } };
        var pieza = new Pieza(ancho, alto, Ui.Vidrio, Ui.VidrioMarco, dentro);
        _caja = new Grid { Width = ancho, Height = alto, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, Children = { pieza }, RenderTransformOrigin = new Point(.5, .5) };
        Children.Add(_caja);
        Ui.Animar(tapa, OpacityProperty, 0, 1, 180, new Ui.Curva(.25, .1, .25, 1));
        var esc = new ScaleTransform(.96, .96);
        _caja.RenderTransform = esc;
        Ui.Animar(_caja, OpacityProperty, 0, 1, 220);
        Ui.Animar(esc, ScaleTransform.ScaleXProperty, .96, 1, 220);
        Ui.Animar(esc, ScaleTransform.ScaleYProperty, .96, 1, 220);
    }

    public static StackPanel Fila(params Bt[] botones)
    {
        var f = new StackPanel { Orientation = Orientation.Horizontal };
        for (var i = 0; i < botones.Length; i++) { if (i > 0) botones[i].Margin = new Thickness(Ui.S(12), 0, 0, 0); f.Children.Add(botones[i]); }
        return f;
    }

    public IReadOnlyList<IFoco> Focos => [.. Extras, .. Botones];

    public void Marcar() { var f = Focos; for (var k = 0; k < f.Count; k++) f[k].Foco(k == I); }

    public void Mover(Navegacion.Direccion d)
    {
        var f = Focos;
        if (f.Count == 0) return;
        var paso = d is Navegacion.Direccion.Derecha or Navegacion.Direccion.Abajo ? 1 : -1;
        if (Desplazable != null && d is Navegacion.Direccion.Arriba or Navegacion.Direccion.Abajo && Extras.Count == 0)
        {
            Desplazable.ScrollToVerticalOffset(Desplazable.VerticalOffset + paso * Ui.S(48));
            return;
        }
        var n = Math.Clamp(I + paso, 0, f.Count - 1);
        if (n == I) return;
        I = n; Sonido.Tocar("foco"); Marcar();
    }

    public void Aceptar()
    {
        var f = Focos;
        if (I >= f.Count) return;
        if (f[I] is Bt b) { Sonido.Tocar("ok"); b.Accion(); }
        else if (f[I] is Casilla c) c.Alternar();
    }

    private bool _cerrando;
    public void Cerrar()
    {
        if (_cerrando) return;
        _cerrando = true;
        IsHitTestVisible = false;
        Ui.Animar(this, OpacityProperty, 1, 0, 140, Ui.Sale, 0, () => _cerrar(this));
    }
}

/// <summary>.casilla (desinstalar): an 8p box that turns red with a tick, label and small note.</summary>
internal sealed class Casilla : StackPanel, IFoco
{
    private readonly Border _caja = new();
    private readonly FrameworkElement _tick;
    public bool Valor { get; private set; }
    private readonly Action<bool> _cambio;
    public FrameworkElement Vista => this;

    public Casilla(string etiqueta, string nota, Action<bool> cambio)
    {
        _cambio = cambio;
        Orientation = Orientation.Horizontal; Cursor = Cursors.Hand; Background = Brushes.Transparent;
        var p = Ui.Q;
        _tick = Pieza.Pix(["......X", ".....XX", "X...XX.", "XX.XX..", ".XXX...", "..X...."], Ui.C("Blanco"), Math.Max(1, p / 2));
        _tick.HorizontalAlignment = HorizontalAlignment.Center; _tick.VerticalAlignment = VerticalAlignment.Center;
        _caja.Width = _caja.Height = 8 * p; _caja.BorderThickness = new Thickness(p); _caja.Child = _tick; _caja.VerticalAlignment = VerticalAlignment.Top;
        _caja.Clip = Ui.Pildora(8 * p, 8 * p, p, p);
        var textos = new StackPanel { Margin = new Thickness(Ui.S(12), 0, 0, 0), MaxWidth = Ui.S(500) };
        textos.Children.Add(Ui.T(etiqueta, 18));
        textos.Children.Add(Ui.T(nota, 14, "Txt2"));
        Children.Add(_caja); Children.Add(textos);
        Margin = new Thickness(0, Ui.S(4), 0, Ui.S(4));
        Pintar(false);
        MouseLeftButtonUp += (_, _) => Alternar();
    }

    public void Alternar() { Valor = !Valor; Sonido.Tocar(Valor ? "interruptor-on" : "interruptor-off"); Pintar(_f); _cambio(Valor); }
    private bool _f;
    private void Pintar(bool foco)
    {
        _caja.Background = Valor ? Ui.C("Error") : Ui.Hex("#141116");
        _caja.BorderBrush = foco ? Ui.C("RosaLuz") : Valor ? Ui.C("Error") : Ui.Hex("#87D9C3E4");
        _tick.Visibility = Valor ? Visibility.Visible : Visibility.Hidden;
    }
    public void Foco(bool si) { _f = si; Pintar(si); }
}

/// <summary>The drop-down (app.js menu() under a .bt): glass, items 44 tall, the chosen one in rosa-luz.</summary>
internal sealed class Menu : Grid
{
    private readonly List<(Border Fila, Action Hacer)> _items = [];
    public int I;
    private readonly Action _cerrar;

    public Menu(Rect ancla, IEnumerable<(string Texto, bool Marcado, Action Hacer)> opciones, Action cerrar)
    {
        _cerrar = cerrar;
        var tapa = new Rectangle { Fill = Brushes.Transparent };
        tapa.MouseLeftButtonDown += (_, e) => { e.Handled = true; Cerrar(); };
        Children.Add(tapa);
        var p = Ui.Q;
        var ancho = Math.Max(Ui.S(260), ancla.Width);
        var pila = new StackPanel { Margin = new Thickness(2 * p, 3 * p, 2 * p, 3 * p) };
        foreach (var (texto, marcado, hacer) in opciones)
        {
            var t = Ui.T(texto, 16, marcado ? "RosaLuz" : "Blanco");
            t.TextWrapping = TextWrapping.NoWrap; t.Margin = new Thickness(Ui.S(10), 0, Ui.S(10), 0);
            var fila = new Border { Child = t, MinHeight = Ui.S(44), Background = Brushes.Transparent, BorderThickness = new Thickness(2 * p), Cursor = Cursors.Hand, Clip = null };
            var i = _items.Count;
            fila.MouseEnter += (_, _) => { I = i; Marcar(); };
            fila.MouseLeftButtonUp += (_, e) => { e.Handled = true; Elegir(i); };
            _items.Add((fila, hacer));
            pila.Children.Add(fila);
        }
        pila.Measure(new Size(ancho - 4 * p, double.PositiveInfinity));
        var alto = Math.Ceiling(pila.DesiredSize.Height) + 6 * p;
        var caja = new Pieza(ancho, alto, Ui.Vidrio, Ui.VidrioMarco, pila) { HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top };
        caja.Margin = new Thickness(ancla.X, ancla.Bottom + Ui.S(8), 0, 0);
        Children.Add(caja);
        I = Math.Max(0, opciones.ToList().FindIndex(o => o.Marcado));
        Marcar();
        caja.RenderTransform = new ScaleTransform(.96, .96);
        Ui.Animar(caja, OpacityProperty, 0, 1, 140);
        Ui.Animar((ScaleTransform)caja.RenderTransform, ScaleTransform.ScaleXProperty, .96, 1, 140);
        Ui.Animar((ScaleTransform)caja.RenderTransform, ScaleTransform.ScaleYProperty, .96, 1, 140);
    }

    private void Marcar()
    {
        for (var k = 0; k < _items.Count; k++)
        {
            _items[k].Fila.Background = k == I ? Ui.Reposo : Brushes.Transparent;
            _items[k].Fila.BorderBrush = k == I ? Ui.C("RosaLuz") : Brushes.Transparent;
        }
    }

    public void Mover(int d) { var n = Math.Clamp(I + d, 0, _items.Count - 1); if (n != I) { I = n; Sonido.Tocar("foco"); Marcar(); } }
    public void Elegir(int i) { Sonido.Tocar("ok"); _cerrar(); _items[i].Hacer(); }
    public void Aceptar() { if (_items.Count > 0) Elegir(I); }
    public void Cerrar() { Sonido.Tocar("cerrar"); _cerrar(); }
}
