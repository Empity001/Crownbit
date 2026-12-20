using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace Crownbit.App;

/// <summary>
/// "Abriendo Minecraft…" in the bottom right corner: the launcher is already out of the way and the game's window is not there yet.
/// Never takes the focus or a click. It leaves when a window of the game shows, when told to, or after the time limit; it never touches the game.
/// </summary>
internal sealed class VentanaAbriendo : Window
{
    private const int Margen = 16;
    private readonly int _pid;
    private readonly Action<string> _alTerminar;
    private readonly DispatcherTimer _reloj = new() { Interval = TimeSpan.FromMilliseconds(400) };
    private readonly TimeSpan _limite;
    private readonly long _desde = Environment.TickCount64;
    private readonly Border _tarjeta;
    private readonly TranslateTransform _corrido = new();
    private int _vista;
    private bool _fuera;

    /// <param name="alTerminar">Why it left: "ventana", "proceso" (the game died), "limite" or "retirada".</param>
    public VentanaAbriendo(int pid, Action<string> alTerminar, TimeSpan? limite = null)
    {
        (_pid, _alTerminar, _limite) = (pid, alTerminar, limite ?? TimeSpan.FromMinutes(3));
        Title = "Abriendo Minecraft";
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true; Background = Brushes.Transparent;
        ShowInTaskbar = false; ShowActivated = false; Topmost = true; Focusable = false; IsHitTestVisible = false;
        SizeToContent = SizeToContent.WidthAndHeight; WindowStartupLocation = WindowStartupLocation.Manual;
        Left = Top = -10000;   // placed once it knows its size
        UseLayoutRounding = true;

        // pixel art: everything is measured in "screen pixels times a whole number"
        var dpi = VisualTreeHelper.GetDpi(this).DpiScaleX;
        var k = Math.Max(1, (int)Math.Round(dpi));
        double Px(int n) => n * k / dpi;

        var corona = new Image { Source = new BitmapImage(new Uri("pack://application:,,,/Crownbit.App;component/Assets/Marca/corona-blanca-48.png")), Width = Px(48), Height = Px(48), SnapsToDevicePixels = true };
        RenderOptions.SetBitmapScalingMode(corona, BitmapScalingMode.NearestNeighbor);
        var texto = new TextBlock
        {
            Text = "Abriendo Minecraft…", FontFamily = new FontFamily(new Uri("pack://application:,,,/Crownbit.App;component/Assets/Fonts/"), "./#Jersey 10"),
            FontSize = Px(30), Foreground = Pincel(0xFC, 0xF0, 0xE5),
        };
        TextOptions.SetTextFormattingMode(texto, TextFormattingMode.Display);

        // three square dots that light up in turn: it is still working
        var puntos = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, Px(6), 0, 0) };
        for (var i = 0; i < 3; i++)
        {
            var punto = new Rectangle { Width = Px(8), Height = Px(8), Fill = Pincel(0xF0, 0x7C, 0xC4), Opacity = 0.25, Margin = new Thickness(0, 0, Px(6), 0) };
            var latido = new DoubleAnimationUsingKeyFrames { Duration = TimeSpan.FromMilliseconds(900), RepeatBehavior = RepeatBehavior.Forever };
            latido.KeyFrames.Add(new DiscreteDoubleKeyFrame(0.25, KeyTime.FromTimeSpan(TimeSpan.Zero)));
            latido.KeyFrames.Add(new DiscreteDoubleKeyFrame(1, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(i * 300))));
            latido.KeyFrames.Add(new DiscreteDoubleKeyFrame(0.25, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(i * 300 + 300))));
            punto.BeginAnimation(OpacityProperty, latido);
            puntos.Children.Add(punto);
        }

        var letras = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(Px(16), 0, 0, 0) };
        letras.Children.Add(texto); letras.Children.Add(puntos);
        var fila = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(Px(16), Px(12), Px(20), Px(12)) };
        fila.Children.Add(corona); fila.Children.Add(letras);

        // the frame with its corners bitten by one step, like the launcher's own panels
        var marco = new Grid();
        marco.Children.Add(new Rectangle { Fill = Pincel(0xD6, 0x3D, 0x9E), Margin = new Thickness(Px(4), 0, Px(4), 0) });
        marco.Children.Add(new Rectangle { Fill = Pincel(0xD6, 0x3D, 0x9E), Margin = new Thickness(0, Px(4), 0, Px(4)) });
        marco.Children.Add(new Rectangle { Fill = Pincel(0x20, 0x1B, 0x29), Margin = new Thickness(Px(4)) });
        fila.Margin = new Thickness(fila.Margin.Left + Px(4), fila.Margin.Top + Px(4), fila.Margin.Right + Px(4), fila.Margin.Bottom + Px(4));
        marco.Children.Add(fila);
        _tarjeta = new Border { Child = marco, Margin = new Thickness(Margen), Opacity = 0, RenderTransform = _corrido };
        Content = _tarjeta;

        SizeChanged += (_, _) => Colocar();
        Loaded += (_, _) => { Colocar(); Entrar(); _reloj.Start(); };
        _reloj.Tick += (_, _) => Mirar();
        Closed += (_, _) => _reloj.Stop();
    }

    private static SolidColorBrush Pincel(byte r, byte g, byte b)
    {
        var p = new SolidColorBrush(Color.FromRgb(r, g, b));
        p.Freeze();
        return p;
    }

    /// <summary>Bottom right of the primary screen's work area (above the taskbar).</summary>
    private void Colocar()
    {
        var area = SystemParameters.WorkArea;
        Left = area.Right - ActualWidth;
        Top = area.Bottom - ActualHeight;
    }

    private static readonly IEasingFunction Frenando = new CubicEase { EasingMode = EasingMode.EaseOut };

    private void Entrar()
    {
        var t = TimeSpan.FromMilliseconds(220);
        _tarjeta.BeginAnimation(OpacityProperty, new DoubleAnimation(1, t) { EasingFunction = Frenando });
        if (SystemParameters.ClientAreaAnimation) _corrido.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(Margen, 0, t) { EasingFunction = Frenando });
    }

    /// <summary>Takes it down. Safe to call twice.</summary>
    public void Retirar() => Salir("retirada");

    private void Salir(string porque)
    {
        if (_fuera) return;
        _fuera = true;
        _reloj.Stop();
        var t = TimeSpan.FromMilliseconds(150);
        var apagar = new DoubleAnimation(0, t) { EasingFunction = Frenando };
        apagar.Completed += (_, _) => Close();
        _tarjeta.BeginAnimation(OpacityProperty, apagar);
        if (SystemParameters.ClientAreaAnimation) _corrido.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(Margen / 2, t) { EasingFunction = Frenando });
        _alTerminar(porque);
    }

    private void Mirar()
    {
        try
        {
            if (!Vivo(_pid)) { Salir("proceso"); return; }
            // two looks in a row: a window that just appeared has not painted yet
            _vista = HayVentana(_pid) ? _vista + 1 : 0;
            if (_vista >= 2) Salir("ventana");
            else if (Environment.TickCount64 - _desde >= _limite.TotalMilliseconds) Salir("limite");
        }
        catch (Exception ex) { App.Log("aviso de apertura", ex); Salir("retirada"); }
    }

    private static bool Vivo(int pid)
    {
        try { using var p = Process.GetProcessById(pid); return !p.HasExited; }
        catch (ArgumentException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return true; }   // running, but not ours to inspect
    }

    /// <summary>A real window of the game (or of a process it started): visible, of a sensible size and not a console.</summary>
    private static bool HayVentana(int pid)
    {
        var familia = Familia(pid);
        var hay = false;
        EnumWindows((h, _) =>
        {
            GetWindowThreadProcessId(h, out var de);
            if (!familia.Contains((int)de) || !IsWindowVisible(h)) return true;
            if ((GetWindowLong(h, GwlExStyle) & WsExToolWindow) != 0) return true;
            if (DwmGetWindowAttribute(h, DwmwaCloaked, out var tapada, sizeof(int)) == 0 && tapada != 0) return true;
            var clase = new StringBuilder(64);
            GetClassName(h, clase, clase.Capacity);
            if (clase.ToString() is "ConsoleWindowClass" or "PseudoConsoleWindow") return true;
            // minimized counts: it did open, and the player put it away
            if (!IsIconic(h) && (!GetWindowRect(h, out var r) || r.Right - r.Left < 320 || r.Bottom - r.Top < 200)) return true;
            hay = true;
            return false;
        }, IntPtr.Zero);
        return hay;
    }

    private static HashSet<int> Familia(int pid)
    {
        var familia = new HashSet<int> { pid };
        var foto = CreateToolhelp32Snapshot(2 /* processes */, 0);
        if (foto == new IntPtr(-1)) return familia;
        try
        {
            var todos = new List<(int Id, int Padre)>();
            var e = new Entrada { Tamano = Marshal.SizeOf<Entrada>() };
            for (var hay = Process32First(foto, ref e); hay; hay = Process32Next(foto, ref e)) todos.Add((e.Id, e.Padre));
            for (var crecio = true; crecio;)
            {
                crecio = false;
                foreach (var (id, padre) in todos) if (familia.Contains(padre) && familia.Add(id)) crecio = true;
            }
        }
        finally { CloseHandle(foto); }
        return familia;
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        var h = new WindowInteropHelper(this).Handle;
        // never activated, not in Alt+Tab, and clicks go through to whatever is underneath
        SetWindowLong(h, GwlExStyle, GetWindowLong(h, GwlExStyle) | WsExNoActivate | WsExToolWindow | WsExTransparent);
    }

    private const int GwlExStyle = -20, WsExTransparent = 0x20, WsExToolWindow = 0x80, WsExNoActivate = 0x08000000, DwmwaCloaked = 14;

    private delegate bool PorVentana(IntPtr h, IntPtr l);
    [StructLayout(LayoutKind.Sequential)] private struct Rect { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Entrada
    {
        public int Tamano, Uso, Id;
        public IntPtr Heap;
        public int Modulo, Hilos, Padre, Prioridad, Banderas;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Exe;
    }

    [DllImport("user32.dll")] private static extern bool EnumWindows(PorVentana f, IntPtr l);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h, out Rect r);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr h, StringBuilder s, int max);
    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] private static extern int SetWindowLong(IntPtr h, int i, int v);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
    [DllImport("kernel32.dll")] private static extern IntPtr CreateToolhelp32Snapshot(uint f, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, EntryPoint = "Process32FirstW")] private static extern bool Process32First(IntPtr h, ref Entrada e);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, EntryPoint = "Process32NextW")] private static extern bool Process32Next(IntPtr h, ref Entrada e);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);
}
