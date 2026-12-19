using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;

namespace Crownbit.App.Views.Ajustes;

/// <summary>
/// T7. Ajustes: section column + one tab per section in Views/Ajustes/*Tab.cs. It keeps its own cursor (not WPF focus) so keyboard and
/// controller behave the same: ←/→ controls only change after A/Enter; B/Esc undoes one step (edit, list, sheet → column, screen).
/// </summary>
public sealed class AjustesView : UserControl, INavegable
{
    private readonly (string Nombre, Tab Tab)[] _tabs =
    [
        ("Cuenta", new CuentaTab()), ("Juego", new JuegoTab()), ("Java", new JavaTab()),
        ("Mods opcionales", new ModsTab()), ("Sonido", new SonidoTab()), ("Crownbit", new CrownbitTab()),
    ];
    private readonly StackPanel _columna = new() { Width = 159, Margin = new Thickness(0, 0, 24, 0) };
    private readonly ScrollViewer _zona = new() { VerticalScrollBarVisibility = ScrollBarVisibility.Hidden, Focusable = false };
    private readonly TextBlock _ayuda = Hoja.Letra("", 12, "Txt2");
    private Hoja _hoja;
    private int _tab, _fila;
    private bool _dentro;
    private string? _clave, _packVisto;
    private Fila? _editando;
    private Action? _restaurar;
    internal string? Abierta { get; private set; }

    public bool Editando => _editando != null;

    public AjustesView()
    {
        Focusable = false;
        _hoja = new Hoja(this);
        var raiz = new DockPanel();
        DockPanel.SetDock(_ayuda, Dock.Bottom);
        DockPanel.SetDock(_columna, Dock.Left);
        raiz.Children.Add(_ayuda);
        raiz.Children.Add(_columna);
        raiz.Children.Add(_zona);
        Content = raiz;
        foreach (var (_, t) in _tabs) t.Repintar = () => { if (IsLoaded) Pintar(); };
    }

    public void AlEntrar()
    {
        Launcher.Instance.Changed += AlCambiar;
        Launcher.Instance.GameChanged += AlCambiar;
        Escala.Cambio += Escalar;
        Escalar(Escala.P);
        _dentro = false; Abierta = null;
#if DEBUG
        if (int.TryParse(Environment.GetEnvironmentVariable("CROWNBIT_TAB"), out var t)) _tab = t;
#endif
        _packVisto = Launcher.Instance.SelectedId;
        Pintar();
        Cargar();
    }

    public void AlSalir()
    {
        Cancelar();
        Launcher.Instance.Changed -= AlCambiar;
        Launcher.Instance.GameChanged -= AlCambiar;
        Escala.Cambio -= Escalar;
    }

    private void Escalar(int p) => LayoutTransform = new ScaleTransform(p / 4.0, p / 4.0);   // drawn for P=4; art pixels stay whole

    private void AlCambiar()
    {
        if (_packVisto != Launcher.Instance.SelectedId) { _packVisto = Launcher.Instance.SelectedId; Cargar(); }
        Pintar();
    }

    internal async void Cargar()
    {
        var tab = _tabs[_tab].Tab;
        try { await tab.CargarAsync(); }
        catch (Exception ex) { App.Log("ajustes", ex); Launcher.Instance.RaiseNotice(ex.Message); }
        Pintar();
    }

    internal void Pintar()
    {
        if (Editando) return;   // the row being edited draws itself; a repaint would lose it
        _columna.Children.Clear();
        for (var i = 0; i < _tabs.Length; i++)
        {
            var n = i;
            var icono = Views.Home.Pieza.Png(new[] { "cuenta", "juego", "java", "mods", "sonido", "launcher" }[i], 1);
            icono.LayoutTransform = Transform.Identity; icono.Margin = new Thickness(0, 0, 8, 0);
            var caja = Hoja.Caja(new StackPanel { Orientation = Orientation.Horizontal, Children = { icono, Hoja.Letra(_tabs[i].Nombre, 11) } });
            if (i == _tab) caja.BorderBrush = Hoja.Pincel(_dentro ? "Rosa" : "MarcoFoco");
            caja.MouseLeftButtonUp += (_, _) => { Cancelar(); _dentro = false; Elegir(n); };
            _columna.Children.Add(caja);
        }
        var scroll = _zona.VerticalOffset;
        _hoja = new Hoja(this);
        _tabs[_tab].Tab.Llenar(_hoja);
        _zona.Content = _hoja.Panel;
        _zona.ScrollToVerticalOffset(scroll);
        var porClave = _hoja.Filas.FindIndex(f => f.Clave == _clave);
        _fila = porClave >= 0 ? porClave : Math.Clamp(_fila, 0, Math.Max(0, _hoja.Filas.Count - 1));
        Marcar();
    }

