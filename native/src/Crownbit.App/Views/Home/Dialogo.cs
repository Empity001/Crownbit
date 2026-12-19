using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;

namespace Crownbit.App.Views.Home;

/// <summary>
/// The prototype's dialog (app.js abrirDialogo / dialogoNuevo, app.css [role=dialog]): a .72 veil, a glass box up to 640 px wide with
/// 32/40 padding and 20 px between rows, its title and its pixel buttons. Shown over everything through Navegador.MostrarCapa, so any
/// screen can use it; arrows move between its controls, A/Enter acts, B/Esc cancels.
/// </summary>
internal sealed class Dialogo : UserControl, INavegable
{
    private static double S(double n) => Pieza.S(n);
    private static FontFamily Fuente => (FontFamily)Application.Current.FindResource("FuenteTexto");
    private readonly StackPanel _filas = new();
    private readonly Grid _caja = new();
    private readonly Border _tapa = new() { Background = Pieza.Hex("#B80A080B") };
    private readonly List<(Pieza Pieza, Action Hacer)> _controles = [];
    private int _i;
    private bool _cerrado;
    public Action? AlCancelar { get; set; }
    /// <summary>Set: a dropdown over its button (left edge, bottom edge, width, at 1920×1080) instead of a centred dialog.</summary>
    public (double X, double Abajo, double Ancho)? Ancla { get; set; }

    public Dialogo(string titulo, bool geist = true)
    {
        Focusable = false;
        _tapa.MouseLeftButtonUp += (_, _) => Cancelar();
        var h2 = geist
            ? new TextBlock { Text = titulo, FontFamily = Fuente, FontWeight = FontWeights.SemiBold, FontSize = S(32), LineHeight = S(38), Foreground = Pixel.Color("Blanco"), TextWrapping = TextWrapping.Wrap }
            : new TextBlock { Text = titulo, Style = (Style)Application.Current.FindResource("Titulo"), FontSize = S(52), Foreground = Pixel.Color("Blanco"), TextWrapping = TextWrapping.Wrap };
        _filas.Children.Add(h2);
        Content = new Grid { Children = { _tapa, _caja } };
    }

    public TextBlock Parrafo(string texto, bool tenue = false)
    {
        var t = new TextBlock { Text = texto, FontFamily = Fuente, FontSize = S(18), LineHeight = S(26), Foreground = Pixel.Color(tenue ? "Txt2" : "Blanco"), TextWrapping = TextWrapping.Wrap };
        Agregar(t);
        return t;
    }

    public void Agregar(UIElement e)
    {
        if (e is FrameworkElement f) f.Margin = new Thickness(0, S(20), 0, 0);
        _filas.Children.Add(e);
    }

