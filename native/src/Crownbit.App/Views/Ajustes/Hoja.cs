using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Crownbit.App.Services;

namespace Crownbit.App.Views.Ajustes;

/// <summary>One section of Ajustes: it fills a sheet with rows, and is filled again whenever its data changes.</summary>
internal abstract class Tab
{
    internal Action Repintar = () => { };
    /// <summary>The section was opened (or the modpack changed): ask the engine for what it shows.</summary>
    internal virtual Task CargarAsync() => Task.CompletedTask;
    internal abstract void Llenar(Hoja h);
}

/// <summary>One row the cursor can stop on. Cambiar makes it a ←/→ control: nothing moves until A/Enter starts editing it.</summary>
internal sealed class Fila
{
    public required string Clave;
    public required Border Caja;
    public Action? Pulsar;
    public Action<int>? Cambiar;
    /// <summary>Called when editing starts; returns how to put the old value back.</summary>
    public Func<Action>? Copiar;
    public Action? Confirmar;
    public TextBox? Texto;
}

internal sealed class Hoja(AjustesView vista)
{
    public readonly StackPanel Panel = new();
    public readonly List<Fila> Filas = [];

    public static Brush Pincel(string clave) => (Brush)Application.Current.FindResource(clave);

    public static TextBlock Letra(string texto, double talla = 14, string color = "Blanco") => new()
    {
        Text = texto, FontSize = talla, Foreground = Pincel(color), TextWrapping = TextWrapping.Wrap,
        FontFamily = (FontFamily)Application.Current.FindResource("FuenteTexto"), VerticalAlignment = VerticalAlignment.Center,
    };

    public static Border Caja(UIElement hijo) => new Muesca
    {
        Child = hijo, Padding = new Thickness(8, 3, 8, 3), Margin = new Thickness(0, 0, 0, 7), MinHeight = 40,
        BorderThickness = new Thickness(2), BorderBrush = Brushes.Transparent, Background = Muesca.Cara, Cursor = Cursors.Hand,
    };

    private static readonly Brush Raya = Ui.Hex("#22FFFFFF"), Nada = Brushes.Transparent;

    /// <summary>The prototype's plain row: no box, a hairline under it.</summary>
    public static Border Plana(UIElement hijo) => new()
    {
        Child = new Border { Child = hijo, Padding = new Thickness(4, 4, 4, 4), BorderThickness = new Thickness(0, 0, 0, 1), BorderBrush = Raya },
        MinHeight = 36, BorderThickness = new Thickness(2), BorderBrush = Nada, Background = Nada, Cursor = Cursors.Hand,
    };

    /// <summary>Pixel switch, pink when on.</summary>
    private static UIElement Llave(bool si)
    {
        var bola = new Border { Width = 14, Height = 12, Background = Pincel("Blanco"), HorizontalAlignment = si ? HorizontalAlignment.Right : HorizontalAlignment.Left, Margin = new Thickness(3, 0, 3, 0) };
        return new Muesca { Width = 36, Height = 18, Background = Ui.Hex(si ? "#D93A9C" : "#5A4E66"), Child = bola, VerticalAlignment = VerticalAlignment.Center };
    }

    /// <summary>The small purple button at the right of a row.</summary>
    private static UIElement Botoncito(string texto) =>
        new Muesca { Background = Muesca.Cara, Padding = new Thickness(12, 3, 12, 5), VerticalAlignment = VerticalAlignment.Center, Child = Letra(texto, 11) };

    /// <summary>One tag per modpack; picking it loads that modpack's settings.</summary>
    public void FichasPacks()
    {
        var l = Launcher.Instance;
        var todos = l.Distro?.Servers.Where(s => s.ProfileOf == null).ToList() ?? [];
        Fichas(todos.Select(s => (s.Id, s.Name)), l.HostId, async id => { Sonido.Tocar("foco"); await l.SelectAsync(id); vista.Cargar(); });
    }

    /// <summary>The modpack tags on top of Juego, Java and Mods.</summary>
    public void Fichas(IEnumerable<(string Id, string Nombre)> packs, string? elegido, Action<string> elegir)
    {
        var fila = new WrapPanel { Margin = new Thickness(4, 0, 0, 8) };
        foreach (var (id, nombre) in packs)
        {
            var ficha = new Muesca { Background = Muesca.Cara, Padding = new Thickness(10, 2, 10, 4), Margin = new Thickness(0, 0, 6, 0), BorderThickness = new Thickness(2), BorderBrush = id == elegido ? Pincel("Rosa") : Nada, Child = Letra(nombre, 11), Cursor = Cursors.Hand };
            ficha.MouseLeftButtonUp += (_, _) => elegir(id);
            fila.Children.Add(ficha);
        }
        Panel.Children.Add(fila);
    }

    /// <summary>Puts the last row back in its purple box.</summary>
    public void Encajar()
    {
        var f = Filas[^1];
        var dentro = ((Border)f.Caja.Child).Child;
        ((Border)f.Caja.Child).Child = null;
        var caja = Caja(dentro);
        caja.MouseLeftButtonUp += (_, _) => vista.Clic(f);
        var sitio = Panel.Children.IndexOf(f.Caja);
        Panel.Children.RemoveAt(sitio);
        Panel.Children.Insert(sitio, caja);
        f.Caja = caja;
    }

