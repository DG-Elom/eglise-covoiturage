export function displayName(
  prenom?: string | null,
  nom?: string | null,
): string {
  const parts = [prenom, nom]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
  return parts.join(" ") || "Membre";
}