    /// <summary>A .bt: 44 px high, 0 20 padding, 500 16 px. tipo: "" normal, "primario" pink, "peligro" red.</summary>
    public Pieza Boton(string texto, Action accion, string tipo = "")
    {
        var (cara, luz, sombra, marco, tinta) = tipo switch
        {
            "primario" => ("#D63D9E", "#FFC4E6", "#8E2468", "#F07CC4", "#141116"),
            "peligro" => ("#5A2A33", "#8A4450", "#3A1A21", "#E5484D", "#FCF0E5"),
            _ => ("#756484", "#D6CAE3", "#51415F", "#8F7CA6", "#FFF7ED"),
        };
        var t = new TextBlock { Text = texto, FontFamily = Fuente, FontWeight = FontWeights.Medium, FontSize = S(16), Foreground = Pieza.Hex(tinta), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        t.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        var b = new Pieza(Math.Ceiling(t.DesiredSize.Width) + 2 * S(20), S(44), Pieza.Hex(cara), Pieza.Hex(marco), t, Pieza.Hex(luz), Pieza.Hex(sombra));
        b.Boton(accion);
        b.Margin = new Thickness(0, 0, S(12), 0);
        _controles.Add((b, accion));
        return b;
    }

    public void Botones(params Pieza[] botones)
    {
        var fila = new WrapPanel();
        foreach (var b in botones) fila.Children.Add(b);
        Agregar(fila);
    }

    /// <summary>.casilla: an 8p box (red with a tick when on), its label and a small line under it.</summary>
    public void Casilla(string etiqueta, string? desc, Action<bool> alCambiar)
    {
        int q = Pieza.Q;
        var valor = false;
        var tick = Pieza.Pix([".....X", "....X.", "X..X..", ".XX..."], Pixel.Color("Blanco"), q);
        tick.HorizontalAlignment = HorizontalAlignment.Center; tick.VerticalAlignment = VerticalAlignment.Center; tick.Visibility = Visibility.Hidden;
        var caja = new Pieza(8 * q, 8 * q, Pixel.Color("Negro"), Pieza.Hex("#66F7F3F5"), tick, conSombra: false) { VerticalAlignment = VerticalAlignment.Center };
        var textos = new StackPanel { Margin = new Thickness(S(12), 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        textos.Children.Add(new TextBlock { Text = etiqueta, FontFamily = Fuente, FontSize = S(18), Foreground = Pixel.Color("Blanco") });
        if (desc != null) textos.Children.Add(new TextBlock { Text = desc, FontFamily = Fuente, FontSize = S(14), Foreground = Pixel.Color("Txt2"), TextWrapping = TextWrapping.Wrap });
        var fila = new DockPanel { Background = Brushes.Transparent, Cursor = Cursors.Hand, Margin = new Thickness(0, S(4), 0, S(4)) };
        fila.Children.Add(caja);
        fila.Children.Add(textos);
        void Cambiar()
        {
            valor = !valor;
            tick.Visibility = valor ? Visibility.Visible : Visibility.Hidden;
            caja.Colores(valor ? Pixel.Color("Error") : Pixel.Color("Negro"), null, null, valor ? Pixel.Color("Error") : Pieza.Hex("#66F7F3F5"));
            Sonido.Tocar(valor ? "ok" : "cerrar");
            alCambiar(valor);
        }
        fila.MouseLeftButtonUp += (_, _) => Cambiar();
        _controles.Add((caja, Cambiar));
        Agregar(fila);
    }

    /// <summary>Shows it; foco: which control starts focused (Cancelar for destructive actions).</summary>
    public void Mostrar(int foco = 0)
    {
        _caja.Children.Clear();
        _filas.Margin = Ancla == null ? new Thickness(S(40), S(32), S(40), S(32)) : new Thickness(S(16));
        var ancho = Ancla is { } an ? S(an.Ancho) : Math.Min(S(640), Escala.AnchoBase * Escala.P - S(80));
        _filas.Width = ancho;
        _filas.Measure(new Size(ancho, double.PositiveInfinity));
        var vidrio = new LinearGradientBrush(Color.FromArgb(0xF5, 0x36, 0x2C, 0x40), Color.FromArgb(0xF5, 0x29, 0x21, 0x32), 90);
        var hoja = new Pieza(ancho, Math.Ceiling(_filas.DesiredSize.Height), vidrio, Pieza.Hex("#9F87AA"), _filas, Pieza.Hex("#24A28AAA"), Brushes.Transparent)
        { HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, RenderTransformOrigin = new Point(.5, .5) };
        hoja.MouseLeftButtonUp += (_, e) => e.Handled = true;
        if (Ancla is { } a)
        {
            _tapa.Background = Brushes.Transparent;
            hoja.HorizontalAlignment = HorizontalAlignment.Left; hoja.VerticalAlignment = VerticalAlignment.Bottom;
            hoja.Margin = new Thickness(S(a.X), 0, 0, S(1080 - a.Abajo));
            _caja.Children.Add(new Grid { Width = S(1920), Height = S(1080), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, Children = { hoja } });
        }
        else _caja.Children.Add(hoja);
        _i = Math.Clamp(foco, 0, Math.Max(0, _controles.Count - 1));
        Marcar();
        Navegador.MostrarCapa(this);
        _tapa.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(180)));
        var s = new ScaleTransform(.96, .96);
        hoja.RenderTransform = s;
        var d = TimeSpan.FromMilliseconds(220);
        hoja.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, d) { EasingFunction = Movimiento.Llega });
        s.BeginAnimation(ScaleTransform.ScaleXProperty, new DoubleAnimation(.96, 1, d) { EasingFunction = Movimiento.Llega });
        s.BeginAnimation(ScaleTransform.ScaleYProperty, new DoubleAnimation(.96, 1, d) { EasingFunction = Movimiento.Llega });
    }

    public void Cerrar()
    {
        if (_cerrado) return;
        _cerrado = true;
        IsHitTestVisible = false;
        var a = new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(140)) { EasingFunction = Movimiento.Sale };
        a.Completed += (_, _) => { if (ReferenceEquals(Navegador.Capa, this)) Navegador.MostrarCapa(null); };
        BeginAnimation(OpacityProperty, a);
    }

    private void Cancelar() { if (_cerrado) return; Sonido.Tocar("cerrar"); AlCancelar?.Invoke(); Cerrar(); }

    private void Marcar() { for (var k = 0; k < _controles.Count; k++) _controles[k].Pieza.Foco(k == _i); }

    public void Mover(Direccion d)
    {
        if (_controles.Count == 0) return;
        var n = Math.Clamp(_i + (d is Direccion.Arriba or Direccion.Izquierda ? -1 : 1), 0, _controles.Count - 1);
        if (n == _i) { Sonido.Tocar("bloqueado"); return; }
        _i = n; Sonido.Tocar("foco"); Marcar();
    }

    public void Aceptar() { if (_controles.Count > 0 && !_cerrado) { Sonido.Tocar("ok"); _controles[_i].Hacer(); } }
    public bool Atras() { Cancelar(); return true; }
    bool INavegable.Dialogo => true;
    IReadOnlyList<(string, string)>? INavegable.Ayudas => [("A", "Elegir"), ("B", "Cancelar")];

    // ---- the dialogs themselves -----------------------------------------------------------------------------------------

    private static string Tamano(long b) => b >= 1L << 30 ? $"{b / (double)(1L << 30):0.#} GB" : $"{Math.Max(1, b >> 20)} MB";

    /// <summary>app.js pedirDesinstalar: the files and their size, "Eliminar configuración del jugador", Desinstalar / Cancelar (focused).</summary>
    public static async void Desinstalar(string id, string nombre, Action<string> avisar)
    {
        Sonido.Tocar("aviso");
        long bytes = 0;
        try { var p = await Launcher.Instance.UninstallPreviewAsync(id); bytes = p.GameBytes + p.SavesBytes + p.ScreenshotsBytes; }
        catch (Exception ex) { App.Log("uninstall.preview", ex); }
        const string Sin = "Se conservará tu configuración del jugador (opciones del juego y de shaders).", Con = "También se borrará tu configuración del jugador: se elimina absolutamente todo.";
        var borrar = false;
        var d = new Dialogo($"¿Desinstalar {nombre}?");
        d.Parrafo($"Se borrarán los archivos de {nombre}{(bytes > 0 ? $" ({Tamano(bytes)})" : "")}: el modpack, mundos, mods y capturas.");
        TextBlock? nota = null;
        d.Casilla("Eliminar configuración del jugador", "Opciones del juego y configuración de shaders. Si no la eliminas ahora, después solo podrás borrarla a mano o reinstalando.",
            v => { borrar = v; if (nota != null) nota.Text = v ? Con : Sin; });
        nota = d.Parrafo(Sin, tenue: true);
        var ok = d.Boton("Desinstalar", async () =>
        {
            d.Cerrar(); Sonido.Tocar("cerrar");
            try { await Launcher.Instance.UninstallAsync(id, borrar); avisar($"Desinstalado: {nombre}"); }
            catch (Exception ex) { App.Log("uninstall", ex); avisar(ex.Message); }
        }, "peligro");
        var cancelar = d.Boton("Cancelar", d.Cancelar);
        d.Botones(ok, cancelar);
        d.Mostrar(2);   // destructive: the focus starts on Cancelar
    }

    /// <summary>app.js pedirJava: "Falta Java N", why, Instalar Java (primary) / Ir a Ajustes.</summary>
    public static void FaltaJava(string nombre, int version)
    {
        Sonido.Tocar("error");
        var d = new Dialogo($"Falta Java {version}", geist: false) { AlCancelar = () => _ = Launcher.Instance.DismissJavaAsync() };
        d.Parrafo($"{nombre} necesita Java {version} y no está en este equipo.");
        var instalar = d.Boton("Instalar Java", () => { d.Cerrar(); _ = Launcher.Instance.InstallJavaAsync(); }, "primario");
        var ir = d.Boton("Ir a Ajustes", () => { d.Cerrar(); _ = Launcher.Instance.DismissJavaAsync(); Navegador.Ir(Pantalla.Ajustes); });
        d.Botones(instalar, ir);
        d.Mostrar();
    }
}
