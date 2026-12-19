using System.Windows;
using System.Windows.Controls;
using Crownbit.App.Navegacion;

namespace Crownbit.App.Views;

/// <summary>Every screen there is. Already wired for T3, T5-T7: a batch replaces its own class and never touches this file.</summary>
public enum Pantalla { Home, Novedades, Ajustes, Login, Todos }

public static class Pantallas
{
    public static FrameworkElement Crear(Pantalla p) => p switch
    {
        Pantalla.Home => new Home.HomeView(),
        Pantalla.Novedades => new Novedades.NovedadesView(),
        Pantalla.Ajustes => new Ajustes.AjustesView(),
        Pantalla.Login => new Login.LoginView(),
        Pantalla.Todos => new Home.HomeView.TodosView(),
        _ => throw new ArgumentOutOfRangeException(nameof(p)),
    };
}

/// <summary>A placeholder screen: its name in the middle and B going back. Each batch drops this base class for its own content.</summary>
public abstract class Hueco : UserControl, INavegable
{
    protected Hueco(string nombre)
    {
        Focusable = false;
        Content = new TextBlock
        {
            Text = nombre,
            Style = (Style)Application.Current.FindResource("Titulo"),
            FontSize = 48,
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center,
            Opacity = 0.5,
        };
    }

    public virtual void Mover(Direccion direccion) { }
    public virtual void Aceptar() { }
    public virtual bool Atras() => false;
}
