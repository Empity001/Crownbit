using System.Globalization;
using System.IO;
using System.Windows.Media.Imaging;

namespace Crownbit.App.Services;

/// <summary>
/// The captures of each modpack (instances\&lt;id&gt;\screenshots\*.png), read where they are: nothing is moved or copied.
/// The page only ever names a modpack and a file; every path is built and checked here.
/// </summary>
internal static class Galeria
{
    public sealed record Captura(string N, long V, DateTime T);

    private static string Carpeta(string instancias, string id) => Path.Combine(instancias, id, "screenshots");

    /// <summary>The full path of one capture, or null if the name is not a plain .png file inside that modpack's screenshots folder.</summary>
    public static string? Resolver(string instancias, string id, string nombre)
    {
        static bool Simple(string s) => s.Length > 0 && s is not ("." or "..") && s.IndexOfAny(Path.GetInvalidFileNameChars()) < 0;
        if (!Simple(id) || !Simple(nombre) || !nombre.EndsWith(".png", StringComparison.OrdinalIgnoreCase)) return null;
        var dentro = Path.GetFullPath(Carpeta(instancias, id)) + Path.DirectorySeparatorChar;
        var ruta = Path.GetFullPath(dentro + nombre);
        if (!ruta.StartsWith(dentro, StringComparison.OrdinalIgnoreCase)) return null;
        var f = new FileInfo(ruta);
        return f.Exists && f.LinkTarget is null ? ruta : null;   // a link could point anywhere
    }

    /// <summary>Newest first. The date is the one Minecraft puts in the name (a copy changes the file's own date), else the file's.</summary>
    public static List<Captura> Listar(string instancias, string id)
    {
        var dir = new DirectoryInfo(Carpeta(instancias, id));
        if (!dir.Exists) return [];
        return dir.EnumerateFiles("*.png")
            .Where(f => f.LinkTarget is null && f.Extension.Equals(".png", StringComparison.OrdinalIgnoreCase))
            .Select(f => new Captura(f.Name, f.LastWriteTimeUtc.Ticks, Fecha(f)))
            .OrderByDescending(c => c.T).ThenByDescending(c => c.N, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static DateTime Fecha(FileInfo f) =>
        f.Name.Length >= 19 && DateTime.TryParseExact(f.Name[..19], "yyyy-MM-dd_HH.mm.ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t) ? t : f.LastWriteTime;

    private static BitmapImage Leer(string ruta, int ancho)
    {
        using var s = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var b = new BitmapImage();
        b.BeginInit();
        b.CacheOption = BitmapCacheOption.OnLoad;
        if (ancho > 0) b.DecodePixelWidth = ancho;
        b.StreamSource = s;
        b.EndInit();
        b.Freeze();
        return b;
    }

    /// <summary>A small JPEG for the grid: the full PNG is never sent there.</summary>
    public static byte[] Miniatura(string ruta)
    {
        var codificador = new JpegBitmapEncoder { QualityLevel = 85 };
        codificador.Frames.Add(BitmapFrame.Create(Leer(ruta, 384)));
        using var salida = new MemoryStream();
        codificador.Save(salida);
        return salida.ToArray();
    }

    public static BitmapSource Imagen(string ruta) => Leer(ruta, 0);

    /// <summary>To the Recycle Bin, never for good.</summary>
    public static void APapelera(string ruta) => Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(ruta,
        Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
}
