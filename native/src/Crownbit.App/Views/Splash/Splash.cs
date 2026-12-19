using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Views.Splash;

/// <summary>The crown on black while the engine starts. The crown (48 px art) is drawn at a whole multiple of itself.</summary>
public sealed class Splash : Grid
{
    private readonly Image _corona;

    public Splash()
    {
        Background = (Brush)Application.Current.FindResource("Negro");
        _corona = new Image
        {
            Source = new BitmapImage(new Uri("pack://application:,,,/Assets/Marca/corona-blanca-48.png")),
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center,
        };
        RenderOptions.SetBitmapScalingMode(_corona, BitmapScalingMode.NearestNeighbor);
        Children.Add(_corona);
        Tamano(Escala.P);
        Escala.Cambio += Tamano;
    }

    private void Tamano(int p) => _corona.Width = _corona.Height = 48 * Math.Max(1, p / 2);

    /// <summary>Fades out and removes itself from its parent.</summary>
    public void Quitar()
    {
        Escala.Cambio -= Tamano;
        var fade = new DoubleAnimation(0, TimeSpan.FromMilliseconds(220));
        fade.Completed += (_, _) => (Parent as Panel)?.Children.Remove(this);
        BeginAnimation(OpacityProperty, fade);
    }
}
