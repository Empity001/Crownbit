using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Services;

/// <summary>
/// T8, with what WPF already has (MediaPlayer streams from disk; NAudio is not restored). Volume = General × category. Without focus
/// nothing sounds; the music comes in from zero (no "BUM"), drops to 50 % where there is reading and to 20 % in a global maintenance.
/// </summary>
public static class Sonido
{
    private const double MusicaBase = 0.35;
    private static readonly string Carpeta = Path.Combine(AppContext.BaseDirectory, "Assets", "Sonidos");
    private static readonly string Archivo = Path.Combine(
        Environment.GetEnvironmentVariable("EMPI_USER_DATA") is { Length: > 0 } s && s != "shared" ? s
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EmpiLauncher.Native"), "sonido.json");

    private sealed class Ajustes
    {
        public bool Activado { get; set; } = true;
        public Dictionary<string, int> Volumen { get; set; } = new();
    }

    private static readonly Dictionary<string, int> Fabrica = new() { ["general"] = 60, ["musica"] = 40, ["interfaz"] = 40, ["juego"] = 60, ["avisos"] = 60 };
    private static readonly Ajustes _a = Leer();
    private static readonly HashSet<MediaPlayer> _sonando = [];
    private static MediaPlayer? _musica;
    private static DispatcherTimer? _reloj;
    private static DateTime _musicaDesde;
    private static bool _foco = true, _tocando;

    private static Ajustes Leer()
    {
        try { return JsonSerializer.Deserialize<Ajustes>(File.ReadAllText(Archivo)) ?? new(); }
        catch (Exception) { return new(); }
    }

    public static void Guardar()
    {
        try { Directory.CreateDirectory(Path.GetDirectoryName(Archivo)!); File.WriteAllText(Archivo, JsonSerializer.Serialize(_a)); }
        catch (Exception ex) { App.Log("sonido", ex); }
    }

    public static bool Activado
    {
        get => _a.Activado;
        set { _a.Activado = value; if (!value) Callar(); Guardar(); }
    }

    public static int Volumen(string categoria) => Math.Clamp(_a.Volumen.GetValueOrDefault(categoria, Fabrica[categoria]), 0, 100);
    public static void Volumen(string categoria, int valor) => _a.Volumen[categoria] = valor;
    private static double Ganancia(string categoria) => Volumen("general") / 100.0 * Volumen(categoria) / 100.0;

    private static string Categoria(string nombre) => nombre switch
    {
        "arranque" or "apagar" or "lanzar" or "carga-lista" => "juego",
        "error" or "bloqueado" or "aviso" or "notificacion" or "descarga-lista" => "avisos",
        _ => "interfaz",
    };

    /// <summary>One effect, by its file name without ".wav".</summary>
    public static void Tocar(string nombre)
    {
        if (!_a.Activado || !_foco) return;
        var m = new MediaPlayer { Volume = Ganancia(Categoria(nombre)) };
        m.MediaEnded += (_, _) => { m.Close(); _sonando.Remove(m); };
        m.MediaFailed += (_, e) => { App.Log("sonido " + nombre, e.ErrorException); _sonando.Remove(m); };
        _sonando.Add(m);
        m.Open(new Uri(Path.Combine(Carpeta, nombre + ".wav")));
        m.Play();
    }

    private static void Callar()
    {
        foreach (var m in _sonando) m.Close();
        _sonando.Clear();
    }

    public static void Iniciar()
    {
        if (_musica != null) return;
        _musica = new MediaPlayer { Volume = 0 };
        // ponytail: MediaPlayer loops with a short gap; a gapless loop needs a mixer of our own (or NAudio)
        _musica.MediaEnded += (_, _) => { _musica.Position = TimeSpan.Zero; _musica.Play(); };
        _musica.MediaFailed += (_, e) => App.Log("musica", e.ErrorException);
        _musica.Open(new Uri(Path.Combine(Carpeta, "musica-menu.wav")));
        _musicaDesde = DateTime.UtcNow.AddSeconds(_a.Activado && _foco ? 3.5 : 0);   // never on top of the start-up sound
        Tocar("arranque");
        _reloj = new DispatcherTimer(TimeSpan.FromMilliseconds(40), DispatcherPriority.Background, (_, _) => Rampa(), Application.Current.Dispatcher);
    }

    /// <summary>Takes the music towards where it belongs now, a little each tick.</summary>
    private static void Rampa()
    {
        if (_musica == null || DateTime.UtcNow < _musicaDesde) return;
        var meta = _a.Activado && _foco ? MusicaBase * Ganancia("musica") * Atenuacion() : 0;
        if (!_tocando)
        {
            if (meta <= 0) return;
            _musica.Volume = 0; _musica.Play(); _tocando = true;
            return;
        }
        var paso = MusicaBase * 0.012;
        var v = _musica.Volume;
        _musica.Volume = meta > v ? Math.Min(meta, v + paso) : Math.Max(meta, v - paso * 3);
        if (meta <= 0 && _musica.Volume <= 0) { _musica.Pause(); _tocando = false; }   // resumes at the same point
    }

    private static double Atenuacion()
    {
        // the window menu (Vista) is not a dialog: whatever is under it decides
        var activo = (Navegador.Ventana != null ? null : Navegador.Activo) ?? Navegador.Escena;
        var nombre = activo?.GetType().Name;
        if (nombre == "MantenimientoGlobalView" || Navegador.Capa is Views.MantenimientoGlobal.MantenimientoGlobalView) return 0.2;
        var capa = nombre is not (null or "HomeView" or "NovedadesView" or "AjustesView" or "LoginView");
        return capa || activo?.Dialogo == true || Navegador.Actual == Views.Pantalla.Novedades ? 0.5 : 1;
    }

    public static void Foco(bool activo)
    {
        _foco = activo;
        if (!activo) Callar();
    }

    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr ventana, int modo);

    /// <summary>
    /// Only the shutdown sound. The process ends as soon as the window closes, so: hide the window and play it to the end, on this thread
    /// (SoundPlayer has no volume: the 16-bit samples are scaled first).
    /// </summary>
    public static void Apagar()
    {
        _reloj?.Stop();
        _musica?.Close();
        Callar();
        var g = Ganancia("juego");
        if (!_a.Activado || !_foco || g <= 0) return;
        try
        {
            var wav = File.ReadAllBytes(Path.Combine(Carpeta, "apagar.wav"));
            for (var i = 44; i + 1 < wav.Length; i += 2)   // canonical 44-byte header
                BitConverter.TryWriteBytes(wav.AsSpan(i), (short)(BitConverter.ToInt16(wav, i) * g));
            if (Application.Current.MainWindow is { } w) ShowWindow(new WindowInteropHelper(w).Handle, 0);
            using var p = new SoundPlayer(new MemoryStream(wav));
            p.PlaySync();
        }
        catch (Exception ex) { App.Log("sonido apagar", ex); }
    }
}
