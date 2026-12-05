/**
 * Inscription restreinte (v48, audit B4) : un nouveau compte naît
 * `en_attente` et n'accède à rien tant qu'un admin ne l'a pas validé.
 *
 * La vraie garde est la RLS (politiques « compte validé requis ») ; ce module
 * ne décide que de la redirection d'interface faite par le middleware.
 */

export type StatutCompte = "en_attente" | "valide";

export const PAGE_COMPTE_EN_ATTENTE = "/compte-en-attente";

/** Chemins qu'un compte en attente peut encore ouvrir. */
const CHEMINS_AUTORISES_EN_ATTENTE = [
  PAGE_COMPTE_EN_ATTENTE,
  "/onboarding",
  "/legal",
  // Les routes API renvoient leurs propres erreurs (la RLS bloque les données) :
  // une redirection HTML y casserait les appels fetch.
  "/api/",
];

function commencePar(pathname: string, prefixe: string): boolean {
  if (prefixe.endsWith("/")) return pathname.startsWith(prefixe);
  return pathname === prefixe || pathname.startsWith(`${prefixe}/`);
}

export function compteEstValide(
  statut: StatutCompte | string | null | undefined,
  isAdmin = false,
): boolean {
  return isAdmin || statut === "valide";
}

/**
 * Où rediriger (ou null pour laisser passer) un utilisateur connecté qui a un
 * profil, selon le statut de son compte.
 */
export function redirectionStatutCompte(
  pathname: string,
  statut: StatutCompte | string | null | undefined,
  isAdmin = false,
): string | null {
  const surPageAttente = commencePar(pathname, PAGE_COMPTE_EN_ATTENTE);
  if (compteEstValide(statut, isAdmin)) {
    return surPageAttente ? "/dashboard" : null;
  }
  if (CHEMINS_AUTORISES_EN_ATTENTE.some((p) => commencePar(pathname, p))) {
    return null;
  }
  return PAGE_COMPTE_EN_ATTENTE;
}
