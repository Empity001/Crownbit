using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;
using Crownbit.App.Views.Home;

namespace Crownbit.App.Views.Login;

/// <summary>
/// T3. Shown when nobody is signed in: the saved accounts (the 3.10.x ones included, no new sign-in needed), "Iniciar sesión con
/// Microsoft" (WebView2, Services/LoginMicrosoft.cs; Electron helper only as fallback) and, per account, "Quitar".
/// </summary>
public sealed class LoginView : UserControl, INavegable
{
    private readonly StackPanel _lista = new() { HorizontalAlignment = HorizontalAlignment.Center };
    private readonly List<(Border b, Action a)> _botones = [];
    private readonly TextBlock _estado = Pixel.Texto("", 4);
    private int _foco;
    private Action? _desarmar;   // a "Quitar" waiting for its second press

    public LoginView()
    {
        Background = Pixel.Color("Negro");
        Content = new Viewbox { Stretch = Stretch.None, Child = _lista };
        Escala.Cambio += _ => Pintar();
        Launcher.Instance.Changed += () => Dispatcher.Invoke(Pintar);
        // queued: it must land after the sign-in window's own "clear the status line"
        Launcher.Instance.Failure += f => Dispatcher.BeginInvoke(() => _estado.Text = $"{f.Title}. {f.Message}");
        Launcher.Instance.AuthWindow += (abierta, texto) => Dispatcher.Invoke(() => _estado.Text = abierta ? texto : "");
    }

    public void AlEntrar() => Pintar();

    private void Pintar()
    {
        _lista.Children.Clear(); _botones.Clear(); _desarmar = null;
        var corona = new Image { Source = new BitmapImage(new Uri("pack://application:,,,/Assets/Marca/corona-blanca-48.png")), Width = Pixel.U(24), Height = Pixel.U(24) };
        RenderOptions.SetBitmapScalingMode(corona, BitmapScalingMode.NearestNeighbor);
        _lista.Children.Add(corona);
        var t = Pixel.Titulo("Crownbit", 16); t.HorizontalAlignment = HorizontalAlignment.Center; t.Margin = new Thickness(0, Pixel.U(2), 0, Pixel.U(6));
        _lista.Children.Add(t);

        var l = Launcher.Instance;
        foreach (var c in l.Config?.Accounts.Accounts ?? [])
        {
            var fila = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 0, 0, Pixel.U(2)) };
            fila.Children.Add(Agregar("Entrar como " + c.DisplayName, "Sup2", 120, () => _ = l.UseAccountAsync(c.Uuid)));
            var rotulo = Pixel.Titulo("Quitar", 6); rotulo.HorizontalAlignment = HorizontalAlignment.Center;
            long armado = 0;
            var quitar = Agregar(rotulo, "Sup", 30, async () =>
            {
                if (armado == 0)
                {
                    _desarmar?.Invoke();
                    armado = Environment.TickCount64; rotulo.Text = "¿Seguro?"; Sonido.Tocar("abrir");
                    _desarmar = () => { armado = 0; rotulo.Text = "Quitar"; };
                    return;
                }
                if (Environment.TickCount64 - armado < 500) return;   // a double click is not a confirmation
                _desarmar = null; armado = 0; Sonido.Tocar("cerrar"); await l.RemoveAccountAsync(c.Uuid); Pintar();
            });
            quitar.Margin = new Thickness(Pixel.U(2), 0, 0, 0);
            fila.Children.Add(quitar);
            _lista.Children.Add(fila);
        }
        var ms = Agregar("Iniciar sesión con Microsoft", "Rosa", 152, async () => { Sonido.Tocar("abrir"); if (await l.LoginAsync()) Sonido.Tocar("ok"); });
        ms.Margin = new Thickness(0, Pixel.U(4), 0, 0);
        _lista.Children.Add(ms);
        _estado.Margin = new Thickness(0, Pixel.U(4), 0, 0); _estado.MaxWidth = Pixel.U(152); _estado.TextAlignment = TextAlignment.Center;
        _lista.Children.Add(_estado);
        _foco = Math.Clamp(_foco, 0, _botones.Count - 1);
        Marcar();
    }

    private Border Agregar(string texto, string fondo, double ancho, Action accion)
    {
        var tb = Pixel.Titulo(texto, 6); tb.HorizontalAlignment = HorizontalAlignment.Center;
        return Agregar(tb, fondo, ancho, accion);
    }

    private Border Agregar(TextBlock tb, string fondo, double ancho, Action accion)
    {
        var b = Pixel.Boton(tb, Pixel.Color(fondo), accion);
        b.Width = Pixel.U(ancho); b.Padding = new Thickness(Pixel.U(2));
        _botones.Add((b, accion));
        return b;
    }

    private void Marcar() { for (var i = 0; i < _botones.Count; i++) Pixel.Marcar(_botones[i].b, i == _foco); }

    public void Mover(Direccion d)
    {
        var n = _foco + (d is Direccion.Abajo or Direccion.Derecha ? 1 : -1);
        if (n < 0 || n >= _botones.Count) return;
        _desarmar?.Invoke(); _foco = n; Sonido.Tocar("foco"); Marcar();
    }

    public void Aceptar() { if (_botones.Count > 0) _botones[_foco].a(); }
    public bool Atras() => Launcher.Instance.SignedOut;   // without an account there is nowhere to go back to
}
