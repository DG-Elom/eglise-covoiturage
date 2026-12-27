import { haversineKm, type LatLng } from "@/lib/distance";

/**
 * Rapprochement demandes ↔ places libres. Même règle partout (alerte aux
 * conducteurs, accueil conducteur, écran admin) et que la RPC placer_passager
 * (v55) : même culte, même date, sens couvert, au moins une place, jamais son
 * propre trajet.
 */

export type SensDemande = "aller" | "retour";
export type SensTrajet = SensDemande | "aller_retour";

/** Une date de trajet proposée par un conducteur. */
export type Offre = {
  trajet_instance_id: string;
  conducteur_id: string;
  culte_id: string;
  date: string;
  sens: SensTrajet;
  heure_depart: string;
  places_restantes: number;
  position: LatLng | null;
};

/** Ce que cherche un passager. */
export type Besoin = {
  passager_id: string;
  culte_id: string;
  date: string;
  sens: SensDemande;
  position: LatLng | null;
};

export type OffreClassee<T extends Offre = Offre> = T & { distance_km: number | null };

export function sensCouvert(demande: SensDemande, trajet: SensTrajet): boolean {
  return trajet === "aller_retour" || trajet === demande;
}

/** Places encore libres : une demande en attente occupe sa place (règle v45). */
export function placesRestantes(
  placesTotal: number,
  reservations: ReadonlyArray<{ statut: string }>,
): number {
  const occupees = reservations.filter(
    (r) => r.statut === "accepted" || r.statut === "pending",
  ).length;
  return Math.max(0, placesTotal - occupees);
}

function couvre(besoin: Besoin, offre: Offre): boolean {
  return (
    offre.culte_id === besoin.culte_id &&
    offre.date === besoin.date &&
    sensCouvert(besoin.sens, offre.sens) &&
    offre.conducteur_id !== besoin.passager_id
  );
}

function distance(a: LatLng | null, b: LatLng | null): number | null {
  return a && b ? haversineKm(a, b) : null;
}

/** Offres avec une place pour ce besoin, de la plus proche à la plus loin (distance inconnue en dernier). */
export function offresPour<T extends Offre>(
  besoin: Besoin,
  offres: ReadonlyArray<T>,
): OffreClassee<T>[] {
  return offres
    .filter((o) => couvre(besoin, o) && o.places_restantes > 0)
    .map((o) => ({ ...o, distance_km: distance(besoin.position, o.position) }))
    .sort((a, b) => {
      if (a.distance_km === null || b.distance_km === null) {
        return Number(a.distance_km === null) - Number(b.distance_km === null);
      }
      return a.distance_km - b.distance_km;
    });
}

/** Ce qu'un conducteur peut faire pour un besoin, d'après ses propres trajets. */
export type Possibilite =
  | { type: "place"; trajet_instance_id: string; places_restantes: number; heure_depart: string }
  | { type: "complet" }
  | { type: "aucun_trajet" };

export function possibilitePour(besoin: Besoin, mesOffres: ReadonlyArray<Offre>): Possibilite {
  const [meilleure] = offresPour(besoin, mesOffres);
  if (meilleure) {
    return {
      type: "place",
      trajet_instance_id: meilleure.trajet_instance_id,
      places_restantes: meilleure.places_restantes,
      heure_depart: meilleure.heure_depart,
    };
  }
  return mesOffres.some((o) => couvre(besoin, o)) ? { type: "complet" } : { type: "aucun_trajet" };
}
