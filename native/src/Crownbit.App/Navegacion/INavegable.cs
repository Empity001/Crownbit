namespace Crownbit.App.Navegacion;

public enum Direccion { Arriba, Abajo, Izquierda, Derecha }

/// <summary>The pad's other buttons (prototype mando.js, accion): X plays, Y favourite, LB/RB section, LT/RT page, Menú options of the card.
/// Vista (the window menu) is the window's own and never reaches a screen.</summary>
public enum Boton { X, Y, LB, RB, LT, RT, Menu }

/// <summary>
/// What every screen (and every overlay) answers to. Keyboard and controller arrive here the same way: MainWindow turns keys into these
/// calls, Services/Mando turns the pad into the same calls (T9). The active overlay gets them first, then the current screen.
/// Rules (diseno.md, T9): a ←/→ control only changes its value while Editando is true (A/Enter starts editing, A/Enter confirms,
/// B/Esc cancels and restores). B/Esc goes back one step, never straight to the Home.
/// </summary>
public interface INavegable
{
    /// <summary>Move the focus, or change the value of the control being edited.</summary>
    void Mover(Direccion direccion);

    /// <summary>A / Enter.</summary>
    void Aceptar();

    /// <summary>B / Esc: undo one step inside the screen (leave edit mode, close a menu, back to the section column). False = nothing left
    /// to undo here, so the Navegador goes back to the previous screen.</summary>
    bool Atras();

    /// <summary>True while a ←/→ control is being edited (the window then leaves ←/→ and Esc to the screen).</summary>
    bool Editando => false;

    /// <summary>X, Y, LB/RB, LT/RT, Menú. False = not used here.</summary>
    bool Boton(Boton boton) => false;

    /// <summary>True while a dialog of the screen's own is open (the music drops to half, Services/Sonido).</summary>
    bool Dialogo => false;

    /// <summary>True while the focused control has to be held 1 s to act (prototype data-mantener: Cerrar, Salir).</summary>
    bool Mantener => false;

    /// <summary>The pad's help bar for what is focused now (mando.js lista): keys ("A", "B", "X", "Y", "LB RB", "LT RT", "Menu", "Vista",
    /// "RS", "Cruceta"; "Mantén|A" puts a word before them) and what they do, most important first. Null: A Elegir, B Volver.</summary>
    IReadOnlyList<(string Teclas, string Texto)>? Ayudas => null;

    /// <summary>The screen became visible / was hidden: start and stop timers, polling and sounds here, never in the constructor.</summary>
    void AlEntrar() { }
    void AlSalir() { }
}
