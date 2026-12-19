using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace Crownbit.App.Views.Ajustes;

/// <summary>The prototype's purple row: stepped corners, a light top edge and a shadow below.</summary>
internal sealed class Muesca : Border
{
    public static readonly Brush Cara = Ui.Hex("#756484"), Activo = Ui.Hex("#4A3550");
    private static readonly Brush Luz = Ui.Hex("#D6CAE3"), Sombra = Ui.Hex("#51415F");

    protected override void OnRender(DrawingContext dc)
    {
        base.OnRender(dc);
        dc.DrawRectangle(Luz, null, new Rect(0, 0, ActualWidth, 2));
        dc.DrawRectangle(Sombra, null, new Rect(0, Math.Max(0, ActualHeight - 3), ActualWidth, 3));
    }

    protected override void OnRenderSizeChanged(SizeChangedInfo s)
    {
        base.OnRenderSizeChanged(s);
        double w = ActualWidth, h = ActualHeight, q = 3;
        if (w < 4 * q || h < 4 * q) return;
        Point[] p = [new(q * 2, 0), new(w - q * 2, 0), new(w - q * 2, q), new(w - q, q), new(w - q, q * 2), new(w, q * 2), new(w, h - q * 2), new(w - q, h - q * 2), new(w - q, h - q), new(w - q * 2, h - q), new(w - q * 2, h), new(q * 2, h), new(q * 2, h - q), new(q, h - q), new(q, h - q * 2), new(0, h - q * 2), new(0, q * 2), new(q, q * 2), new(q, q), new(q * 2, q)];
        var g = new StreamGeometry();
        using (var c = g.Open()) { c.BeginFigure(p[0], true, true); c.PolyLineTo(p[1..], false, false); }
        g.Freeze();
        Clip = g;
    }
}
