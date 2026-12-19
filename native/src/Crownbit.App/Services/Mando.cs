using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Threading;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Services;

/// <summary>
/// XInput (T9) turned into the keyboard's calls: cross and left stick → Mover, A → Aceptar, B → Retroceder; X, Y, LB/RB, LT/RT (with
/// repeat), Menú → INavegable.Boton; Vista → the window menu; a control that asks for it (INavegable.Mantener) needs A held 1 s. Timings are those of the
/// prototype's mando.js. Polls at ~60 Hz only while the window is focused; with no pad plugged in it only looks for one every 2 s.
/// </summary>
public static class Mando
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Estado { public uint Paquete; public ushort Botones; public byte LT, RT; public short LX, LY, RX, RY; }

    [DllImport("xinput1_4.dll")]
    private static extern uint XInputGetState(uint indice, out Estado estado);

    private const int Arriba = 1, Abajo = 2, Izquierda = 4, Derecha = 8, Menu = 0x10, Vista = 0x20, LB = 0x100, RB = 0x200,
        A = 0x1000, B = 0x2000, X = 0x4000, Y = 0x8000, LT = 0x10000, RT = 0x20000;   // LT/RT: the triggers, as made-up bits
    private const int Gatillo = 128, GatilloSuelta = 77, RetrasoLT = 500, RepetirLT = 250, MantenerMs = 1000, PasosMantener = 8;
    private const double Activa = .50, Suelta = .35;
    private const int Retraso = 380, Repetir = 120, Rapido = 70, RapidoTras = 8, Antirebote = 250, Buscar = 2000, Sondeo = 15;

    private static DispatcherTimer? _reloj;
    private static bool _foco, _nuevo;
    private static int _conectados, _antes, _pasos;
    private static long _busqueda, _siguiente, _cambio;
    private static Direccion? _dir, _palanca;
    private static long _siguienteLT, _mantenerDesde;
    private static int _pasosMantener;
    private static bool _manteniendo;

    /// <summary>A button or direction of the pad was pressed.</summary>
    public static event Action? Usado;

    public static void Iniciar()
    {
        if (_reloj != null) return;
        _reloj = new DispatcherTimer(DispatcherPriority.Input);
        _reloj.Tick += (_, _) => Sondear();
        Navegador.Cambio += _ => _cambio = Environment.TickCount64;
        Foco(Application.Current.MainWindow?.IsActive == true);
    }

    public static void Foco(bool activo)
    {
        _foco = activo;
        if (_reloj == null) return;
        if (!_foco) { _reloj.Stop(); return; }
        _nuevo = true;   // whatever is already held when the window comes back does nothing
        _busqueda = 0;
        _reloj.Interval = TimeSpan.FromMilliseconds(Sondeo);
        _reloj.Start();
    }

    private static void Sondear()
    {
        var ahora = Environment.TickCount64;
        // asking an empty slot is slow in XInput, so those are only asked every 2 s
        var buscar = ahora - _busqueda >= Buscar;
        if (buscar) _busqueda = ahora;
        int botones = 0, x = 0, y = 0;
        for (var i = 0; i < 4; i++)
        {
            if (!buscar && (_conectados & (1 << i)) == 0) continue;
            if (XInputGetState((uint)i, out var e) != 0) { _conectados &= ~(1 << i); continue; }
            _conectados |= 1 << i;
            botones |= e.Botones;
            if (e.LT >= ((_antes & LT) != 0 ? GatilloSuelta : Gatillo)) botones |= LT;
            if (e.RT >= ((_antes & RT) != 0 ? GatilloSuelta : Gatillo)) botones |= RT;
            if (Math.Abs((int)e.LX) > Math.Abs(x)) x = e.LX;
            if (Math.Abs((int)e.LY) > Math.Abs(y)) y = e.LY;
        }
        _reloj!.Interval = TimeSpan.FromMilliseconds(_conectados == 0 ? Buscar : Sondeo);
        if (_conectados == 0) { _antes = 0; _dir = _palanca = null; return; }

        var m = Math.Max(Math.Abs(x), Math.Abs(y)) / 32767.0;
        _palanca = m < (_palanca == null ? Activa : Suelta) ? null
            : Math.Abs(x) > Math.Abs(y) ? (x > 0 ? Direccion.Derecha : Direccion.Izquierda)
            : y > 0 ? Direccion.Arriba : Direccion.Abajo;
        Direccion? dir = (botones & Arriba) != 0 ? Direccion.Arriba : (botones & Abajo) != 0 ? Direccion.Abajo
            : (botones & Izquierda) != 0 ? Direccion.Izquierda : (botones & Derecha) != 0 ? Direccion.Derecha : _palanca;

        var pulsados = botones & ~_antes;
        _antes = botones;
        if (pulsados != 0 || (dir != null && dir != _dir)) Usado?.Invoke();   // the help bar shows (MainWindow.Ayudas)
        if (_nuevo) { _nuevo = false; _dir = dir; _siguiente = long.MaxValue; return; }

        if (dir != _dir)
        {
            _dir = dir; _pasos = 0; _siguiente = ahora + Retraso;
            if (dir is { } d) Navegador.Mover(d);
        }
        else if (dir is { } d && ahora >= _siguiente)
        {
            _siguiente = ahora + (++_pasos >= RapidoTras ? Rapido : Repetir);
            Navegador.Mover(d);
        }

        // A held on a control that asks for it: 8 ticks over 1 s, then it acts; letting go earlier does nothing
        if (_manteniendo)
        {
            if ((botones & A) == 0 || Navegador.Activo?.Mantener != true) _manteniendo = false;
            else if (ahora - _mantenerDesde >= (_pasosMantener + 1) * MantenerMs / PasosMantener)
            {
                if (++_pasosMantener < PasosMantener) Sonido.Tocar("foco");
                else { _manteniendo = false; Navegador.Aceptar(); }
            }
        }

        if ((pulsados & B) != 0) { if ((Application.Current.MainWindow as MainWindow)?.CerrarMenuAbierto() != true) Navegador.Retroceder(); }
        else if ((pulsados & A) != 0 && ahora - _cambio >= Antirebote)
        {
            if (Navegador.Activo?.Mantener == true) { _manteniendo = true; _mantenerDesde = ahora; _pasosMantener = 0; }
            else Navegador.Aceptar();
        }
        else if ((pulsados & Vista) != 0) (Application.Current.MainWindow as MainWindow)?.AlternarMenuMando();
        else if ((pulsados & X) != 0) Navegador.Boton(Boton.X);
        else if ((pulsados & Y) != 0) Navegador.Boton(Boton.Y);
        else if ((pulsados & Menu) != 0) Navegador.Boton(Boton.Menu);
        else if ((pulsados & LB) != 0) Navegador.Boton(Boton.LB);
        else if ((pulsados & RB) != 0) Navegador.Boton(Boton.RB);

        // LT/RT pass pages and repeat while held, slower than the cross
        var gatillo = (botones & LT) != 0 ? Boton.LT : (botones & RT) != 0 ? Boton.RT : (Boton?)null;
        if (gatillo is { } g)
        {
            if ((pulsados & (LT | RT)) != 0) { _siguienteLT = ahora + RetrasoLT; Navegador.Boton(g); }
            else if (ahora >= _siguienteLT) { _siguienteLT = ahora + RepetirLT; Navegador.Boton(g); }
        }
    }
}
