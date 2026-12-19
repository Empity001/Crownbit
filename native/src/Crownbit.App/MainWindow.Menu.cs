using System.Windows;
using System.Windows.Input;
using System.Windows.Controls;
using System.Windows.Threading;
using Crownbit.App.Navegacion;
using Crownbit.App.Services;

namespace Crownbit.App;

/// <summary>
/// The three-dot window menu. Hover opens it; leaving the dots and the menu closes it after 250 ms of grace. A click on the dots pins it:
/// then it stays until the pointer goes more than 180 px away from it, Esc, or a click outside.
/// </summary>
public partial class MainWindow
{
    private const double Alejarse = 180;
    private readonly DispatcherTimer _gracia = new() { Interval = TimeSpan.FromMilliseconds(250) };
    private bool _fijo;

    private bool MenuAbierto => Menu.Visibility == Visibility.Visible;

    private void PrepararMenu()
    {
        _gracia.Tick += (_, _) => { _gracia.Stop(); if (!_fijo && !Puntos.IsMouseOver && !Menu.IsMouseOver) CerrarMenu(); };
        Puntos.MouseEnter += (_, _) => { _gracia.Stop(); Menu.Visibility = Visibility.Visible; };
        Puntos.MouseLeave += (_, _) => _gracia.Start();
        Menu.MouseEnter += (_, _) => _gracia.Stop();
        Menu.MouseLeave += (_, _) => _gracia.Start();
        Puntos.Click += (_, _) =>
        {
            if (_fijo) { CerrarMenu(); return; }
            Menu.Visibility = Visibility.Visible;
            _fijo = true;
        };
        BMinimizar.Click += (_, _) => { CerrarMenu(); WindowState = WindowState.Minimized; };
        BMaximizar.Click += (_, _) => { CerrarMenu(); WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; };
        BCerrar.Click += (_, _) => { CerrarMenu(); Close(); };

        PreviewMouseMove += (_, e) =>
        {
            if (!_fijo || !MenuAbierto) return;
            var p = e.GetPosition(Menu);
            var dx = Math.Max(0, Math.Max(-p.X, p.X - Menu.ActualWidth));
            var dy = Math.Max(0, Math.Max(-p.Y, p.Y - Menu.ActualHeight));
            if (Math.Sqrt(dx * dx + dy * dy) > Alejarse) CerrarMenu();
        };
        PreviewMouseDown += (_, e) =>
        {
            if (MenuAbierto && !Menu.IsMouseOver && !Puntos.IsMouseOver) CerrarMenu();
        };
        Deactivated += (_, _) => CerrarMenu();
    }

    private void CerrarMenu()
    {
        _gracia.Stop();
        _fijo = false;
        Menu.Visibility = Visibility.Collapsed;
        if (Navegador.Ventana != null) { Navegador.Ventana = null; Sonido.Tocar("cerrar"); }
        foreach (var b in new[] { BMinimizar, BMaximizar, BCerrar }) b.Tag = null;
    }

    /// <summary>B on the pad with the menu open (however it was opened) closes it and nothing else.</summary>
    public bool CerrarMenuAbierto() { if (!MenuAbierto) return false; CerrarMenu(); return true; }

    /// <summary>Vista on the pad: opens the menu pinned, with the pad inside it (↑/↓, A; B or Vista again closes; Cerrar is held 1 s).</summary>
    public void AlternarMenuMando()
    {
        if (Navegador.Ventana != null) { CerrarMenu(); return; }
        Menu.Visibility = Visibility.Visible;
        _fijo = true;
        var m = new MenuMando(this); Navegador.Ventana = m; m.Pintar();
        Sonido.Tocar("abrir");
    }

    private sealed class MenuMando(MainWindow w) : INavegable
    {
        private int _i;
        private Button[] Botones => [w.BMinimizar, w.BMaximizar, w.BCerrar];
        public bool Mantener => _i == 2;
        public void Mover(Direccion d)
        {
            if (d is Direccion.Izquierda or Direccion.Derecha) return;
            _i = (_i + (d == Direccion.Abajo ? 1 : 2)) % 3;
            Sonido.Tocar("foco");
            Pintar();
        }
        public void Pintar() { for (var k = 0; k < 3; k++) Botones[k].Tag = k == _i ? "foco" : null; }
        public void Aceptar() { var b = Botones[_i]; Sonido.Tocar("ok"); b.RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Primitives.ButtonBase.ClickEvent, b)); }
        public bool Atras() { w.CerrarMenu(); return true; }
        public void AlEntrar() => Pintar();
    }
}
