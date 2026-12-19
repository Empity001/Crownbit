using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using Crownbit.App.Views.Ajustes;
using Crownbit.App.Views.Home;

namespace Crownbit.App.Views;

/// <summary>
/// The prototype's window over the Home (Ajustes, Novedades): pixel frame, title, and a tail down to its button, which becomes an X.
/// Drawn at the prototype's 1920×1080 measures through Pieza.S.
/// </summary>
internal sealed class VentanaHome : Grid
{
    private static double S(double n) => Pieza.S(n);

    public VentanaHome(Pantalla cual, FrameworkElement contenido)
    {
        var ajustes = cual == Pantalla.Ajustes;
        var lienzo = new Canvas { Width = S(1920), Height = S(1080), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        Children.Add(lienzo);
        void Poner(UIElement e, double x, double y) { Canvas.SetLeft(e, S(x)); Canvas.SetTop(e, S(y)); lienzo.Children.Add(e); }

        Poner(new Rectangle { Width = S(1920), Height = S(742), Fill = Pieza.Hex("#99141116") }, 0, 130);
        var dentro = new Canvas();
        var titulo = new TextBlock { Text = cual == Pantalla.Todos ? "Todos" : ajustes ? "Ajustes" : "Novedades", Style = (Style)Application.Current.FindResource("Titulo"), FontSize = S(46), Foreground = Pixel.Color("Blanco") };
        Canvas.SetLeft(titulo, S(36)); Canvas.SetTop(titulo, S(22)); dentro.Children.Add(titulo);
        contenido.Width = double.NaN;
        var caja = new Grid { Width = S(1360), Height = S(618), Children = { contenido } };
        Canvas.SetLeft(caja, S(38)); Canvas.SetTop(caja, S(98)); dentro.Children.Add(caja);
        Poner(new Pieza(S(1440), S(720), Ui.Vidrio, Ui.VidrioMarco, dentro, Ui.VidrioLuz, Brushes.Transparent) { Cursor = null }, 240, 138);

        var x = cual == Pantalla.Todos ? 1317.0 : ajustes ? 1405.0 : 445.0;   // left edge of the button that opened it
        Poner(new Rectangle { Width = S(72), Height = S(78), Fill = Pieza.Hex("#FA292132") }, x, 852);
        Poner(new Rectangle { Width = S(4), Height = S(72), Fill = Ui.VidrioMarco }, x - 3, 856);
        Poner(new Rectangle { Width = S(4), Height = S(72), Fill = Ui.VidrioMarco }, x + 71, 856);
        var equis = Pieza.Pix(["X...X", ".X.X.", "..X..", ".X.X.", "X...X"], Pixel.Color("Blanco"), Math.Max(1, Pieza.Q * 2 - 1));
        equis.HorizontalAlignment = HorizontalAlignment.Center; equis.VerticalAlignment = VerticalAlignment.Center;
        var cerrar = new Pieza(S(72), S(72), Pieza.Hex("#4A3550"), Pieza.Hex("#F07CC4"), equis);
        cerrar.Boton(() => { Sonido.Tocar("cerrar"); Navegador.Ir(Pantalla.Home, recordar: false); });
        Poner(cerrar, x, 926);
    }
}
