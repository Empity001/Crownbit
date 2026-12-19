using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using Crownbit.App.Views.Home;
using static Crownbit.App.Views.Home.Pixel;

namespace Crownbit.App.Views.Novedades;

/// <summary>
/// T6. The novedades of the modpack in front (and the general ones), newest first, level by colour. More than three lines: "Ver más"
/// opens it in a window. Up/down moves (or scrolls the window), A opens, B closes the window and then goes back.
/// </summary>
public sealed class NovedadesView : UserControl, INavegable
{
    private const int Ancho = 220, Linea = 6;
    private readonly ScrollViewer _lista = new() { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false };
    private readonly Grid _raiz = new() { Background = Brushes.Transparent };
    private readonly List<(Border Tarjeta, Novedad Nov, bool Larga)> _tarjetas = [];
    private Grid? _ventana;
    private ScrollViewer? _texto;
    private int _i;

    public NovedadesView()
    {
        Focusable = false;
        Content = _raiz;
        Datos.Cambio += Pintar;
        Escala.Cambio += _ => Pintar();
        Launcher.Instance.Changed += Pintar;
    }

    public void AlEntrar() { _i = 0; Pintar(); _ = Datos.LeerAsync(); }

    private void Pintar()
    {
        var id = Launcher.Instance.SelectedId;
        var pack = Launcher.Instance.Host;
        var lista = Datos.Novedades
            .Where(n => id == null || n.Targets.Contains(id) || n.Targets.Contains("*"))
            .OrderByDescending(n => (n.Date ?? n.PublishedAt ?? "") + (n.Time ?? ""), StringComparer.Ordinal).ToList();
#if DEBUG
        if (lista.Count == 0 && Environment.GetEnvironmentVariable("CROWNBIT_DEMO") == "1")
            lista = [new Novedad("demo", null, ["*"], "Se abre el continente del norte", "Tres biomas helados, puertos abandonados y una ruta comercial que conecta las aldeas. El mapa antiguo se conserva.", "2026-12-08", null, "1.0.0", null)];
#endif

        _raiz.Children.Clear();
        _tarjetas.Clear();
        _ventana = null;
        var panel = new DockPanel { Width = U(Ancho), HorizontalAlignment = HorizontalAlignment.Center };

        var cabeza = Titulo(pack?.Name ?? "", 9);   // the window already says "Novedades" and closes with its X
        cabeza.HorizontalAlignment = HorizontalAlignment.Center;
        cabeza.Margin = new Thickness(0, 0, 0, U(4));
        DockPanel.SetDock(cabeza, Dock.Top);
        panel.Children.Add(cabeza);

        var pila = new StackPanel();
        foreach (var n in lista) pila.Children.Add(Tarjeta(n));
        if (lista.Count == 0) pila.Children.Add(Texto("No hay novedades por ahora.", 4.5));
        _lista.Content = pila;
        if (_lista.Parent is Panel antes) antes.Children.Remove(_lista);
        panel.Children.Add(_lista);
        _raiz.Children.Add(panel);
        _i = Math.Clamp(_i, 0, Math.Max(0, _tarjetas.Count - 1));
        Marca();
    }

    private static (string Nombre, string Color) Nivel(string? severidad) => severidad switch
    {
        "critical" => ("Crítica", "Error"),
        "important" => ("Importante", "Rosa"),
        _ => ("", "MarcoNormal"),
    };

    private static string Meta(Novedad n)
    {
        var fecha = DateTime.TryParse(n.Date ?? n.PublishedAt, out var d) ? d.ToString("d MMM yyyy", System.Globalization.CultureInfo.GetCultureInfo("es-ES")).Replace(".", "") : "";
        return string.Join("   ", new[] { string.IsNullOrEmpty(n.Version) ? null : "v" + n.Version.TrimStart((char)118), fecha, n.Time, Nivel(n.Severity).Nombre }.Where(s => !string.IsNullOrEmpty(s)));
    }

    private static StackPanel Cuerpo(string body)
    {
        var pila = new StackPanel();
        foreach (var bloque in Markdown.Leer(body))
        {
            var parrafo = bloque.Tipo == Markdown.Tipo.Parrafo;
            var numero = 0;
            TextBlock? t = null;
            foreach (var linea in bloque.Lineas)
            {
                if (t != null && parrafo) t.Inlines.Add(new LineBreak());
                else
                {
                    var arriba = new Thickness(0, t == null && bloque.Separado ? U(3) : 0, 0, 0);
                    t = Renglon("");
                    t.Margin = arriba;
                    if (parrafo) pila.Children.Add(t);
                    else
                    {
                        var punto = Renglon(bloque.Tipo == Markdown.Tipo.Vinetas ? "▪" : $"{++numero}.");
                        punto.Width = U(7);
                        punto.Margin = arriba;
                        DockPanel.SetDock(punto, Dock.Left);
                        pila.Children.Add(new DockPanel { Children = { punto, t } });
                    }
                }
                foreach (var tramo in linea)
                    t.Inlines.Add(new Run(tramo.Texto) { FontWeight = tramo.Negrita ? FontWeights.Bold : FontWeights.Normal, FontStyle = tramo.Cursiva ? FontStyles.Italic : FontStyles.Normal });
            }
        }
        return pila;

        static TextBlock Renglon(string texto)
        {
            var r = Texto(texto, 4, Color("Blanco"));
            r.LineHeight = U(Linea);
            r.LineStackingStrategy = LineStackingStrategy.BlockLineHeight;
            return r;
        }
    }

