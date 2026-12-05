/**
 * Petites règles d'affichage du parcours conducteur (publication, gestion des
 * dates, demandes). Fonctions pures, testées à part.
 */

export const PLACES_MIN = 1;
export const PLACES_MAX = 8;
export const RAYON_DEFAUT_KM = 5;

/**
 * Compteur lisible d'une date : « 1 acceptée · 1 en attente · 1 libre ».
 * Même règle que la garde serveur (v46) : les places se comptent par date,
 * tous sens confondus, et une demande en attente occupe aussi une place.
 */
export function resumePlaces(total: number, acceptees: number, enAttente: number): string {
  const t = Math.max(0, Math.floor(total));
  const a = Math.min(t, Math.max(0, Math.floor(acceptees)));
  const p = Math.min(t - a, Math.max(0, Math.floor(enAttente)));
  const libres = t - a - p;
  const parts: string[] = [];
  if (a > 0) parts.push(`${a} acceptée${a > 1 ? "s" : ""}`);
  if (p > 0) parts.push(`${p} en attente`);
  parts.push(libres === 0 ? "complet" : `${libres} libre${libres > 1 ? "s" : ""}`);
  return parts.join(" · ");
}

/** « Marie », « Marie et Paul », « Marie, Paul et Awa ». */
export function listePrenoms(prenoms: string[]): string {
  if (prenoms.length <= 1) return prenoms[0] ?? "";
  return `${prenoms.slice(0, -1).join(", ")} et ${prenoms[prenoms.length - 1]}`;
}

/**
 * Aperçu honnête avant d'annuler une date : qui sera prévenu (acceptés ET en
 * attente, comme la RPC v51). Un passager sans prénom lisible (RLS) est
 * compté sans être nommé.
 */
export function apercuPrevenus(prenoms: Array<string | null | undefined>): string {
  const nommes = prenoms.map((p) => p?.trim()).filter((p): p is string => !!p);
  const anonymes = prenoms.length - nommes.length;
  if (prenoms.length === 0) {
    return "Personne n'est encore inscrit à cette date : elle sera simplement retirée.";
  }
  const noms = [...nommes];
  if (anonymes > 0) {
    const autre = nommes.length > 0 ? " autre" : "";
    const autres = nommes.length > 0 ? " autres" : "";
    noms.push(anonymes === 1 ? `1${autre} passager` : `${anonymes}${autres} passagers`);
  }
  const sujet = listePrenoms(noms);
  // Au singulier on évite d'accorder un genre qu'on ne connaît pas.
  return prenoms.length > 1
    ? `${sujet} seront prévenus tout de suite, avec ton motif.`
    : `On prévient ${sujet} tout de suite, avec ton motif.`;
}

export const MERCI_PREVENIR = "Merci de prévenir, c'est ce qui compte.";

/**
 * Nombre minimal de places à l'édition (B9) : le plus grand nombre de
 * passagers acceptés sur une même date à venir encore conservée. On ne peut
 * pas descendre en dessous sans d'abord retirer un passager.
 */
export function placesMinimum(
  reservations: Array<{ trajet_instance_id: string; statut: string }>,
  instancesConservees: Iterable<string>,
): number {
  const gardees = new Set(instancesConservees);
  const parInstance = new Map<string, number>();
  for (const r of reservations) {
    if (r.statut !== "accepted" || !gardees.has(r.trajet_instance_id)) continue;
    parInstance.set(r.trajet_instance_id, (parInstance.get(r.trajet_instance_id) ?? 0) + 1);
  }
  return Math.max(PLACES_MIN, ...Array.from(parInstance.values()));
}

export function bornerPlaces(n: number, min = PLACES_MIN, max = PLACES_MAX): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Heure de départ suggérée pour arriver au culte avec 15 min d'avance :
 * heure du culte − durée du trajet − 15 min, arrondie aux 5 min inférieures.
 * Sans itinéraire connu, on compte 20 min de route. Pour un trajet « retour »
 * seul, pas de suggestion (l'heure de fin du culte est inconnue).
 */
export function heureSuggeree(
  heureCulte: string,
  dureeTrajetSec: number | null,
  sens: "aller" | "retour" | "aller_retour",
): string | null {
  if (sens === "retour") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(heureCulte);
  if (!m) return null;
  const culteMin = Number(m[1]) * 60 + Number(m[2]);
  const routeMin = dureeTrajetSec != null && dureeTrajetSec > 0 ? Math.ceil(dureeTrajetSec / 60) : 20;
  let depart = culteMin - routeMin - 15;
  depart = Math.floor(depart / 5) * 5;
  depart = ((depart % 1440) + 1440) % 1440;
  const h = Math.floor(depart / 60);
  const min = depart % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
