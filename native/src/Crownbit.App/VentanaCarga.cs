using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Crownbit.App;

/// <summary>What the player sees from the click until the launcher is ready: the crown and "Cargando modpacks…".</summary>
internal sealed class VentanaCarga : Window
{
    public VentanaCarga()
    {
        Title = "Crownbit";
        Width = 360; Height = 220;
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; Topmost = true; ShowInTaskbar = false;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Background = new SolidColorBrush(Color.FromRgb(0x22, 0x1F, 0x29));
        var dpi = VisualTreeHelper.GetDpi(this).DpiScaleX;
        var corona = new Image { Source = new BitmapImage(new Uri("pack://application:,,,/Assets/Marca/corona-blanca-48.png")), Width = 96 / dpi, Height = 96 / dpi, SnapsToDevicePixels = true };
        RenderOptions.SetBitmapScalingMode(corona, BitmapScalingMode.NearestNeighbor);   // pixel art: whole multiples only
        var texto = new TextBlock { Text = "Cargando modpacks…", Foreground = new SolidColorBrush(Color.FromRgb(0xF7, 0xF3, 0xF5)), FontSize = 16, Margin = new Thickness(0, 20, 0, 0), HorizontalAlignment = HorizontalAlignment.Center };
        var pila = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        pila.Children.Add(corona); pila.Children.Add(texto);
        Content = new Border { BorderBrush = new SolidColorBrush(Color.FromRgb(0xD6, 0x3D, 0x9E)), BorderThickness = new Thickness(3), Child = pila };
    }
}
