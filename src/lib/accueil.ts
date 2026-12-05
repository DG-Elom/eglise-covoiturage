import { toDateString } from "./dates";

/**
 * Logique pure de l'accueil (/dashboard) : prochaines dates des cultes et
 * événements, libellés des places, compteur « Tu as amené N personnes ».
 * Toutes les dates sont des chaînes locales `YYYY-MM-DD` ; la date de
 * référence est injectable pour les tests.
 */

export type CulteAccueil = {
  id: string;
  libelle: string;
  heure: string;
  jour_semaine: number | null;
  jours_semaine: number[] | null;
  date_debut: string | null;
  date_fin: string | null;
};

export type ProchainCulte<C extends CulteAccueil = CulteAccueil> = {
  culte: C;
  date: string;
  estEvenement: boolean;
};

function joursDuCulte(c: CulteAccueil): number[] {
  if (c.jours_semaine && c.jours_semaine.length > 0) return c.jours_semaine;
  return c.jour_semaine != null ? [c.jour_semaine] : [];
}

/** Prochaine date (aujourd'hui compris) d'un culte récurrent ou d'un événement daté. */
export function prochaineDate(c: CulteAccueil, from: Date = new Date()): string | null {
  const today = toDateString(from);
  if (c.date_debut && c.date_fin) {
    if (c.date_fin < today) return null;
    return c.date_debut > today ? c.date_debut : today;
  }
  const jours = joursDuCulte(c);
  if (jours.length === 0) return null;
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    if (jours.includes(cursor.getDay())) return toDateString(cursor);
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}

/** Nombre de jours entre deux dates `YYYY-MM-DD` (b - a). */
function ecartJours(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

/**
 * Prochains cultes et événements, triés par date puis heure. Un événement
 * lointain (au-delà de l'horizon) n'apparaît pas encore.
 */
export function prochainsCultes<C extends CulteAccueil>(
  cultes: ReadonlyArray<C>,
  from: Date = new Date(),
  { limit = 4, horizonJours = 45 }: { limit?: number; horizonJours?: number } = {},
): ProchainCulte<C>[] {
  const today = toDateString(from);
  return cultes
    .flatMap((culte) => {
      const date = prochaineDate(culte, from);
      if (!date || ecartJours(today, date) > horizonJours) return [];
      return [{ culte, date, estEvenement: !!(culte.date_debut && culte.date_fin) }];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.culte.heure.localeCompare(b.culte.heure))
    .slice(0, limit);
}

/** « Aujourd'hui », « Demain » ou « dimanche 13 décembre ». */
export function libelleJour(date: string, from: Date = new Date()): string {
  const ecart = ecartJours(toDateString(from), date);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Demain";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export type OffreCulte = { places: number; trajets: number };

/** Libellé de l'offre de places pour un culte, sans jamais culpabiliser. */
export function libelleOffre({ places, trajets }: OffreCulte): string {
  if (trajets === 0) return "Pas encore de trajet proposé";
  const t = `${trajets} trajet${trajets > 1 ? "s" : ""} proposé${trajets > 1 ? "s" : ""}`;
  if (places === 0) return `${t}, complet pour l'instant`;
  return `${places} place${places > 1 ? "s" : ""} libre${places > 1 ? "s" : ""} · ${t}`;
}

/**
 * Personnes amenées par un conducteur : une même personne le même jour
 * (aller et retour) compte une fois.
 */
export function compterPersonnesAmenees(
  rows: ReadonlyArray<{ passager_id: string; date: string }>,
): number {
  return new Set(rows.map((r) => `${r.passager_id}|${r.date}`)).size;
}

/** « Tu as amené 1 personne au culte » / « Tu as amené 12 personnes au culte ». */
export function phrasePersonnesAmenees(n: number): string {
  return `Tu as amené ${n} personne${n > 1 ? "s" : ""} au culte`;
}
