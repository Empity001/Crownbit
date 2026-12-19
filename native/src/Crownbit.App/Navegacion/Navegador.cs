using System.Windows;
using System.Windows.Controls;
using Crownbit.App.Views;

namespace Crownbit.App.Navegacion;

/// <summary>
/// Which screen is showing and the way back. Screens are created once on first use (Views/Pantallas.cs says which class each one is) and
/// kept, so going back does not rebuild them. Overlays (MantenimientoGlobal, dialogs) sit on top in their own layer and get input first.
/// </summary>
public static class Navegador
{
    private static ContentControl? _escena, _capa;
    private static readonly Dictionary<Pantalla, FrameworkElement> _hechas = new();
    private static readonly Stack<Pantalla> _historia = new();

    private static FrameworkElement? _vista;

    public static Pantalla? Actual { get; private set; }
    public static event Action<Pantalla>? Cambio;

    internal static void Enlazar(ContentControl escena, ContentControl capa) { _escena = escena; _capa = capa; }

    /// <summary>Shows a screen; the one before it is remembered for Atras (unless it is the same one).</summary>
    public static void Ir(Pantalla destino, bool recordar = true)
    {
        if (_escena == null || Actual == destino) return;
        if (Actual is { } antes) { (_vista as INavegable)?.AlSalir(); if (recordar) _historia.Push(antes); }
        if (!_hechas.TryGetValue(destino, out var vista)) _hechas[destino] = vista = Pantallas.Crear(destino);
        _vista = vista;
        Componer(destino, vista);
        Actual = destino;
        (vista as INavegable)?.AlEntrar();
        Cambio?.Invoke(destino);
    }

    /// <summary>Ajustes and Novedades are windows over the Home, not screens of their own.</summary>
    private static void Componer(Pantalla destino, FrameworkElement vista)
    {
        if (_escena!.Content is Grid antes) { foreach (var h in antes.Children.OfType<Views.VentanaHome>()) foreach (var g in h.Children.OfType<Canvas>()) g.Children.Clear(); antes.Children.Clear(); }
        _escena.Content = null;
        (vista.Parent as System.Windows.Controls.Panel)?.Children.Remove(vista);
        if (destino is not (Pantalla.Ajustes or Pantalla.Novedades or Pantalla.Todos)) { _escena.Content = vista; return; }
        if (!_hechas.TryGetValue(Pantalla.Home, out var casa)) { _hechas[Pantalla.Home] = casa = Pantallas.Crear(Pantalla.Home); (casa as INavegable)?.AlEntrar(); }
        (casa.Parent as System.Windows.Controls.Panel)?.Children.Remove(casa);
        _escena.Content = new Grid { Children = { casa, new Views.VentanaHome(destino, vista) } };
    }

    /// <summary>One screen back; false at the bottom (the Home), where B does nothing.</summary>
    public static bool Atras()
    {
        if (_historia.Count == 0) return false;
        Ir(_historia.Pop(), recordar: false);
        return true;
    }

    /// <summary>Puts an overlay on top of everything (null removes it). It gets input before the screen.</summary>
    public static void MostrarCapa(FrameworkElement? capa)
    {
        if (_capa == null) return;
        (_capa.Content as INavegable)?.AlSalir();
        _capa.Content = capa;
        _capa.Visibility = capa == null ? Visibility.Collapsed : Visibility.Visible;
        (capa as INavegable)?.AlEntrar();
    }

    /// <summary>Who receives input now: the overlay if there is one, else the current screen.</summary>
    public static INavegable? Activo => Ventana ?? (_capa?.Content as INavegable) ?? (_vista as INavegable);

    internal static INavegable? Escena => _vista as INavegable;
    internal static object? Capa => _capa?.Content;

    /// <summary>The window menu while the pad opened it (Vista): it takes input before overlays and screens.</summary>
    internal static INavegable? Ventana { get; set; }

    public static void Boton(Boton b) => Activo?.Boton(b);

    public static void Mover(Direccion d) => Activo?.Mover(d);
    public static void Aceptar() => Activo?.Aceptar();
    public static void Retroceder()
    {
        if (Activo is { } a && a.Atras()) return;
        if (Ventana != null || _capa?.Content != null) return;   // an overlay decides itself when it closes
        Atras();
    }
}
