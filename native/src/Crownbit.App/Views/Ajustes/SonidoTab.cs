using Crownbit.App.Services;

namespace Crownbit.App.Views.Ajustes;

/// <summary>T8. Mute + 5 volumes in steps of 10; the sample plays on confirm (the music is heard changing while it is edited).</summary>
internal sealed class SonidoTab : Tab
{
    internal override void Llenar(Hoja h)
    {
        h.Interruptor("Todo el sonido", Sonido.Activado ? "Activado" : "En silencio", Sonido.Activado, v => Sonido.Activado = v);
        foreach (var (clave, nombre, des, muestra) in new (string, string, string, string?)[]
        {
            ("general", "General", "Todo lo que suena", "ok"),
            ("musica", "Música", "La música del menú", null),
            ("interfaz", "Interfaz", "Foco, páginas, botones y ventanas", "ok"),
            ("juego", "Arranque y juego", "Abrir, cerrar y lanzar un juego", "carga-lista"),
            ("avisos", "Avisos", "Errores, avisos y descargas", "notificacion"),
        })
            h.Barra(nombre, des, 0, 100, 10, () => Sonido.Volumen(clave), v => Sonido.Volumen(clave, (int)v),
                () => { Sonido.Guardar(); if (muestra != null) Sonido.Tocar(muestra); }, v => $"{v:0} %");
    }
}
