using System.Text.RegularExpressions;

namespace Crownbit.App.Views.Novedades;

/// <summary>The minimal markdown of a novedad: -/* lists, 1. lists, *bold*, _italic_. Everything is text, never markup. Pure (no WPF).</summary>
public static class Markdown
{
    public sealed record Tramo(string Texto, bool Negrita = false, bool Cursiva = false);
    public enum Tipo { Parrafo, Vinetas, Numerada }
    public sealed record Bloque(Tipo Tipo, List<List<Tramo>> Lineas, bool Separado);

    private static readonly Regex Marcas = new(@"\*(\S(?:[^*\n]*\S)?)\*|(?<![\p{L}\p{N}_])_(\S(?:[^_\n]*\S)?)_(?![\p{L}\p{N}_])");
    private static readonly Regex Vineta = new(@"^\s*[-*]\s+(.*)$"), Numero = new(@"^\s*\d+\.\s+(.*)$");

    public static List<Tramo> EnLinea(string t)
    {
        var tramos = new List<Tramo>();
        var i = 0;
        foreach (Match m in Marcas.Matches(t))
        {
            if (m.Index > i) tramos.Add(new Tramo(t[i..m.Index]));
            tramos.Add(m.Groups[1].Success ? new Tramo(m.Groups[1].Value, Negrita: true) : new Tramo(m.Groups[2].Value, Cursiva: true));
            i = m.Index + m.Length;
        }
        if (i < t.Length) tramos.Add(new Tramo(t[i..]));
        return tramos;
    }

    public static List<Bloque> Leer(string texto)
    {
        var bloques = new List<Bloque>();
        Bloque? actual = null;
        var hueco = false;
        foreach (var linea in texto.Replace("\r", "").Split('\n'))
        {
            var ul = Vineta.Match(linea);
            var ol = Numero.Match(linea);
            if (!ul.Success && !ol.Success && string.IsNullOrWhiteSpace(linea)) { hueco |= bloques.Count > 0; actual = null; continue; }
            var tipo = ul.Success ? Tipo.Vinetas : ol.Success ? Tipo.Numerada : Tipo.Parrafo;
            if (actual?.Tipo != tipo) { bloques.Add(actual = new Bloque(tipo, [], hueco)); hueco = false; }
            actual.Lineas.Add(EnLinea(ul.Success ? ul.Groups[1].Value : ol.Success ? ol.Groups[1].Value : linea));
        }
        return bloques;
    }
}
