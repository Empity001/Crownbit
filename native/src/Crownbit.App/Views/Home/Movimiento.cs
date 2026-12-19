using System.Windows;
using System.Windows.Media.Animation;

namespace Crownbit.App.Views.Home;

/// <summary>The prototype's curves (app.css --e-*) and the row's spring (app.js colocarFila: k 260, c 30), as WPF easings.</summary>
internal static class Movimiento
{
    public static readonly IEasingFunction Llega = new Bezier(.16, 1, .3, 1), Sale = new Bezier(.23, 1, .32, 1),
        Cajon = new Bezier(.32, .72, 0, 1), Foco = new Bezier(.2, .8, .2, 1);

    /// <summary>A one-shot animation (FillBehavior.Stop leaves the property's own value, already the destination).</summary>
    public static DoubleAnimation Anim(double desde, double hasta, double ms, IEasingFunction? curva = null, double retraso = 0) =>
        new(desde, hasta, TimeSpan.FromMilliseconds(ms)) { EasingFunction = curva, BeginTime = TimeSpan.FromMilliseconds(retraso), FillBehavior = FillBehavior.Stop };

    /// <summary>CSS steps(n, end): n jumps, the last one at the end.</summary>
    public static DoubleAnimationUsingKeyFrames Pasos(double desde, double hasta, int n, double ms, double retraso = 0)
    {
        var a = new DoubleAnimationUsingKeyFrames { BeginTime = TimeSpan.FromMilliseconds(retraso) };
        a.KeyFrames.Add(new DiscreteDoubleKeyFrame(desde, KeyTime.FromTimeSpan(TimeSpan.Zero)));
        for (var i = 1; i <= n; i++)
            a.KeyFrames.Add(new DiscreteDoubleKeyFrame(Math.Round(desde + (hasta - desde) * i / n), KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(ms * i / n))));
        return a;
    }

    /// <summary>Fades in and rises from dy (the prototype's entrance of rows and panels).</summary>
    public static void Entrar(UIElement e, double ms, double retraso, double dy = 8)
    {
        var t = new System.Windows.Media.TranslateTransform();
        e.RenderTransform = t;
        e.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(ms)) { BeginTime = TimeSpan.FromMilliseconds(retraso), EasingFunction = Llega });
        if (dy != 0) t.BeginAnimation(System.Windows.Media.TranslateTransform.YProperty, Anim(Pieza.S(dy), 0, ms, Llega, retraso));
        if (retraso > 0) e.Opacity = 0;
    }
}

/// <summary>CSS cubic-bezier(x1, y1, x2, y2).</summary>
internal sealed class Bezier : EasingFunctionBase
{
    private readonly double x1, y1, x2, y2;
    public Bezier() : this(.25, .1, .25, 1) { }
    public Bezier(double x1, double y1, double x2, double y2) { (this.x1, this.y1, this.x2, this.y2) = (x1, y1, x2, y2); EasingMode = EasingMode.EaseIn; }
    protected override Freezable CreateInstanceCore() => new Bezier(x1, y1, x2, y2);
    protected override double EaseInCore(double t)
    {
        static double B(double a, double b, double u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
        double lo = 0, hi = 1, u = t;
        for (var i = 0; i < 24; i++) { u = (lo + hi) / 2; if (B(x1, x2, u) < t) lo = u; else hi = u; }
        return B(y1, y2, u);
    }
}

/// <summary>The row's spring: x'' = −260·x − 30·x' from rest, normalised to the time it takes to settle (about 0.46 s).</summary>
internal sealed class Resorte : EasingFunctionBase
{
    public const double Duracion = 460;
    public Resorte() => EasingMode = EasingMode.EaseIn;
    protected override Freezable CreateInstanceCore() => new Resorte();
    protected override double EaseInCore(double t)
    {
        const double w0 = 16.1245, z = 30 / (2 * w0), wd = 5.9196;   // √260, ζ, ω0·√(1−ζ²)
        var s = t * Duracion / 1000;
        return t >= 1 ? 1 : 1 - Math.Exp(-z * w0 * s) * (Math.Cos(wd * s) + z * w0 / wd * Math.Sin(wd * s));
    }
}
