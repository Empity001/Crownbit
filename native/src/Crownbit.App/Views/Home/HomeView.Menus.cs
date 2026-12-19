using System.Windows;
using Crownbit.App.Services;
using EmpiLauncher.Ipc;

namespace Crownbit.App.Views.Home;

/// <summary>The Home's menus: the pixel dialog with one button per option (it already handles mouse, keys and pad).</summary>
public sealed partial class HomeView
{
    private Dialogo? _menuAbierto;

    private void Menu(string titulo, List<(string Texto, Action Hacer)> opciones, int foco = 0, (double, double, double)? ancla = null)
    {
        CerrarMenu();
        Sonido.Tocar("abrir");
        var d = new Dialogo(titulo) { Ancla = ancla };
        foreach (var (texto, hacer) in opciones)
        {
            var b = d.Boton(texto, () => { d.Cerrar(); hacer(); });
            b.HorizontalAlignment = HorizontalAlignment.Stretch;
            d.Agregar(b);
        }
        _menuAbierto = d;
        d.Mostrar(Math.Max(0, foco));
    }

    private static readonly (double, double, double) DesplegableVersion = (537, 884, 320);

    private void CerrarMenu() { _menuAbierto?.Cerrar(); _menuAbierto = null; }

    private void MenuVersion()
    {
        if (Enfocado is not { } p) return;
        if (p.Profiles?.List is { Count: > 1 } perfiles)
            Menu("Versión", perfiles.Select(v => ($"{v.Name} {v.Version}", (Action)(async () => { if (await ElegirAsync(p)) await L.ChooseProfileAsync(v.Id); }))).ToList(), perfiles.FindIndex(v => v.Id == Juega(p)), DesplegableVersion);
        else Menu("Versión", [(p.Version, () => { })], 0, DesplegableVersion);
    }

    private void MenuJuego(Modpack p) => Menu(p.Name,
    [
        ("Detalle", AbrirDetalle),
        ("Versión", MenuVersion),
        (Datos.Favoritos.Contains(p.Id) ? "Quitar favorito" : "Favorito", () => Favorito(p)),
        ("Carpeta de la instancia", () => Carpeta(p)),
        ("Verificar y reparar", () => _ = RepararAsync(p)),
    ]);
}
