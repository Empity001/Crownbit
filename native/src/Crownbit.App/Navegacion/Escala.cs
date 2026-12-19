using System.Windows;

namespace Crownbit.App.Navegacion;

/// <summary>
/// Integer pixel-art scale (memory "sin decimales"): P = screen pixels per art pixel, always a whole number. The art is drawn for a
/// 320×180 grid, so 1280×720 gives P=4 (the prototype's --p), 1920×1080 gives 6, 2560×1440 gives 8. Views size their art as
/// multiples of P and listen to Cambio; the resource "P" (double) is there for XAML bindings.
/// </summary>
public static class Escala
{
    public const int AnchoBase = 320, AltoBase = 180;
    public static int P { get; private set; } = 4;
    public static event Action<int>? Cambio;

    internal static void Medir(double ancho, double alto)
    {
        var p = Math.Max(1, (int)Math.Min(ancho / AnchoBase, alto / AltoBase));
        if (p == P) return;
        P = p;
        Application.Current.Resources["P"] = (double)p;
        Cambio?.Invoke(p);
    }

    /// <summary>n art pixels in screen pixels.</summary>
    public static double Px(int n) => n * P;
}
