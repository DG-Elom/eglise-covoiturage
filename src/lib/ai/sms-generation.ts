// gemini-3.1-flash-lite-preview a été arrêté le 25 mai 2026.
// Le successeur GA officiel est gemini-3.1-flash-lite.
export const DEFAULT_GEMINI_SMS_MODEL = "gemini-3.1-flash-lite";

export function resolveGeminiSmsModel(): string {
  const fromEnv = process.env.GEMINI_SMS_MODEL?.trim();
  return fromEnv || DEFAULT_GEMINI_SMS_MODEL;
}

/** Message affiché à l'admin (le toast lit `error`). Ne jamais y renvoyer le détail brut du fournisseur. */
export function smsGenerationUserError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);

  if (/GEMINI_API_KEY manquant/i.test(msg)) {
    return "La génération IA n'est pas configurée (clé API manquante). Contacte le responsable technique.";
  }
  if (/API[_ ]?KEY_INVALID|invalid api key|PERMISSION_DENIED|UNAUTHENTICATED|401|403/i.test(msg)) {
    return "La clé API IA est invalide ou expirée. Contacte le responsable technique.";
  }
  if (/RESOURCE_EXHAUSTED|quota|rate.?limit|429/i.test(msg)) {
    return "Quota IA atteint. Réessaie dans quelques minutes.";
  }
  if (/NOT_FOUND|is not found|not found for|404|model.+not (found|supported|available)|no longer available/i.test(msg)) {
    return "Le modèle IA n'est plus disponible. Réessaie plus tard ou contacte le responsable technique.";
  }
  if (/timeout|ETIMEDOUT|timed out|aborted|deadline/i.test(msg)) {
    return "La génération a pris trop de temps. Réessaie.";
  }
  if (/Reponse IA vide/i.test(msg)) {
    return "L'IA n'a pas renvoyé de texte. Réessaie, ou rédige le message à la main.";
  }
  return "La génération du SMS a échoué. Réessaie, ou rédige le message à la main.";
}