    private Border Tarjeta(Novedad n)
    {
        var color = Color(Nivel(n.Severity).Color);
        var cuerpo = Cuerpo(n.Body ?? "");
        cuerpo.Measure(new Size(U(Ancho - 18), double.PositiveInfinity));
        var larga = cuerpo.DesiredSize.Height > U(Linea * 3) + 1;

        var pila = new StackPanel { Margin = new Thickness(S(22), S(20), S(22), S(20)) };
        var meta = Texto(Meta(n), 3.5);
        meta.FontFamily = new System.Windows.Media.FontFamily("Consolas"); meta.FontSize = S(14);
        pila.Children.Add(meta);
        pila.Children.Add(new TextBlock { Text = n.Title, FontFamily = (System.Windows.Media.FontFamily)Application.Current.FindResource("FuenteTexto"), FontWeight = FontWeights.SemiBold, FontSize = S(22), Foreground = Color("Blanco"), Margin = new Thickness(0, S(6), 0, S(8)), TextWrapping = TextWrapping.Wrap });
        pila.Children.Add(new Border { Child = cuerpo, MaxHeight = U(Linea * 3), ClipToBounds = true });
        var i = _tarjetas.Count;
        if (larga) pila.Children.Add(Titulo("Ver más", 7, Color("RosaLuz")));

        var franja = new Border { Width = S(8), Background = color };
        DockPanel.SetDock(franja, Dock.Left);
        var tarjeta = new Border
        {
            Child = new DockPanel { Children = { franja, pila } }, Background = Pieza.Hex("#2A2333"), BorderThickness = new Thickness(S(3)),
            Width = S(944), HorizontalAlignment = HorizontalAlignment.Center, Cursor = System.Windows.Input.Cursors.Hand, Margin = new Thickness(0, 0, 0, S(14)),
        };
        tarjeta.MouseLeftButtonUp += (_, _) => { _i = i; Marca(); if (larga) Abrir(n); };
        _tarjetas.Add((tarjeta, n, larga));
        return tarjeta;
    }

    private static double S(double n) => Pieza.S(n);

    private void Marca()
    {
        for (var k = 0; k < _tarjetas.Count; k++) _tarjetas[k].Tarjeta.BorderBrush = Pieza.Hex(k == _i && _tarjetas[k].Larga ? "#F07CC4" : "#9F87AA");
        if (_tarjetas.Count > 0) _tarjetas[_i].Tarjeta.BringIntoView();
    }

    private void Abrir(Novedad n)
    {
        var pila = new StackPanel { Margin = new Thickness(U(6)) };
        pila.Children.Add(Titulo(n.Title, 10));
        pila.Children.Add(Texto(Meta(n), 3.5));
        _texto = new ScrollViewer { Content = Cuerpo(n.Body ?? ""), MaxHeight = U(100), VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false, Margin = new Thickness(0, U(4), 0, U(4)) };
        pila.Children.Add(_texto);
        var cerrar = Pixel.Boton(Titulo("Cerrar", 8), Color("Sup2"), Cerrar);
        cerrar.HorizontalAlignment = HorizontalAlignment.Right;
        cerrar.Padding = new Thickness(U(4), 0, U(4), U(1));
        Marcar(cerrar, true);
        pila.Children.Add(cerrar);

        var velo = new Border { Background = new SolidColorBrush(System.Windows.Media.Color.FromArgb(0xC0, 0x10, 0x0C, 0x16)) };
        velo.MouseLeftButtonUp += (_, _) => Cerrar();
        var caja = new Border
        {
            Child = pila, Width = U(Ancho), Background = Color("Sup"), BorderBrush = Color(Nivel(n.Severity).Color), BorderThickness = new Thickness(U(1)),
            HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center,
        };
        _ventana = new Grid { Children = { velo, caja } };
        Sonido.Tocar("abrir");
        _raiz.Children.Add(_ventana);
    }

    private void Cerrar()
    {
        if (_ventana != null) { _raiz.Children.Remove(_ventana); Sonido.Tocar("cerrar"); }
        _ventana = null;
    }

    public void Mover(Direccion d)
    {
        if (d is not (Direccion.Arriba or Direccion.Abajo)) return;
        var paso = d == Direccion.Arriba ? -1 : 1;
        if (_ventana != null) { _texto!.ScrollToVerticalOffset(_texto.VerticalOffset + paso * U(Linea * 2)); return; }
        if (_tarjetas.Count == 0) return;
        var n = Math.Clamp(_i + paso, 0, _tarjetas.Count - 1);
        Sonido.Tocar(n == _i ? "bloqueado" : "foco");
        _i = n;
        Marca();
    }

    public void Aceptar()
    {
        if (_ventana != null) Cerrar();
        else if (_tarjetas.Count > 0 && _tarjetas[_i].Larga) Abrir(_tarjetas[_i].Nov);
    }

    public bool Dialogo => _ventana != null;

    /// <summary>RB: next section (the Home); LT/RT: a page of cards or of the open text.</summary>
    public bool Boton(Boton b)
    {
        if (b == Navegacion.Boton.RB && _ventana == null) { Sonido.Tocar("pagina"); Navegador.Ir(Pantalla.Home); return true; }
        if (b is not (Navegacion.Boton.LT or Navegacion.Boton.RT)) return false;
        for (var k = 0; k < 4; k++) Mover(b == Navegacion.Boton.LT ? Direccion.Arriba : Direccion.Abajo);
        return true;
    }

    public void AlSalir() => Cerrar();

    public bool Atras()
    {
        if (_ventana == null) return false;
        Cerrar();
        return true;
    }
}
