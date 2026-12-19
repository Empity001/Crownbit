namespace Crownbit.App.Services;

/// <summary>The crash report the player is being shown: only exactly this is ever sent.</summary>
public sealed record ReportePendiente(string Texto, string? Codigo);