    public void Nota(string texto) => Panel.Children.Add(new Border { Child = Letra(texto, 13, "Txt2"), Padding = new Thickness(4, 6, 4, 10) });

    private Fila Nueva(string clave, string rotulo, string? des, UIElement? derecha)
    {
        var izq = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        izq.Children.Add(Letra(rotulo));
        if (!string.IsNullOrEmpty(des)) izq.Children.Add(Letra(des, 12, "Txt2"));
        var dentro = new DockPanel();
        if (derecha != null) { DockPanel.SetDock(derecha, Dock.Right); dentro.Children.Add(derecha); }
        dentro.Children.Add(izq);
        var f = new Fila { Clave = clave, Caja = Plana(dentro) };
        f.Caja.MouseLeftButtonUp += (_, _) => vista.Clic(f);
        Filas.Add(f);
        Panel.Children.Add(f.Caja);
        return f;
    }

    public void Boton(string rotulo, string? des, string boton, Action pulsar, string? clave = null) =>
        Nueva(clave ?? rotulo, rotulo, des, boton.Length == 0 ? null : Botoncito(boton)).Pulsar = pulsar;

    public void Interruptor(string rotulo, string? des, bool valor, Action<bool> poner, string? clave = null) =>
        Nueva(clave ?? rotulo, rotulo, des, Llave(valor)).Pulsar = () => { Sonido.Tocar(valor ? "interruptor-off" : "interruptor-on"); poner(!valor); vista.Pintar(); };

    /// <summary>A segmented slider of values min..max in steps of paso.</summary>
    public void Barra(string rotulo, string? des, double min, double max, double paso, Func<double> leer, Action<double> poner, Action fin, Func<double, string> texto)
    {
        var n = Math.Max(1, (int)Math.Round((max - min) / paso));
        var segs = new StackPanel { Orientation = Orientation.Horizontal, Background = Brushes.Transparent, VerticalAlignment = VerticalAlignment.Center };
        var ancho = Math.Clamp(320 / n / 4 * 4, 8, 24);
        for (var i = 0; i < n; i++) segs.Children.Add(new Border { Width = ancho - 4, Height = 24, Margin = new Thickness(0, 0, 4, 0) });
        var valor = Letra("", 13);
        valor.MinWidth = 64; valor.TextAlignment = TextAlignment.Right;
        void Ver()
        {
            for (var i = 0; i < n; i++) ((Border)segs.Children[i]).Background = Pincel(i < Math.Round((leer() - min) / paso) ? "Rosa" : "BotonSombra");
            valor.Text = texto(leer());
        }
        void Poner(double v)
        {
            v = Math.Clamp(min + Math.Round((v - min) / paso) * paso, min, max);
            if (v == leer()) return;
            poner(v); Ver(); Sonido.Tocar("foco");
        }
        Ver();
        var der = new StackPanel { Orientation = Orientation.Horizontal };
        der.Children.Add(segs); der.Children.Add(valor);
        var f = Nueva(rotulo, rotulo, des, der);
        f.Cambiar = d => Poner(leer() + d * paso);
        f.Copiar = () => { var antes = leer(); return () => { poner(antes); Ver(); }; };
        f.Confirmar = fin;
        segs.MouseLeftButtonUp += (_, e) =>   // the mouse says the value itself: no second step
        {
            e.Handled = true;
            vista.Cancelar();
            Poner(min + Math.Ceiling(e.GetPosition(segs).X / ancho) * paso);
            fin();
        };
    }

    /// <summary>A list that opens under its row, one line per option.</summary>
    public void Lista(string rotulo, string actual, IEnumerable<(string Id, string Texto)> opciones, Action<string> elegir)
    {
        var abierta = vista.Abierta == rotulo;
        Boton(rotulo, null, actual + (abierta ? "  ▲" : "  ▼"), () => vista.Abrir(abierta ? null : rotulo, rotulo));
        if (!abierta) return;
        foreach (var (id, texto) in opciones)
        {
            Boton(texto, null, "", () => { vista.Abrir(null, rotulo); elegir(id); }, "op:" + id);
            Filas[^1].Caja.Margin = new Thickness(24, 0, 0, 2);
            Filas[^1].Caja.MinHeight = 36;
        }
    }

    /// <summary>A text box row. A/Enter types, Enter keeps it, Esc puts the old text back.</summary>
    public void Campo(string rotulo, TextBox caja, Action fin)
    {
        caja.Width = 360;
        caja.Background = Ui.Hex("#211C29"); caja.Foreground = Pincel("Blanco"); caja.CaretBrush = Pincel("Blanco"); caja.BorderBrush = Ui.Hex("#9F87AA"); caja.BorderThickness = new Thickness(2); caja.Padding = new Thickness(6, 3, 6, 3);
        var f = Nueva(rotulo, rotulo, null, caja);
        f.Texto = caja;
        f.Copiar = () => { var antes = caja.Text; return () => caja.Text = antes; };
        f.Confirmar = fin;
        caja.PreviewMouseLeftButtonDown += (_, _) => vista.Clic(f);
    }
}
