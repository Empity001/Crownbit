using Crownbit.App.Navegacion;
using Crownbit.App.Services;

namespace Crownbit.App.Views.Ajustes;

/// <summary>Saved accounts: pick one, add one (the sign-in screen), sign out.</summary>
internal sealed class CuentaTab : Tab
{
    private static void Corto(Hoja h)
    {
        h.Encajar();
        var caja = h.Filas[^1].Caja;
        caja.HorizontalAlignment = System.Windows.HorizontalAlignment.Left;
        caja.MinWidth = 150;
    }

    internal override void Llenar(Hoja h)
    {
        var l = Launcher.Instance;
        var cuentas = l.Config?.Accounts.Accounts ?? [];
        if (cuentas.Count == 0) h.Nota("No hay ninguna cuenta. Añade una para jugar.");
        foreach (var c in cuentas)
        {
            h.Boton(c.DisplayName, c.Type == "microsoft" ? "Cuenta de Microsoft" : "Sin cuenta de Microsoft",
                c.Uuid == l.Account?.Uuid ? "SELECCIONADA" : "Usar", () => _ = l.UseAccountAsync(c.Uuid), c.Uuid);
            h.Encajar();
            // la cabeza de la skin, como en el prototipo
            var cabeza = (System.Windows.FrameworkElement?)Views.Home.HomeView.CaraCuenta(c.Skin?.Head) ?? Views.Home.Pieza.Cara(c.DisplayName, 4);
            cabeza.LayoutTransform = new System.Windows.Media.ScaleTransform(28 / cabeza.Width, 28 / cabeza.Width);
            cabeza.Margin = new System.Windows.Thickness(0, 0, 10, 0);
            var fila = (System.Windows.Controls.DockPanel)h.Filas[^1].Caja.Child;
            System.Windows.Controls.DockPanel.SetDock(cabeza, System.Windows.Controls.Dock.Left);
            fila.Children.Insert(fila.Children.Count - 1, cabeza);
        }
        h.Boton("Añadir cuenta", null, "", () => Navegador.Ir(Pantalla.Login));
        Corto(h);
        if (l.Account != null)
            h.Boton("Cerrar sesión", "La cuenta queda guardada", "", async () => { if (await l.SignOutAsync()) Navegador.Ir(Pantalla.Login); });
        if (l.Account != null) Corto(h);
    }
}