    private void Marcar()
    {
        for (var i = 0; i < _hoja.Filas.Count; i++)
        {
            var f = _hoja.Filas[i];
            var foco = _dentro && i == _fila;
            f.Caja.BorderBrush = foco ? Hoja.Pincel(f == _editando ? "Rosa" : "MarcoFoco") : Brushes.Transparent;
            f.Caja.Background = f == _editando ? Muesca.Activo : f.Caja is Muesca ? Muesca.Cara : System.Windows.Media.Brushes.Transparent;
            if (foco) { _clave = f.Clave; f.Caja.BringIntoView(); }
        }
        _ayuda.Text = _editando == null ? ""
            : _editando.Texto != null ? "Enter: guardar     Esc: cancelar" : "← →: cambiar     A / Enter: confirmar     B / Esc: cancelar";
    }

    private void Elegir(int tab)
    {
        if (tab != _tab) { _tab = tab; _fila = 0; _clave = null; Abierta = null; _zona.ScrollToTop(); Sonido.Tocar("foco"); Cargar(); }
        Pintar();
    }

    internal void Abrir(string? lista, string rotulo)
    {
        Sonido.Tocar(lista == null ? "cerrar" : "abrir");
        Abierta = lista;
        _clave = rotulo;
        Pintar();
    }

    internal void Clic(Fila f)
    {
        if (f == _editando) { if (f.Texto == null) Confirmar(); return; }
        Cancelar();
        var clave = f.Clave;
        _dentro = true; _clave = clave;
        Pintar();   // a cancel rebuilds the rows: act on the current one
        if (_fila < _hoja.Filas.Count && _hoja.Filas[_fila].Clave == clave) Aceptar();
    }

    public void Mover(Direccion d)
    {
        if (_editando != null)
        {
            if (d is Direccion.Izquierda or Direccion.Derecha) _editando.Cambiar?.Invoke(d == Direccion.Derecha ? 1 : -1);
            return;
        }
        var paso = d == Direccion.Arriba ? -1 : d == Direccion.Abajo ? 1 : 0;
        if (!_dentro)
        {
            if (paso != 0) Elegir(Math.Clamp(_tab + paso, 0, _tabs.Length - 1));
            else if (d == Direccion.Derecha) Entrar();
        }
        else if (paso != 0)
        {
            var i = Math.Clamp(_fila + paso, 0, Math.Max(0, _hoja.Filas.Count - 1));
            if (i == _fila) return;
            _fila = i; Sonido.Tocar("foco"); Marcar();
        }
        else if (d == Direccion.Izquierda) Salir();
    }

    public void Aceptar()
    {
        if (_editando != null) { Confirmar(); return; }
        if (!_dentro) { Entrar(); return; }
        if (_fila >= _hoja.Filas.Count) return;
        var f = _hoja.Filas[_fila];
        if (f.Cambiar != null || f.Texto != null)
        {
            _editando = f;
            _restaurar = f.Copiar?.Invoke();
            f.Texto?.Focus();
            Sonido.Tocar("ok");
            Marcar();
        }
        else f.Pulsar?.Invoke();
    }

    /// <summary>LB: previous section (the Home); LT/RT: previous / next tab (prototype pasarPestana), never while editing.</summary>
    public bool Boton(Boton b)
    {
        if (_editando != null) return false;
        if (b == Navegacion.Boton.LB) { Sonido.Tocar("pagina"); Navegador.Ir(Pantalla.Home); return true; }
        if (b is Navegacion.Boton.LT or Navegacion.Boton.RT) { Elegir(Math.Clamp(_tab + (b == Navegacion.Boton.RT ? 1 : -1), 0, _tabs.Length - 1)); return true; }
        return false;
    }

    public bool Atras()
    {
        if (_editando != null) { Cancelar(); Sonido.Tocar("cerrar"); return true; }
        if (Abierta != null) { Abrir(null, Abierta); return true; }
        if (_dentro) { Salir(); return true; }
        return false;
    }

    private void Entrar()
    {
        if (_hoja.Filas.Count == 0) return;
        _dentro = true; Sonido.Tocar("foco"); Pintar();
    }

    private void Salir() { _dentro = false; Abierta = null; Sonido.Tocar("foco"); Pintar(); }

    private void Confirmar()
    {
        var f = _editando!;
        Soltar();
        Sonido.Tocar("ok");
        f.Confirmar?.Invoke();
        Pintar();
    }

    internal void Cancelar()
    {
        if (_editando == null) return;
        var restaurar = _restaurar;
        Soltar();
        restaurar?.Invoke();
        Pintar();
    }

    private void Soltar()
    {
        var texto = _editando?.Texto != null;
        _editando = null; _restaurar = null;
        if (texto) Window.GetWindow(this)?.Focus();   // keys keep reaching the window
        Marcar();
    }
}
