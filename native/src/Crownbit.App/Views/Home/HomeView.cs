using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Media.Media3D;
using System.Windows.Threading;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;
using static Crownbit.App.Views.Home.Pixel;

namespace Crownbit.App.Views.Home;

/// <summary>
/// T5. The Home: the row of modpack cards, their marks, Jugar, progress, detail and menus. Drawn on a 320×180 canvas (art pixels × P).
/// Navigation zones: the row, the bar under it, the open detail and the open menu. Arrows only move focus here (nothing changes a value).
/// </summary>
public sealed partial class HomeView : UserControl, INavegable
{
    private enum Zona { Fila, Barra, Detalle }
    private sealed record Accion(FrameworkElement Boton, Action Hacer);

    private readonly Canvas _lienzo = new() { HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
    private readonly Canvas _fila = new(), _detalle = new(), _barraCapa = new(), _menuCapa = new(), _estado = new(), _cab = new();
    private readonly TextBlock _aviso = new() { TextWrapping = TextWrapping.Wrap };
    private readonly Border _avisoCaja = new() { IsHitTestVisible = false, Opacity = 0, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
    private readonly Grid _avisoFila = new() { IsHitTestVisible = false };
    // #fondo: the focused modpack's art, decoded small and stretched (that is the blur: no live effect), darkened
    private readonly Image _fondo = new() { Stretch = Stretch.UniformToFill, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
    private readonly Border _fondoGris = new()
    {
        Background = new RadialGradientBrush(System.Windows.Media.Color.FromArgb(0x70, 0x64, 0x43, 0x5F), Colors.Transparent)
        { Center = new Point(.5, .53), GradientOrigin = new Point(.5, .53), RadiusX = .55 / .75, RadiusY = .48 / .75 },
    };
    private string? _fondoDe = "";
    private readonly Border _oscuro = new();
    private readonly Dictionary<string, FrameworkElement> _cartas = [];
    private readonly Dictionary<string, PackStatus> _estados = [];
    private readonly List<Accion> _barra = [], _fichas = [], _menu = [];
    private readonly DispatcherTimer _reloj = new() { Interval = TimeSpan.FromSeconds(30) };
    private readonly DispatcherTimer _clic = new() { Interval = TimeSpan.FromMilliseconds(280) };

    private Zona _zona = Zona.Fila;
    private List<Modpack> _packs = [];
    private string? _foco;
    private bool _abierto, _pidiendo;   // _abierto: the detail
    private int _iBarra = 2, _iFicha, _iMenu, _tics;

    private static Launcher L => Launcher.Instance;

    public HomeView()
    {
        Unica = this;
        Focusable = false;
        _avisoCaja.Child = _aviso;
        _avisoFila.Children.Add(_avisoCaja);
        foreach (var c in new UIElement[] { _cab, _fila, _detalle, _barraCapa, _estado, _avisoFila, _menuCapa }) _lienzo.Children.Add(c);
        RenderOptions.SetBitmapScalingMode(_fondo, BitmapScalingMode.Linear);
        var oscuro = _oscuro; oscuro.Background = (new Border { Background = new SolidColorBrush(System.Windows.Media.Color.FromArgb(0x66, 0, 0, 0)) }).Background;   // brightness(.6)
        var degradado = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(0, 1) };
        foreach (var (a, o) in new[] { (0.55, 0.0), (0.05, 0.3), (0.2, 0.65), (0.8, 1.0) })
            degradado.GradientStops.Add(new GradientStop(System.Windows.Media.Color.FromArgb((byte)(a * 255), 0x14, 0x11, 0x16), o));
        var fondo = new Grid { Background = Pieza.Hex("#282232"), ClipToBounds = true, Children = { _fondoGris, _fondo, oscuro, new Border { Background = degradado } } };
        Content = new Grid { Background = Brushes.Transparent, Children = { fondo, _lienzo } };

        _clic.Tick += (_, _) => { _clic.Stop(); AbrirDetalle(); };
        _reloj.Tick += (_, _) => { if (++_tics % 10 == 0) _ = L.RefreshNoticesAsync(); Pintar(); };
        MouseWheel += (_, e) => { if (_menu.Count == 0 && !_abierto) MoverFoco(e.Delta > 0 ? -1 : 1); };
        Escala.Cambio += _ => Pintar();
        L.Changed += Pintar;
        L.GameChanged += PintarJuego;
        L.Notice += Avisar;
        L.Failure += f => Avisar($"{f.Title}. {f.Message}");
        L.GameDone += _ => { _estados.Clear(); Pintar(); };
        L.JavaNeeded += n => Menu($"Falta Java {n.SuggestedMajor}", [("Instalar Java", () => _ = L.InstallJavaAsync()), ("Ahora no", () => _ = L.DismissJavaAsync())]);
        L.EngineLost += Avisar;
        Datos.Cambio += Pintar;
        PrepararArrastre();
        Demo();
        Pintar();
    }

    partial void Demo();
    partial void DemoEstados();

    public void AlEntrar()
    {
        _reloj.Start();
        _estados.Clear();       // Ajustes may have installed, repaired or switched something
        DemoEstados();
        Pintar();
        _ = Datos.LeerAsync();
    }

    public void AlSalir() { _reloj.Stop(); _clic.Stop(); CerrarMenu(); }

    // ---- what each modpack is in -------------------------------------------------------------------------------

    private Modpack? Enfocado => _packs.FirstOrDefault(p => p.Id == _foco);
    /// <summary>What plays when this card is played: its profile last used.</summary>
    private static string Juega(Modpack p) => L.PlayingIn(p.Id);
    private PackStatus? Estado(Modpack p) => L.Pack?.ServerId == Juega(p) ? L.Pack : _estados.GetValueOrDefault(Juega(p));
    private static EstadoPack? Avisos(Modpack p) => Datos.Packs.GetValueOrDefault(Juega(p));
    private static bool Fuera(Modpack p) => Avisos(p)?.Acceso.State == "whitelist";

    private static string? Falta(string? hasta, bool conHora)
    {
        if (!DateTimeOffset.TryParse(hasta, out var fin)) return null;
        var t = fin - L.ServerNow;
        if (t <= TimeSpan.Zero) return null;
        var texto = t.TotalHours >= 24 ? $"faltan {(int)t.TotalDays} d {t.Hours} h" : $"faltan {(int)t.TotalHours} h {t.Minutes} min";
        return $"{texto} ({fin.ToLocalTime().ToString(conHora ? "dd/MM HH:mm" : "dd/MM")})";
    }

    /// <summary>app.js faltan(): "Faltan 2 d 5 h", "Faltan 3 h 10 min", "Falta 1 min", "Falta menos de 1 min".</summary>
    private static string Faltan(TimeSpan t)
    {
        if (t.TotalMilliseconds < 60000) return "Falta menos de 1 min";
        int min = (int)t.TotalMinutes, hs = min / 60, d = hs / 24;
        if (d > 0) return $"Faltan {d} d" + (hs % 24 > 0 ? $" {hs % 24} h" : "");
        if (hs > 0) return $"Faltan {hs} h" + (min % 60 > 0 ? $" {min % 60} min" : "");
        return min == 1 ? "Falta 1 min" : $"Faltan {min} min";
    }

    private async Task PedirEstadosAsync()
    {
        if (!L.Connected || _pidiendo || _demo != null) return;
        var faltan = _packs.Select(Juega).Where(id => !_estados.ContainsKey(id)).ToList();
        if (faltan.Count == 0) return;
        _pidiendo = true;
        foreach (var id in faltan)
        {
            try { _estados[id] = await L.Client.CallAsync<PackStatus>("pack.status", new { id }); }
            catch (Exception ex) { App.Log("pack.status", ex); _estados[id] = new PackStatus(id, true, null, "", false, false, [], "play"); }
        }
        _pidiendo = false;
        Pintar();
    }

    // ---- painting ------------------------------------------------------------------------------------------------

    // Geometry: app.js geo() at 1920×1080, in S() (prototype pixels) ----------------------------------------------------
    private const double BW = 400, BH = 480, CY = 486, YBAR = 928, ALTO = 72;
    private static readonly double[] Saltos = [0, 390, 730];
    private static double S(double n) => Pieza.S(n);
    private static int Q => Pieza.Q;

    private void Pintar()
    {
        var hosts = _demo ?? L.Distro?.Servers.Where(s => s.ProfileOf == null).ToList() ?? [];
        _packs = hosts.OrderByDescending(p => Datos.Favoritos.Contains(p.Id)).ToList();
        if (_foco == null || _packs.All(p => p.Id != _foco)) _foco = _packs.FirstOrDefault(p => p.Id == L.HostId)?.Id ?? _packs.FirstOrDefault()?.Id;

        _lienzo.Width = U(Escala.AnchoBase);
        _lienzo.Height = U(Escala.AltoBase);
        PintarCab();
        PintarFondo();
        PintarCartas();
        PintarDetalle();
        PintarJuego();
        _ = PedirEstadosAsync();
    }

    // ---- #cab: who (skin head, name) and the clock, date and sound; the three dots are the window's (MainWindow) -------------

    private void PintarCab()
    {
        _cab.Children.Clear();
        var fila = new Grid { Width = S(1760), Height = S(52) };
        Canvas.SetLeft(fila, S(80)); Canvas.SetTop(fila, S(48));
        _cab.Children.Add(fila);

        var cuenta = L.Account;
        var nombre = cuenta?.DisplayName ?? "Sin sesión";
        var quien = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Center };
        var cara = CaraCuenta(cuenta?.Skin?.Head) ?? Pieza.Cara(nombre, (int)S(6));
        cara.VerticalAlignment = VerticalAlignment.Center;
        quien.Children.Add(cara);
        var textos = new StackPanel { Margin = new Thickness(S(14), 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        textos.Children.Add(new TextBlock { Text = nombre, FontFamily = Fuente, FontWeight = FontWeights.SemiBold, FontSize = S(18), Foreground = Color("Blanco") });
        textos.Children.Add(new TextBlock
        {
            Text = cuenta == null ? "Añade una cuenta en Ajustes" : L.IsOffline ? "Cuenta sin conexión" : "Cuenta de Microsoft",
            FontFamily = Fuente, FontSize = S(14), Foreground = Color("Txt2"),
        });
        quien.Children.Add(textos);
        fila.Children.Add(quien);

        var reloj = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center };
        var ahora = DateTime.Now;
        reloj.Children.Add(new TextBlock { Text = ahora.ToString("HH:mm"), FontFamily = Fuente, FontWeight = FontWeights.Medium, FontSize = S(28), Foreground = Color("Blanco"), VerticalAlignment = VerticalAlignment.Center });
        var fecha = ahora.ToString("ddd d MMM", System.Globalization.CultureInfo.GetCultureInfo("es-ES")).Replace(".", "").Replace(",", "");
        reloj.Children.Add(new TextBlock { Text = fecha, FontFamily = Fuente, FontSize = S(14), Foreground = Color("Txt2"), VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(S(14), 0, S(14), 0) });
        var sonido = new Pieza(S(52), S(52), BotonCara, BotonMarco, Centrado(Pieza.Png(Services.Sonido.Activado ? "sonido" : "silencio", Pieza.K2)), BotonLuz, BotonSombra)
            .Boton(() => { Services.Sonido.Activado = !Services.Sonido.Activado; Pintar(); });
        System.Windows.Automation.AutomationProperties.SetName(sonido, Services.Sonido.Activado ? "Silenciar" : "Activar sonido");
        reloj.Children.Add(sonido);
        reloj.Children.Add(new Border { Width = S(52 + 14) });   // the window's three dots go here
        fila.Children.Add(reloj);
    }

    private static string? _caraDe;
    private static BitmapImage? _caraImg;

    /// <summary>The account's real head (the engine draws it from the skin, 64×64, nearest neighbour) at 48 px with its hard shadow; null: none.</summary>
    internal static FrameworkElement? CaraCuenta(string? archivo)
    {
        if (string.IsNullOrEmpty(archivo) || !File.Exists(archivo)) return null;
        try
        {
            if (_caraDe != archivo)
            {
                var b = new BitmapImage();
                b.BeginInit(); b.UriSource = new Uri(archivo); b.CacheOption = BitmapCacheOption.OnLoad; b.CreateOptions = BitmapCreateOptions.IgnoreImageCache; b.EndInit(); b.Freeze();
                (_caraDe, _caraImg) = (archivo, b);
            }
            var lado = 8 * (int)S(6);
            var img = new Image { Source = _caraImg, Width = lado, Height = lado, Stretch = Stretch.Fill };
            RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.NearestNeighbor);
            return new Grid { Width = lado, Height = lado, Children = { new Border { Background = Pieza.Sombra, RenderTransform = new TranslateTransform(0, Q) }, img } };
        }
        catch (Exception ex) { App.Log("head", ex); return null; }
    }

    private static readonly FontFamily Fuente =(FontFamily)Application.Current.FindResource("FuenteTexto");
    private static readonly FontFamily Mono = new("Consolas");
    private static readonly Brush BotonCara = Pieza.Hex("#756484"), BotonLuz = Pieza.Hex("#D6CAE3"), BotonSombra = Pieza.Hex("#51415F"), BotonMarco = Pieza.Hex("#8F7CA6");

    private static FrameworkElement Centrado(FrameworkElement e) { e.HorizontalAlignment = HorizontalAlignment.Center; e.VerticalAlignment = VerticalAlignment.Center; return e; }

    // ---- #fondo -------------------------------------------------------------------------------------------------------

    private static readonly Dictionary<string, BitmapImage> Fotos = [];

    /// <summary>The art of a card, decoded at the width it is drawn (one copy per size).</summary>
    private BitmapImage? Foto(string? icono, int ancho)
    {
        if (!Uri.TryCreate(icono, UriKind.Absolute, out var url)) return null;
        var clave = $"{ancho}|{icono}";
        if (Fotos.TryGetValue(clave, out var f)) return f;
        try
        {
            f = new BitmapImage();
            f.BeginInit(); f.UriSource = url; f.DecodePixelWidth = ancho; f.CacheOption = BitmapCacheOption.OnLoad; f.EndInit();
            if (f.IsDownloading) f.DownloadCompleted += (_, _) => Pintar(); else f.Freeze();
            return Fotos[clave] = f;
        }
        catch (Exception ex) { App.Log("icon", ex); return null; }
    }

    private void PintarFondo()
    {
        var icono = Enfocado?.Icon;
        if (icono == _fondoDe) return;
        _fondoDe = icono;
        var foto = Foto(icono, Math.Max(16, (int)(S(1920) / 24)));   // 1/24 of the screen, stretched back smoothly: the prototype's blur(7px)
        _fondo.Source = foto;
        _fondo.Margin = new Thickness(-S(32));
        _oscuro.Visibility = foto == null ? Visibility.Collapsed : Visibility.Visible;
        _fondo.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(320)));
    }

    // ---- #fila: the strip of cards, the centre one flat, the others turned in perspective -----------------------------

    private void PintarCartas()
    {
        var antes = _cartas.ToDictionary(c => c.Key, c => new Point(Canvas.GetLeft(c.Value), Canvas.GetTop(c.Value)));
        var eraAbierto = _cartasAbierto;
        _cartasAbierto = _abierto;
        _fila.Children.Clear();
        _cartas.Clear();
        _fila.Width = S(1920); _fila.Height = S(800);
        if (_packs.Count == 0)
        {
            var vacio = Titulo(L.Connected ? "Todavía no hay modpacks" : "No pude conectar con el motor", 10);
            vacio.FontSize = S(52);
            vacio.TextAlignment = TextAlignment.Center;
            vacio.Width = S(1920);
            Canvas.SetTop(vacio, S(CY - 30));
            _fila.Children.Add(vacio);
            return;
        }
        var centro = _packs.FindIndex(p => p.Id == _foco);
        if (!_abierto) Pildora(_packs[centro].Name);
        double bw = S(BW), bh = S(BH);
        foreach (var i in Enumerable.Range(0, _packs.Count).OrderByDescending(i => Math.Abs(i - centro)))
        {
            var (p, d) = (_packs[i], i - centro);
            if (Math.Abs(d) > 2 || (_abierto && d != 0)) continue;
            double x, y;
            FrameworkElement carta;
            if (_abierto) { x = S(80); y = S(136); carta = Carta(p, true); }
            else
            {
                var a = Math.Abs(d);
                x = S(960 - BW / 2 + Math.Sign(d) * Saltos[a]);
                y = S(CY - BH / 2);
                carta = d == 0 ? Carta(p, true) : Lateral(Carta(p, false), bw, bh, d < 0 ? 32 : -32);
            }
            Canvas.SetLeft(carta, x); Canvas.SetTop(carta, y);
            _fila.Children.Add(carta);
            _cartas[p.Id] = carta;
            carta.MouseRightButtonUp += (_, e) => { e.Handled = true; Enfocar(p.Id); MenuJuego(p); };
            Clic(carta, p);
            if (!antes.TryGetValue(p.Id, out var viejo) || (Math.Abs(viejo.X - x) < 1 && Math.Abs(viejo.Y - y) < 1)) continue;
            if (eraAbierto != _abierto)   // the detail opens or closes: the card slides to its place (flip, 320 ms, --e-cajon)
            {
                carta.BeginAnimation(Canvas.LeftProperty, Movimiento.Anim(viejo.X, x, 320, Movimiento.Cajon));
                carta.BeginAnimation(Canvas.TopProperty, Movimiento.Anim(viejo.Y, y, 320, Movimiento.Cajon));
            }
            else carta.BeginAnimation(Canvas.LeftProperty, Movimiento.Anim(viejo.X, x, Resorte.Duracion, new Resorte()));   // the row's spring
        }
    }

    private bool _cartasAbierto;

    /// <summary>#pildora: the focused modpack's name on a glass plate (Jersey 10), 16 px over the card.</summary>
    private void Pildora(string nombre)
    {
        var t = new TextBlock { Text = nombre, Style = (Style)FindResource("Titulo"), FontSize = S(36), Foreground = Color("Blanco"), VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center };
        t.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var w = Math.Max(S(200), Math.Ceiling(t.DesiredSize.Width) + 2 * S(24));
        var vidrio = new LinearGradientBrush(System.Windows.Media.Color.FromArgb(0xF5, 0x36, 0x2C, 0x40), System.Windows.Media.Color.FromArgb(0xF5, 0x29, 0x21, 0x32), 90);
        var placa = new Pieza(w, S(48), vidrio, Pieza.Hex("#9F87AA"), t, Pieza.Hex("#24A28AAA"), Brushes.Transparent) { IsHitTestVisible = false };
        Canvas.SetLeft(placa, Math.Round((S(1920) - w) / 2)); Canvas.SetTop(placa, S(CY - BH / 2 - 48 - 16));
        _fila.Children.Add(placa);
        t.Opacity = 0;
        t.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(160)));
    }

    private FrameworkElement Carta(Modpack p, bool centro)
    {
        double bw = S(BW), bh = S(BH);
        var arte = new Grid();
        var inicial = Titulo(p.Name.Length > 0 ? p.Name[..1].ToUpperInvariant() : "?", 40, Color("RosaLuz"));
        inicial.FontSize = S(160);
        arte.Children.Add(Centrado(inicial));
        var (estado, avisos, fuera) = (Estado(p), Avisos(p), Fuera(p));
        if (Foto(p.Icon, (int)bw) is { } foto)
        {
            // .cara.no-instalado .arte: grayscale(.6) brightness(.7), baked into a copy of the art once
            var imagen = new Image { Source = estado is { Installed: false } ? Apagada(foto) : foto, Stretch = Stretch.UniformToFill, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
            RenderOptions.SetBitmapScalingMode(imagen, BitmapScalingMode.NearestNeighbor);
            arte.Children.Add(imagen);
        }
        arte.Children.Add(Marcas.Fila(bw, MarcasDe(p), centro));
        if (Datos.Favoritos.Contains(p.Id)) arte.Children.Add(Marcas.Favorito(centro));
        return Cara(arte, bw, bh, centro);
    }

    /// <summary>A card's face and frame; the centre one with its pink glow (.bloque.centro .halo::before, faded in .22 s).</summary>
    private FrameworkElement Cara(UIElement arte, double bw, double bh, bool centro)
    {
        var marco = centro ? Color(_zona == Zona.Fila ? "Rosa" : "MarcoNormal") : Pieza.Hex("#8B7899");
        var cara = new Pieza(bw, bh, Color("Sup2"), marco, arte) { Cursor = Cursors.Hand };
        if (!centro) return cara;
        var (luz, margen) = Marcas.Halo(bw, bh);
        var halo = new Image { Source = luz, Width = bw + 2 * margen, Height = bh + 2 * margen, Margin = new Thickness(-margen), IsHitTestVisible = false, Stretch = Stretch.Fill };
        halo.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(220)) { EasingFunction = Movimiento.Foco });
        return new Grid { Width = bw, Height = bh, Children = { halo, cara } };
    }

    /// <summary>marcasEstado: descargar or actualizar, whitelist, mantenimiento (with how long and until when), in fixed slots.</summary>
    private List<Marca> MarcasDe(Modpack p)
    {
        var (estado, avisos, fuera) = (Estado(p), Avisos(p), Fuera(p));
        var l = new List<Marca>();
        if (!fuera && estado is { Action: "update" or "restore" }) l.Add(new(Pieza.Subir, Color("Verde"), [estado.Action == "update" ? "Actualizar" : "Restaurar"]));
        else if (!fuera && estado is { Installed: false }) l.Add(new(Pieza.Bajar, Color("Blanco"), ["Descargar"]));
        if (p.Whitelist || avisos?.Acceso.EnLista != null) l.Add(new(Pieza.Personita, Color("Blanco"), [fuera ? "No estás en la whitelist" : "Whitelist"]));
        if (avisos?.Mantenimiento is { } m)
        {
            var hay = DateTimeOffset.TryParse(m.Until, out var fin) && fin > L.ServerNow;
            var faltan = hay ? Faltan(fin - L.ServerNow) : null;
            var es = System.Globalization.CultureInfo.GetCultureInfo("es-ES");
            var cuando = !hay ? null : fin.ToLocalTime().ToString("d MMM yyyy", es).Replace(".", "") + (m.UntilHasTime ? " · " + fin.ToLocalTime().ToString("HH:mm") : "");
            l.Add(new(Pieza.Llave, Color("Aviso"), ["Mantenimiento", faltan ?? "", cuando ?? ""]));
        }
        return l;
    }

    private static readonly Dictionary<BitmapSource, BitmapSource> Apagadas = [];

    private static BitmapSource Apagada(BitmapSource f)
    {
        if (Apagadas.TryGetValue(f, out var a)) return a;
        if (f is BitmapImage { IsDownloading: true }) return f;
        var src = new FormatConvertedBitmap(f, PixelFormats.Pbgra32, null, 0);
        int w = src.PixelWidth, h = src.PixelHeight;
        var px = new byte[w * h * 4];
        src.CopyPixels(px, w * 4, 0);
        for (var i = 0; i < px.Length; i += 4)
        {
            double b = px[i], g = px[i + 1], r = px[i + 2];
            double y = .2126 * r + .7152 * g + .0722 * b;   // CSS grayscale(.6) then brightness(.7)
            px[i] = (byte)Math.Round((b + (y - b) * .6) * .7);
            px[i + 1] = (byte)Math.Round((g + (y - g) * .6) * .7);
            px[i + 2] = (byte)Math.Round((r + (y - r) * .6) * .7);
        }
        a = BitmapSource.Create(w, h, f.DpiX, f.DpiY, PixelFormats.Pbgra32, null, px, w * 4);
        a.Freeze();
        return Apagadas[f] = a;
    }

    /// <summary>
    /// A side card: CSS perspective(1100px) rotateY(±32deg) scale(.75). The card is drawn once into a bitmap and projected by hand,
    /// column by column (nearest pixel, so the pixel art stays hard), into a small bitmap: a real trapezoid without Viewport3D, which
    /// cost about 120 MB of private memory, and without live effects. About 270×370×4 bytes per side card.
    /// </summary>
    private static FrameworkElement Lateral(FrameworkElement carta, double w, double h, double giro)
    {
        var hh = h + Q;
        carta.Measure(new Size(w, h)); carta.Arrange(new Rect(0, 0, w, h)); carta.UpdateLayout();
        var dpi = Application.Current.MainWindow is { } ventana ? VisualTreeHelper.GetDpi(ventana) : new DpiScale(1, 1);
        int pw = (int)Math.Round(w * dpi.DpiScaleX), ph = (int)Math.Round(hh * dpi.DpiScaleY);
        var dv = new DrawingVisual();
        using (var dc = dv.RenderOpen())
            dc.DrawRectangle(new VisualBrush(carta) { Stretch = Stretch.Fill, ViewboxUnits = BrushMappingMode.Absolute, Viewbox = new Rect(0, 0, w, hh) }, null, new Rect(0, 0, w, hh));
        var rtb = new RenderTargetBitmap(pw, ph, 96 * dpi.DpiScaleX, 96 * dpi.DpiScaleY, PixelFormats.Pbgra32);
        rtb.Render(dv);
        var origen = new int[pw * ph];
        rtb.CopyPixels(origen, pw * 4, 0);

        // the quad (75 %) turned about its vertical axis and seen from d: x' = u·cos, z = −u·sin, screen = x'·d/(d−z)
        double a = giro * Math.PI / 180, cos = Math.Cos(a), sin = Math.Sin(a), d = S(1100) * dpi.DpiScaleX;
        double x = pw * .75 / 2, y = ph * .75 / 2;
        double Pantalla(double u) => u * cos * d / (d + u * sin);
        double izq = Pantalla(-x), der = Pantalla(x), fMax = d / (d - x * Math.Abs(sin));
        int dw = (int)Math.Ceiling(der - izq), dh = (int)Math.Ceiling(2 * y * fMax);
        var destino = new int[dw * dh];
        for (var c = 0; c < dw; c++)
        {
            var sx = izq + c + .5;
            var u = sx * d / (d * cos - sx * sin);
            if (u < -x || u > x) continue;
            var f = d / (d + u * sin);
            var col = Math.Clamp((int)((u / x + 1) / 2 * pw), 0, pw - 1);
            for (var r = 0; r < dh; r++)
            {
                var v = (r + .5 - dh / 2.0) / f;
                if (v < -y || v >= y) continue;
                destino[r * dw + c] = origen[Math.Clamp((int)((v / y + 1) / 2 * ph), 0, ph - 1) * pw + col];
            }
        }
        var bmp = BitmapSource.Create(dw, dh, 96 * dpi.DpiScaleX, 96 * dpi.DpiScaleY, PixelFormats.Pbgra32, null, destino, dw * 4);
        bmp.Freeze();
        var imagen = new Image { Source = bmp, Width = dw / dpi.DpiScaleX, Height = dh / dpi.DpiScaleY, Stretch = Stretch.Fill, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, IsHitTestVisible = false };
        RenderOptions.SetBitmapScalingMode(imagen, BitmapScalingMode.NearestNeighbor);
        return new Grid { Width = w, Height = h, Background = Brushes.Transparent, Cursor = Cursors.Hand, Children = { imagen } };
    }

    private void Clic(FrameworkElement marco, Modpack p)
    {
        marco.MouseLeftButtonDown += (_, e) =>
        {
            if (e.ClickCount != 2) return;
            e.Handled = true;
            _doble = true;
            if (_clic.IsEnabled) { _clic.Stop(); Lanzar(p); }
        };
        marco.MouseLeftButtonUp += (_, e) =>
        {
            if (_arrastro) return;   // the end of a drag is not a click
            e.Handled = true;
            if (_doble) { _doble = false; return; }   // second click of a double click
            if (p.Id != _foco) { Enfocar(p.Id); return; }
            _zona = Zona.Fila;
            if (_abierto) CerrarDetalle(); else _clic.Start();    // wait: it may be a double click
        };
    }

    // ---- dragging the row (prototype: #escenario.arrastrando): one card per 60 art px, from 6 screen px on ----------------
    private Point? _desde;
    private bool _arrastro, _doble;

    private void PrepararArrastre()
    {
        _fila.Background = Brushes.Transparent;
        _fila.PreviewMouseLeftButtonDown += (_, e) => { if (_abierto || _menu.Count > 0) return; _desde = e.GetPosition(this); _arrastro = false; };
        _fila.PreviewMouseMove += (_, e) =>
        {
            if (_desde is not { } d || e.LeftButton != MouseButtonState.Pressed) { _desde = null; return; }
            var dx = e.GetPosition(this).X - d.X;
            if (!_arrastro && Math.Abs(dx) < 6) return;
            if (!_arrastro) { _arrastro = true; _fila.CaptureMouse(); _clic.Stop(); }
            if (Math.Abs(dx) < U(60)) return;
            MoverFoco(dx < 0 ? 1 : -1);
            _desde = new Point(d.X + Math.Sign(dx) * U(60), d.Y);
        };
        _fila.PreviewMouseLeftButtonUp += (_, _) => { _desde = null; if (_fila.IsMouseCaptured) _fila.ReleaseMouseCapture(); Dispatcher.BeginInvoke(() => _arrastro = false); };
    }

    // ---- #barra: Novedades · Versión · JUGAR · Favorito ··· Todos · Ajustes (geo().botones) -----------------------------

    private void PintarJuego()
    {
        var p = Enfocado;
        _barraCapa.Children.Clear();
        _barra.Clear();
        _estado.Children.Clear();

        var version = p == null ? "Sin elegir" : p.Profiles?.List is { Count: > 1 } l && l.FirstOrDefault(v => v.Id == Juega(p)) is { } pv ? $"{pv.Name} {pv.Version}" : p.Version;
        var largo = Math.Max(version.Length, _packs.Count == 0 ? 0 : _packs.Max(x => x.Profiles?.List is { Count: > 1 } ll ? ll.Max(v => v.Name.Length + 1 + v.Version.Length) : x.Version.Length));
        double jw = 320, vw = Math.Max(220, Math.Ceiling(largo * 9.6) + 104), t = ALTO;
        double jx = (1920 - jw) / 2, vx = jx - 16 - vw, favx = jx + jw + 16, par = vw - 16 - t * 2;

        Mosaico(vx - 48 - t, "Novedades", Pieza.Png("noticias", Pieza.K3), () => Navegador.Ir(Pantalla.Novedades));

        var hayAct = p != null && !Fuera(p) && Estado(p)?.Action == "update";
        var tira = new DockPanel { Margin = new Thickness(S(16), 0, S(16), 0), LastChildFill = true };
        var flecha = Pieza.Pix(Pieza.Arriba, Color("Blanco"), Q);
        DockPanel.SetDock(flecha, Dock.Right);
        flecha.VerticalAlignment = VerticalAlignment.Center;
        tira.Children.Add(flecha);
        if (hayAct) { var s = Pieza.Pix(Pieza.Subir, Color("Verde"), Q); s.Margin = new Thickness(0, 0, S(10), 0); s.VerticalAlignment = VerticalAlignment.Center; DockPanel.SetDock(s, Dock.Right); tira.Children.Add(s); }
        tira.Children.Add(new TextBlock { Text = version, FontFamily = Mono, FontSize = S(18), Foreground = Color("Blanco"), VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis });
        Poner_(new Pieza(S(vw), S(t), BotonCara, BotonMarco, tira, BotonLuz, BotonSombra), vx, vw, MenuVersion, "Versión");

        Poner_(Jugar(p, S(jw), S(t)), jx, jw, EstadoJugar(p).Hacer, null);
        Mosaico(favx, "Favorito", Pieza.Png(p != null && Datos.Favoritos.Contains(p.Id) ? "favorito" : "favorito_vacio", Pieza.K3), () => Favorito(Enfocado));
        Mosaico(favx + t + 48 + par, "Todos", Pieza.Png("biblioteca", Pieza.K3), MenuTodos);
        Mosaico(favx + t * 2 + 64 + par, "Ajustes", Pieza.Png("ajustes", Pieza.K3), () => Navegador.Ir(Pantalla.Ajustes));
        if (_zona == Zona.Barra) Marcar(_barra[Math.Clamp(_iBarra, 0, _barra.Count - 1)].Boton, true);

        if (L.Game.Busy)
        {
            var velocidad = L.Game.BytesPerSecond is > 0 and var v ? $" · {v / 1048576:0.0} MB/s" : "";
            var tx = new TextBlock { Text = L.Game.Text + velocidad, FontFamily = Fuente, FontSize = S(14), Foreground = Color("Txt2"), TextAlignment = TextAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis, Width = S(jw + 200) };
            Canvas.SetLeft(tx, S(jx - 100)); Canvas.SetTop(tx, S(YBAR + t + 8));
            _estado.Children.Add(tx);
        }

        void Mosaico(double x, string pie, FrameworkElement icono, Action accion) =>
            Poner_(new Pieza(S(t), S(t), BotonCara, BotonMarco, Centrado(icono), BotonLuz, BotonSombra), x, t, accion, pie);

        void Poner_(Pieza b, double x, double ancho, Action accion, string? pie)
        {
            b.Boton(accion);
            System.Windows.Automation.AutomationProperties.SetName(b, pie ?? "Jugar");
            Canvas.SetLeft(b, S(x)); Canvas.SetTop(b, S(YBAR));
            _barraCapa.Children.Add(b);
            _barra.Add(new Accion(b, accion));
            if (pie == null) return;
            var et = new TextBlock { Text = pie, FontFamily = Fuente, FontSize = S(14), Foreground = Color("Txt2"), TextAlignment = TextAlignment.Center, Width = S(ancho + 80) };
            Canvas.SetLeft(et, S(x - 40)); Canvas.SetTop(et, S(YBAR + ALTO + 8));
            _barraCapa.Children.Add(et);
        }
    }

    /// <summary>#jugar in its modes (estilo-pixel.css #jugar.modo-*): colours, font and icon.</summary>
    private Pieza Jugar(Modpack? p, double w, double h)
    {
        var (texto, modo) = EstadoJugar(p) is var e ? (e.Texto, e.Modo) : default;
        var (cara, luz, sombra, marco, tinta) = modo switch
        {
            "instalar" => ("#E6DEE9", "#FFFFFF", "#A99BB3", "#FFFFFF", "#141116"),
            "actualizar" => ("#2FA85E", "#B6EDCB", "#1D673A", "#70D797", "#141116"),
            "bloqueado" => ("#4A4252", "#5E5466", "#2E2834", "#6E6377", "#D4C5D8"),
            "mantenimiento" => ("#4A4252", "#5E5466", "#2E2834", "#F2B33D", "#F2B33D"),
            "progreso" => ("#3A3340", "#55495E", "#241F29", "#66F7F3F5", "#FCF0E5"),
            _ => ("#D63D9E", "#FFC4E6", "#8E2468", "#F07CC4", "#141116"),
        };
        var tintaB = Pieza.Hex(tinta);
        var fila = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        FrameworkElement? icono = modo switch
        {
            "jugar" => Pieza.Png("jugar", Pieza.K3),
            "instalar" => Pieza.Pix(Pieza.Bajar, tintaB, 2 * Q),
            "actualizar" => Pieza.Pix(Pieza.Subir, tintaB, 2 * Q),
            "mantenimiento" => Pieza.Pix(Pieza.Llave, tintaB, Q),
            _ => null,
        };
        if (icono != null) { icono.VerticalAlignment = VerticalAlignment.Center; icono.Margin = new Thickness(0, 0, S(10), 0); fila.Children.Add(icono); }
        var tb = modo == "jugar"
            ? new TextBlock { Text = texto.ToUpperInvariant(), Style = (Style)FindResource("Titulo"), FontSize = S(40), Foreground = tintaB }
            : new TextBlock { Text = texto, FontFamily = Fuente, FontWeight = FontWeights.SemiBold, FontSize = S(modo is "bloqueado" or "mantenimiento" ? 22 : modo == "progreso" ? 28 : 32), Foreground = tintaB, TextTrimming = TextTrimming.CharacterEllipsis };
        tb.VerticalAlignment = VerticalAlignment.Center;
        fila.Children.Add(tb);
        var contenido = new Grid();
        if (modo == "progreso")
            contenido.Children.Add(new Border { Background = Pieza.Hex(L.Game.Phase == "installing" ? "#6E6377" : "#1D673A"), HorizontalAlignment = HorizontalAlignment.Left, Width = Math.Round(w * Math.Clamp(L.Game.Percent, 0, 100) / 100) });
        contenido.Children.Add(fila);
        return new Pieza(w, h, Pieza.Hex(cara), Pieza.Hex(marco), contenido, Pieza.Hex(luz), Pieza.Hex(sombra));
    }

    private (string Texto, string Modo, Action Hacer) EstadoJugar(Modpack? p)
    {
        if (p == null) return ("Jugar", "bloqueado", () => { });
        if (L.Game.Running) return ("Detener", "bloqueado", () => _ = L.PrimaryActionAsync());
        if (L.Game.Busy)
        {
            var verbo = L.Game.Phase switch { "updating" => "Actualizando", "restoring" => "Restaurando", "stopping" => "Cerrando", _ => "Preparando" };
            return ($"{verbo} {L.Game.Percent} %", "progreso", () => { });
        }
        var avisos = Avisos(p);
        if (Fuera(p)) return ("No estás en la whitelist", "bloqueado", () => Avisar($"Pídele al admin de {p.Name} que te agregue a la whitelist."));
        if (avisos?.Acceso is { Allowed: false } a)
        {
            var motivo = a.Message ?? $"{p.Name} no se puede jugar ahora.";
            var falta = avisos.Mantenimiento is { } m ? Falta(m.Until, m.UntilHasTime) : null;
            return (a.State == "maintenance" ? "En mantenimiento" : "No disponible", a.State == "maintenance" ? "mantenimiento" : "bloqueado",
                () => Avisar(falta == null ? motivo : $"{motivo} {falta}."));
        }
        var estado = Estado(p);
        if (L.HostId == p.Id && estado?.Action == "restore") return ("Restaurar", "actualizar", () => _ = L.RepairAsync());
        if (estado is { Installed: false }) return ("Instalar", "instalar", () => Lanzar(p));
        if (estado?.Action == "update") return ("Actualizar", "actualizar", () => Lanzar(p));
        return ("Jugar", "jugar", () => Lanzar(p));
    }

    private static void Marcar(FrameworkElement b, bool foco)
    {
        if (b is Pieza pz) pz.Foco(foco);
        else if (b is Border bo) Pixel.Marcar(bo, foco);
    }

    /// <summary>Todos: every modpack, to jump to one (the prototype's library panel comes later).</summary>
    private void MenuTodos() { Sonido.Tocar("abrir"); Navegador.Ir(Pantalla.Todos); }

    private void PintarDetalle()
    {
        _detalle.Children.Clear();
        _fichas.Clear();
        if (!_abierto || Enfocado is not { } p) { _abierto = false; _detallePintado = false; return; }
        var juega = L.Distro?.Servers.FirstOrDefault(s => s.Id == Juega(p)) ?? p;
        var animar = !_detallePintado;
        _detallePintado = true;

        // app.js pintarDetalle at 1920×1080: x = m + bw + 24, the card's top, as wide as is left, min(ybar − 16 − top, bh + 112) high
        double x = 80 + BW + 24, y = 136, w = 1920 - 80 - x, h = Math.Min(YBAR - 16 - y, BH + 112);
        double iw = w - 80, ih = h - 64, colDer = 560, colIzq = iw - 32 - colDer, altoAcc = 64;
        var rejilla = new Grid { Margin = new Thickness(S(40), S(32), S(40), S(32)) };
        rejilla.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(S(colIzq)) });
        rejilla.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(S(32)) });
        rejilla.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(S(colDer)) });
        rejilla.RowDefinitions.Add(new RowDefinition { Height = new GridLength(S(ih - 24 - altoAcc)) });
        rejilla.RowDefinitions.Add(new RowDefinition { Height = new GridLength(S(24)) });
        rejilla.RowDefinitions.Add(new RowDefinition { Height = new GridLength(S(altoAcc)) });

        // .ficha: banner with the title, description, version rows, data
        var ficha = new StackPanel { ClipToBounds = true };
        var banner = new Grid { ClipToBounds = true };
        var tono = Pieza.Hex("#3B2A40");
        if (Foto(p.Visuals?.Banner?.Url ?? p.Icon, (int)S(colIzq)) is { } bf)
            banner.Children.Add(new Image { Source = bf, Stretch = Stretch.UniformToFill, VerticalAlignment = VerticalAlignment.Center });
        banner.Children.Add(new Border { Background = new LinearGradientBrush(System.Windows.Media.Color.FromArgb(0xE8, 0x21, 0x1A, 0x2C), System.Windows.Media.Color.FromArgb(0x26, 0x21, 0x1A, 0x2C), 0) { GradientStops = { new GradientStop(System.Windows.Media.Color.FromArgb(0xE8, 0x21, 0x1A, 0x2C), 0), new GradientStop(System.Windows.Media.Color.FromArgb(0x26, 0x21, 0x1A, 0x2C), .8) } } });
        var h2 = new TextBlock { Text = p.Name, Style = (Style)FindResource("Titulo"), FontSize = S(52), Foreground = Color("Blanco"), VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(S(16), S(6), S(16), S(6)), TextWrapping = TextWrapping.Wrap };
        banner.Children.Add(h2);
        h2.Measure(new Size(S(colIzq - 32), double.PositiveInfinity));
        var bannerAlto = Math.Max(S(64), Math.Ceiling(h2.DesiredSize.Height) + S(12));
        var bannerPieza = new Pieza(S(colIzq), bannerAlto, tono, Pieza.Hex("#887391"), banner, conSombra: false) { Margin = new Thickness(0, 0, 0, S(12)) };
        ficha.Children.Add(bannerPieza);
        ficha.Children.Add(new TextBlock { Text = juega.Description, FontFamily = Fuente, FontSize = S(18), LineHeight = S(26), Foreground = Color("Blanco"), TextWrapping = TextWrapping.Wrap, MaxWidth = S(560), HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 0, 0, S(16)) });
        var filas = new List<FrameworkElement>();
        var perfiles = p.Profiles?.List is { Count: > 1 } pl ? pl.Select(v => (v.Id, v.Name, v.Description, v.Version)).ToList() : [(juega.Id, juega.Name, (string?)null, juega.Version)];
        foreach (var (vid, nom, nota, ver) in perfiles)
        {
            var activa = vid == juega.Id;
            var dentro = new DockPanel { Margin = new Thickness(S(20), 0, S(20), 0), VerticalAlignment = VerticalAlignment.Center };
            var v = new TextBlock { Text = ver, FontFamily = Mono, FontSize = S(16), Foreground = Pieza.Hex("#FFF7ED"), VerticalAlignment = VerticalAlignment.Center };
            DockPanel.SetDock(v, Dock.Right);
            dentro.Children.Add(v);
            var nombres = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            nombres.Children.Add(new TextBlock { Text = nom, FontFamily = Fuente, FontWeight = FontWeights.SemiBold, FontSize = S(16), Foreground = Pieza.Hex("#FFF7ED") });
            if (!string.IsNullOrEmpty(nota)) nombres.Children.Add(new TextBlock { Text = nota, FontFamily = Fuente, FontSize = S(14), Foreground = Color("Blanco"), TextWrapping = TextWrapping.Wrap, LineHeight = S(17.5) });
            dentro.Children.Add(nombres);
            var fila = new Pieza(S(colIzq), S(64), BotonCara, activa ? Color("RosaLuz") : BotonMarco, dentro, activa ? Pieza.Hex("#D2ABC6") : BotonLuz, BotonSombra) { Margin = new Thickness(0, 0, 0, S(8)) };
            Action elegir = () => { if (!activa) _ = ElegirPerfilAsync(p, vid); };
            fila.Boton(elegir);
            _fichas.Add(new Accion(fila, elegir));
            ficha.Children.Add(fila);
            filas.Add(fila);
        }
        var datos = new UniformGrid { Columns = 3, Margin = new Thickness(0, S(24) - S(8), 0, 0) };
        void Dato(string dt, string? dd)
        {
            if (string.IsNullOrEmpty(dd)) return;
            var c = new StackPanel { Margin = new Thickness(0, 0, S(16), S(16)) };
            c.Children.Add(new TextBlock { Text = dt, FontFamily = Fuente, FontSize = S(14), Foreground = Color("Txt2") });
            c.Children.Add(new TextBlock { Text = dd, FontFamily = Mono, FontSize = S(16), LineHeight = S(22), Foreground = Color("Blanco") });
            datos.Children.Add(c);
        }
        var ram = p.Profiles?.List.FirstOrDefault(v => v.Id == juega.Id)?.Ram;
        Dato("Minecraft", juega.MinecraftVersion);
        Dato("Cargador", juega.Loader);
        Dato("Mods", juega.Mods > 0 ? juega.Mods.ToString() : null);
        Dato("Memoria recomendada", ram == null ? null : $"{ram.MaximumMb / 1024.0:0.#} GB");
        ficha.Children.Add(datos);
        Grid.SetColumn(ficha, 0);
        rejilla.Children.Add(ficha);

        // the modpack's news (carrusel mini, 560×340) or "Sin novedades por ahora."
        var novedad = Datos.Novedades.FirstOrDefault(n => n.Targets.Contains(juega.Id) || n.Targets.Contains(p.Id) || n.Targets.Contains("*"));
        FrameworkElement derecha = novedad == null
            ? new TextBlock { Text = "Sin novedades por ahora.", FontFamily = Fuente, FontSize = S(18), Foreground = Color("Txt2") }
            : NovedadMini(novedad, S(colDer), S(340));
        derecha.VerticalAlignment = VerticalAlignment.Top;
        Grid.SetColumn(derecha, 2);
        rejilla.Children.Add(derecha);

        // .acciones: four equal buttons, 64 high, 12 apart, icon 32 + text
        var acciones = new UniformGrid { Columns = 4 };
        void Accion_(string icono, string texto, Action hacer)
        {
            var dentro = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
            var ic = Pieza.Png(icono, Pieza.K2); ic.VerticalAlignment = VerticalAlignment.Center; ic.Margin = new Thickness(0, 0, S(10), 0);
            dentro.Children.Add(ic);
            dentro.Children.Add(new TextBlock { Text = texto, FontFamily = Fuente, FontWeight = FontWeights.Medium, FontSize = S(16), Foreground = Pieza.Hex("#FFF7ED"), VerticalAlignment = VerticalAlignment.Center });
            var b = new Pieza(Math.Floor((S(iw) - 3 * S(12)) / 4), S(64), BotonCara, BotonMarco, dentro, BotonLuz, BotonSombra) { HorizontalAlignment = HorizontalAlignment.Left };
            b.Boton(hacer);
            _fichas.Add(new Accion(b, hacer));
            acciones.Children.Add(b);
        }
        Accion_("controles", "Ajustes", () => Navegador.Ir(Pantalla.Ajustes));
        Accion_("carpeta", "Carpeta de la instancia", () => Carpeta(p));
        Accion_("reparar", "Verificar y reparar", () => _ = RepararAsync(p));
        Accion_("mods", "Mods opcionales", () => Navegador.Ir(Pantalla.Ajustes));
        Grid.SetRow(acciones, 2); Grid.SetColumnSpan(acciones, 3);
        rejilla.Children.Add(acciones);

        var vidrio = new LinearGradientBrush(System.Windows.Media.Color.FromArgb(0xF5, 0x36, 0x2C, 0x40), System.Windows.Media.Color.FromArgb(0xF5, 0x29, 0x21, 0x32), 90);
        var hoja = new Pieza(S(w), S(h), vidrio, Pieza.Hex("#9F87AA"), rejilla, Pieza.Hex("#24A28AAA"), Brushes.Transparent);
        Canvas.SetLeft(hoja, S(x)); Canvas.SetTop(hoja, S(y));
        _detalle.Children.Add(hoja);
        _iFicha = Math.Clamp(_iFicha, 0, _fichas.Count - 1);
        if (_zona == Zona.Detalle) Marcar(_fichas[_iFicha].Boton, true);
        if (!animar) return;
        // clip-path inset(0 0 0 100%) → inset(0 0 -8px 0), 280 ms after 60, --e-cajon; the rows rise one after another
        var recorte = new RectangleGeometry(new Rect(S(w), 0, 0, S(h) + S(8)));
        hoja.Clip = recorte;
        recorte.BeginAnimation(RectangleGeometry.RectProperty, new RectAnimation(new Rect(S(w), 0, 0, S(h) + S(8)), new Rect(0, 0, S(w), S(h) + S(8)), TimeSpan.FromMilliseconds(280)) { BeginTime = TimeSpan.FromMilliseconds(60), EasingFunction = Movimiento.Cajon });
        for (var i = 0; i < filas.Count; i++) Movimiento.Entrar(filas[i], 200, 90 + i * 30);
    }

    private bool _detallePintado;

    /// <summary>A news card, small (.tarjeta.mini / .nov.mini): date in pink mono, title, the text cut to what fits.</summary>
    private FrameworkElement NovedadMini(Novedad n, double w, double h)
    {
        var st = new StackPanel { Margin = new Thickness(S(32), S(24), S(24), S(24)) };
        var meta = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 0, 0, S(8)) };
        var fecha = DateTime.TryParse(n.Date, out var f) ? f.ToString("d MMM yyyy", System.Globalization.CultureInfo.GetCultureInfo("es-ES")).Replace(".", "") + (n.Time != null ? " · " + n.Time : "") : n.Date ?? "";
        meta.Children.Add(new TextBlock { Text = fecha, FontFamily = Mono, FontSize = S(14), Foreground = Color("RosaLuz"), VerticalAlignment = VerticalAlignment.Center });
        if (n.Severity is "critical" or "important")
            meta.Children.Add(new Border { Margin = new Thickness(S(10), 0, 0, 0), Padding = new Thickness(S(8), S(2), S(8), S(2)), BorderBrush = Pieza.Hex("#40F7F3F5"), BorderThickness = new Thickness(S(2)),
                Child = new TextBlock { Text = n.Severity == "critical" ? "Crítica" : "Importante", FontFamily = Mono, FontSize = S(14), Foreground = Color("RosaLuz") } });
        st.Children.Add(meta);
        st.Children.Add(new TextBlock { Text = n.Title, FontFamily = Fuente, FontWeight = FontWeights.SemiBold, FontSize = S(18), LineHeight = S(22), Foreground = Color("Blanco"), TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, S(8)) });
        st.Children.Add(new TextBlock { Text = (n.Body ?? "").Replace("*", "").Replace("_", ""), FontFamily = Fuente, FontSize = S(14), LineHeight = S(20), Foreground = Color("Blanco"), TextWrapping = TextWrapping.Wrap, MaxHeight = S(20) * 3, TextTrimming = TextTrimming.WordEllipsis });
        var fondo = new LinearGradientBrush(System.Windows.Media.Color.FromArgb(0xFF, 0x3E, 0x36, 0x47), System.Windows.Media.Color.FromArgb(0xFF, 0x2F, 0x29, 0x38), 90);
        var c = new Pieza(w, h, fondo, Color("MarcoNormal"), st, conSombra: false) { Cursor = Cursors.Hand };
        c.Boton(() => Navegador.Ir(Pantalla.Novedades));
        _fichas.Add(new Accion(c, () => Navegador.Ir(Pantalla.Novedades)));
        return c;
    }

    private async Task ElegirPerfilAsync(Modpack p, string id)
    {
        if (_demo != null) { Avisar("Demo: aquí cambiaría la versión."); return; }
        if (await ElegirAsync(p)) await L.ChooseProfileAsync(id);
    }

    // ---- actions ---------------------------------------------------------------------------------------------------

    private void Enfocar(string id)
    {
        if (_foco == id || _abierto) return;
        _foco = id;
        _zona = Zona.Fila;
        _clic.Stop();
        Pintar();
        _ = SeleccionarAsync(id);
    }

    private async Task SeleccionarAsync(string id)
    {
        if (!L.Connected || _demo != null) return;   // the demo never touches the engine's selection
        try { await L.SelectAsync(id); } catch (Exception ex) { App.Log("select", ex); }
    }

    private void MoverFoco(int paso)
    {
        var i = _packs.FindIndex(p => p.Id == _foco) + paso;
        if (i >= 0 && i < _packs.Count) { Sonido.Tocar("foco"); Enfocar(_packs[i].Id); }
        else Sonido.Tocar("bloqueado");
    }

    /// <summary>Makes this card's modpack the selected one; false when it could not.</summary>
    private async Task<bool> ElegirAsync(Modpack p)
    {
        if (_demo != null) { Avisar("Demo: aquí empezaría " + p.Name + "."); return false; }
        if (!L.Connected) { Avisar("El motor del launcher no está conectado."); return false; }
        await SeleccionarAsync(p.Id);
        if (L.HostId == p.Id) return true;
        Avisar("Termina o detén lo que está en marcha antes de cambiar de modpack.");
        return false;
    }

    private async void Lanzar(Modpack p)
    {
        try { if (!L.Game.Busy && !L.Game.Running && await ElegirAsync(p)) { Sonido.Tocar("lanzar"); await L.PrimaryActionAsync(); } }
        catch (Exception ex) { App.Log("play", ex); Avisar(ex.Message); }
    }

    private async Task RepararAsync(Modpack p)
    {
        try { if (await ElegirAsync(p)) await L.RepairAsync(); }
        catch (Exception ex) { App.Log("repair", ex); Avisar(ex.Message); }
    }

    private void Carpeta(Modpack p)
    {
        if (L.Config is not { } c) { Avisar("El motor del launcher no está conectado."); return; }
        var dir = Path.Combine(c.InstanceDirectory, Juega(p));
        try
        {
            if (!Directory.Exists(dir)) Avisar("Todavía no está instalado.");
            else Process.Start(new ProcessStartInfo(dir) { UseShellExecute = true });
        }
        catch (Exception ex) { App.Log("folder", ex); }
    }

    private void Favorito(Modpack? p)
    {
        if (p == null) return;
        Datos.AlternarFavorito(p.Id);
        Pintar();
        Avisar(Datos.Favoritos.Contains(p.Id) ? $"{p.Name} queda en favoritos." : $"{p.Name} ya no es favorito.");
    }

    private void AbrirDetalle()
    {
        if (_abierto || Enfocado == null) return;
        _abierto = true;
        Sonido.Tocar("abrir");
        _zona = Zona.Detalle;
        _iFicha = 0;
        Pintar();
    }

    private void CerrarDetalle()
    {
        var hoja = _detalle.Children.OfType<Pieza>().FirstOrDefault();
        _abierto = false;
        Sonido.Tocar("cerrar");
        _zona = Zona.Fila;
        Pintar();
        if (hoja == null) return;
        // inset(0 0 -8px 0) → inset(0 0 -8px 100%) and fading, 180 ms, --e-sale
        _detalle.Children.Add(hoja);
        hoja.IsHitTestVisible = false;
        double w = hoja.Width, h = hoja.Height + S(8);
        var recorte = new RectangleGeometry(new Rect(0, 0, w, h));
        hoja.Clip = recorte;
        var d = TimeSpan.FromMilliseconds(180);
        recorte.BeginAnimation(RectangleGeometry.RectProperty, new RectAnimation(new Rect(0, 0, w, h), new Rect(w, 0, 0, h), d) { EasingFunction = Movimiento.Sale });
        var a = new DoubleAnimation(1, 0, d) { EasingFunction = Movimiento.Sale };
        a.Completed += (_, _) => _detalle.Children.Remove(hoja);
        hoja.BeginAnimation(OpacityProperty, a);
    }

    // ---- menus -------------------------------------------------------------------------------------------------------

    private void Avisar(string texto)
    {
        // #avisillo: centred at ybar − 56, 10/24 padding on sup2 with a hard shadow 1p below; rises 8 px in .16 s, stays 2.2 s
        Sonido.Tocar("aviso");
        _aviso.Text = texto;
        _aviso.FontFamily = (FontFamily)FindResource("FuenteTexto");
        _aviso.Foreground = Color("Blanco");
        _aviso.FontSize = S(16);
        _aviso.MaxWidth = S(1600);
        _avisoFila.Width = S(1920); Canvas.SetTop(_avisoFila, S(YBAR - 56));
        _avisoCaja.Background = Color("Sup2");
        _avisoCaja.Padding = new Thickness(S(24), S(10), S(24), S(10));
        _avisoCaja.BorderThickness = new Thickness(0);
        if (_avisoFila.Children.Count == 1)
            _avisoFila.Children.Insert(0, new Border { Background = Pieza.Sombra, HorizontalAlignment = HorizontalAlignment.Center, RenderTransform = new TranslateTransform(0, Q) });
        var sombra = (Border)_avisoFila.Children[0];
        _avisoCaja.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        sombra.Width = _avisoCaja.DesiredSize.Width; sombra.Height = _avisoCaja.DesiredSize.Height; sombra.VerticalAlignment = VerticalAlignment.Top;
        var a = new DoubleAnimationUsingKeyFrames();
        a.KeyFrames.Add(new SplineDoubleKeyFrame(1, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(160)), new KeySpline(.16, 1, .3, 1)));
        a.KeyFrames.Add(new LinearDoubleKeyFrame(1, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(2200))));
        a.KeyFrames.Add(new SplineDoubleKeyFrame(0, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(2360)), new KeySpline(.23, 1, .32, 1)));
        _avisoFila.BeginAnimation(OpacityProperty, a);
        _avisoCaja.Opacity = 1; _avisoCaja.BeginAnimation(OpacityProperty, null);
        var t = _avisoFila.RenderTransform as TranslateTransform ?? new TranslateTransform();
        _avisoFila.RenderTransform = t;
        t.BeginAnimation(TranslateTransform.YProperty, Movimiento.Anim(S(8), 0, 160, Movimiento.Llega));
    }

    // ---- INavegable -----------------------------------------------------------------------------------------------

    public void Mover(Direccion d)
    {
        var paso = d is Direccion.Izquierda or Direccion.Arriba ? -1 : 1;
        switch (_zona)
        {
            case Zona.Fila when d is Direccion.Izquierda or Direccion.Derecha: MoverFoco(paso); return;
            case Zona.Fila when d == Direccion.Abajo: _zona = Zona.Barra; _iBarra = 2; break;
            case Zona.Barra when d == Direccion.Arriba: _zona = _abierto ? Zona.Detalle : Zona.Fila; break;
            case Zona.Barra when d != Direccion.Abajo: _iBarra = Math.Clamp(_iBarra + paso, 0, _barra.Count - 1); break;
            case Zona.Detalle:
                if (d == Direccion.Abajo && _iFicha == _fichas.Count - 1) { _zona = Zona.Barra; _iBarra = 2; }
                else _iFicha = Math.Clamp(_iFicha + paso, 0, _fichas.Count - 1);
                break;
            default: return;
        }
        Sonido.Tocar("foco");
        Pintar();
    }

    /// <summary>The pad's other buttons, as in the prototype (mando.js accion): X plays, Y favourite, Menú the card's menu,
    /// LB/RB the next section (Novedades ← Inicio → Ajustes), LT/RT first / last card.</summary>
    public bool Dialogo => _menu.Count > 0;

    public bool Boton(Boton b)
    {
        var p = Enfocado;
        switch (b)
        {
            case Navegacion.Boton.X when p != null: Lanzar(p); return true;
            case Navegacion.Boton.Y when p != null: Favorito(p); return true;
            case Navegacion.Boton.Menu when p != null && _menu.Count == 0: MenuJuego(p); return true;
            case Navegacion.Boton.LB: Sonido.Tocar("pagina"); Navegador.Ir(Pantalla.Novedades); return true;
            case Navegacion.Boton.RB: Sonido.Tocar("pagina"); Navegador.Ir(Pantalla.Ajustes); return true;
            case Navegacion.Boton.LT or Navegacion.Boton.RT when _packs.Count > 0 && !_abierto:
                Sonido.Tocar("foco"); Enfocar((b == Navegacion.Boton.LT ? _packs[0] : _packs[^1]).Id); return true;
        }
        return false;
    }

    public void Aceptar()
    {
        if (_menu.Count > 0) { _menu[_iMenu].Hacer(); return; }
        switch (_zona)
        {
            case Zona.Fila: AbrirDetalle(); break;
            case Zona.Barra: _barra[_iBarra].Hacer(); break;
            case Zona.Detalle: _fichas[_iFicha].Hacer(); break;
        }
    }

    public bool Atras()
    {
        if (_menu.Count > 0) { CerrarMenu(); Sonido.Tocar("cerrar"); return true; }
        if (_abierto) { CerrarDetalle(); return true; }
        if (_zona == Zona.Barra) { _zona = Zona.Fila; Pintar(); return true; }
        return false;
    }
}
