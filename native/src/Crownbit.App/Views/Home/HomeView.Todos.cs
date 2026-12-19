using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;
using static Crownbit.App.Views.Home.Pixel;

namespace Crownbit.App.Views.Home;

public sealed partial class HomeView
{
    internal static HomeView? Unica;

    /// <summary>The prototype's library window: 5×2 cards a page, search, arrows and dots. Lives here to reuse the Home's card art.</summary>
    internal sealed class TodosView : UserControl, INavegable
    {
        private const int Columnas = 5, PorPagina = 10;
        private readonly Canvas _lienzo = new();
        private readonly TextBox _buscar = new() { Background = Brushes.Transparent, BorderThickness = new Thickness(0), CaretBrush = Brushes.White, VerticalContentAlignment = VerticalAlignment.Center };
        private readonly TextBlock _pista = new() { Text = "Buscar modpack", IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center };
        private readonly Canvas _cartas = new();
        private int _i;

        public TodosView()
        {
            Focusable = false;
            var fuente = (FontFamily)Application.Current.FindResource("FuenteTexto");
            foreach (var t in new FrameworkElement[] { _buscar, _pista }) { t.SetValue(TextElement_FontFamily, fuente); t.SetValue(TextElement_FontSize, S(18)); t.Margin = new Thickness(S(48), 0, S(8), 0); }
            _buscar.Foreground = Color("Blanco"); _pista.Foreground = Color("Txt2");
            var campo = new Pieza(S(318), S(42), Pieza.Hex("#00000000"), Pieza.Hex("#9F87AA"), new Grid { Width = S(318), Height = S(42), Children = { _buscar, _pista } }, conSombra: false);
            Canvas.SetLeft(campo, S(1043)); Canvas.SetTop(campo, -S(67));
            _lienzo.Children.Add(campo);
            _lienzo.Children.Add(_cartas);
            _buscar.TextChanged += (_, _) => { _pista.Visibility = _buscar.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed; _i = 0; Pintar(); };
            Content = _lienzo;
        }

        private static readonly DependencyProperty TextElement_FontFamily = System.Windows.Documents.TextElement.FontFamilyProperty;
        private static readonly DependencyProperty TextElement_FontSize = System.Windows.Documents.TextElement.FontSizeProperty;

        private List<Modpack> Lista => Unica == null ? [] : [.. Unica._packs.Where(p => p.Name.Contains(_buscar.Text.Trim(), StringComparison.CurrentCultureIgnoreCase)).OrderBy(p => p.Name)];

        public void AlEntrar() { _buscar.Text = ""; _i = Math.Max(0, Lista.FindIndex(p => p.Id == Unica?._foco)); Pintar(); }

        private void Poner(UIElement e, double x, double y) { Canvas.SetLeft(e, S(x)); Canvas.SetTop(e, S(y)); _cartas.Children.Add(e); }

        private void Pintar()
        {
            _cartas.Children.Clear();
            var lista = Lista;
            _i = Math.Clamp(_i, 0, Math.Max(0, lista.Count - 1));
            var pagina = _i / PorPagina;
            var paginas = Math.Max(1, (lista.Count + PorPagina - 1) / PorPagina);
            for (var k = 0; k < PorPagina && pagina * PorPagina + k < lista.Count; k++)
            {
                var n = pagina * PorPagina + k;
                var carta = Carta(lista[n], n == _i);
                carta.Cursor = Cursors.Hand;
                carta.MouseLeftButtonUp += (_, _) => Elegir(lista[n]);
                Poner(carta, 119 + k % Columnas * 232, 29 + k / Columnas * 272);
            }
            if (lista.Count == 0) Poner(new TextBlock { Text = "No hay ningún modpack con ese nombre.", Foreground = Color("Txt2"), FontSize = S(18) }, 119, 40);
            Flecha(["..X", ".X.", "X..", ".X.", "..X"], 4, pagina > 0, -PorPagina);
            Flecha(["X..", ".X.", "..X", ".X.", "X.."], 1308, pagina < paginas - 1, PorPagina);
            for (var k = 0; k < paginas && paginas > 1; k++)
                Poner(new Border { Width = S(k == pagina ? 24 : 8), Height = S(8), Background = k == pagina ? Color("Rosa") : Pieza.Hex("#5A4E66") }, 680 - paginas * 18 + k * 36, 564);
        }

        private void Flecha(string[] dibujo, double x, bool activa, int paso)
        {
            var pix = Pieza.Pix(dibujo, Color("Blanco"), Math.Max(1, Pieza.Q * 2));
            pix.HorizontalAlignment = HorizontalAlignment.Center; pix.VerticalAlignment = VerticalAlignment.Center;
            var b = new Pieza(S(54), S(54), Pieza.Hex("#756484"), Pieza.Hex("#8F7CA6"), pix, Pieza.Hex("#D6CAE3"), Pieza.Hex("#51415F")) { Opacity = activa ? 1 : .35 };
            if (activa) b.Boton(() => { _i = Math.Clamp(_i + paso, 0, Math.Max(0, Lista.Count - 1)); Sonido.Tocar("pagina"); Pintar(); });
            Poner(b, x, 256);
        }

        private FrameworkElement Carta(Modpack p, bool foco)
        {
            double w = S(196), h = S(236);
            var arte = new Grid { Width = w, Height = h, ClipToBounds = true };
            if (Unica!.Foto(p.Icon, (int)w) is { } foto)
            {
                var imagen = new Image { Source = foto, Stretch = Stretch.UniformToFill };
                RenderOptions.SetBitmapScalingMode(imagen, BitmapScalingMode.NearestNeighbor);
                arte.Children.Add(imagen);
            }
            arte.Children.Add(new Border
            {
                VerticalAlignment = VerticalAlignment.Bottom, Height = S(30), Background = Pieza.Hex("#DB141116"),
                Child = new TextBlock { Text = p.Name, FontFamily = (FontFamily)Application.Current.FindResource("FuenteTexto"), FontSize = S(15), FontWeight = FontWeights.SemiBold, Foreground = Color("Blanco"), TextTrimming = TextTrimming.CharacterEllipsis, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center },
            });
            arte.Children.Add(Marcas.Fila(w, Unica.MarcasDe(p), false));
            return new Pieza(w, h, Color("Sup2"), foco ? Color("Rosa") : Pieza.Hex("#8B7899"), arte);
        }

        private void Elegir(Modpack p)
        {
            Sonido.Tocar("ok");
            Navegador.Ir(Pantalla.Home, recordar: false);
            Unica?.Enfocar(p.Id);
        }

        public void Mover(Direccion d)
        {
            var n = _i + d switch { Direccion.Izquierda => -1, Direccion.Derecha => 1, Direccion.Arriba => -Columnas, _ => Columnas };
            if (n < 0 || n >= Lista.Count) { Sonido.Tocar("bloqueado"); return; }
            _i = n; Sonido.Tocar("foco"); Pintar();
        }

        public void Aceptar() { var l = Lista; if (_i < l.Count) Elegir(l[_i]); }
        public bool Atras() { Navegador.Ir(Pantalla.Home, recordar: false); return true; }
    }
}
