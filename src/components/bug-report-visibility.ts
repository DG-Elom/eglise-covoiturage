/**
 * B20 : le bouton flottant « Signaler un bug » ne doit jamais recouvrir un
 * champ ou un bouton de formulaire sur mobile. Il est masqué :
 * - sur les pages dont le contenu principal est un formulaire ou une carte
 *   plein écran ;
 * - dès qu'un champ de saisie a le focus (clavier mobile ouvert).
 */
const PREFIXES_MASQUES = [
  "/login",
  "/onboarding",
  "/compte-en-attente",
  "/trajets/nouveau",
  "/trajets/recherche",
  "/trajets/carte",
  "/messages/",
  "/track/",
  "/profil",
  "/admin/broadcast-sms",
  "/lancement/flyer",
] as const;

/** Pages d'édition d'un trajet : /trajets/<id>/edit. */
const EDIT_TRAJET = /^\/trajets\/[^/]+\/edit\/?$/;

export function masquerBoutonBugSurPage(pathname: string | null): boolean {
  if (!pathname) return false;
  if (EDIT_TRAJET.test(pathname)) return true;
  return PREFIXES_MASQUES.some((p) =>
    p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Pages où la navigation basse mobile est affichée et où le bouton reste
 * visible : il remonte au-dessus de la barre pour ne pas la recouvrir.
 */
export function boutonBugAuDessusNavBasse(pathname: string | null): boolean {
  return pathname === "/dashboard";
}

/** Vrai si l'élément ouvre un clavier ou une saisie (input texte, textarea, select, contenteditable). */
export function estChampDeSaisie(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image", "hidden"].includes(type);
  }
  return (el as HTMLElement).isContentEditable === true;
}
