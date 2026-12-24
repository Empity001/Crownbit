# Le pone a un .exe su icono (el del Explorador, los accesos directos y «Aplicaciones»): cargo con la herramienta gnu no trae windres.
param([Parameter(Mandatory)][string]$Exe, [Parameter(Mandatory)][string]$Ico)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.ComponentModel; using System.IO; using System.Runtime.InteropServices;
public static class Icono {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr BeginUpdateResource(string f, bool quitar);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateResource(IntPtr h, IntPtr tipo, IntPtr nombre, ushort idioma, byte[] datos, uint n);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool EndUpdateResource(IntPtr h, bool descartar);
  public static void Poner(string exe, string ico) {
    byte[] b = File.ReadAllBytes(ico); int cuantos = BitConverter.ToUInt16(b, 4);
    var grupo = new MemoryStream(); grupo.Write(b, 0, 6);
    IntPtr h = BeginUpdateResource(exe, false); if (h == IntPtr.Zero) throw new Win32Exception();
    for (int i = 0; i < cuantos; i++) {
      int e = 6 + i * 16, n = BitConverter.ToInt32(b, e + 8), desde = BitConverter.ToInt32(b, e + 12);
      var img = new byte[n]; Array.Copy(b, desde, img, 0, n);
      if (!UpdateResource(h, (IntPtr)3, (IntPtr)(i + 1), 0, img, (uint)n)) throw new Win32Exception();
      grupo.Write(b, e, 12); grupo.Write(BitConverter.GetBytes((ushort)(i + 1)), 0, 2);
    }
    var g = grupo.ToArray();
    if (!UpdateResource(h, (IntPtr)14, (IntPtr)1, 0, g, (uint)g.Length) || !EndUpdateResource(h, false)) throw new Win32Exception();
  }
}
'@
[Icono]::Poner($Exe, $Ico)
