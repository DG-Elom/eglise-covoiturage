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
 * Pages où la navigation basse mobile est affichée : le bouton flottant y
 * est masqué en mobile (il recouvrait le texte des cartes juste au-dessus de
 * la barre). Le signalement reste accessible par un lien en bas de page
 * (`LienSignalerBug`), qui ouvre le même formulaire.
 */
const PAGES_AVEC_NAV_BASSE: readonly string[] = ["/dashboard", "/classement", "/calendrier"];

export function pageAvecNavBasse(pathname: string | null): boolean {
  return !!pathname && PAGES_AVEC_NAV_BASSE.includes(pathname);
}

/** Événement qui ouvre le formulaire de signalement depuis un lien de page. */
export const EVENEMENT_OUVRIR_SIGNALEMENT = "icc:ouvrir-signalement-bug";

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
