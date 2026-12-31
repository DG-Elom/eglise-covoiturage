import { offresPour, type Offre, type SensDemande } from "@/lib/placement";
import type { LatLng } from "@/lib/distance";

export type Onglet = "a_placer" | "placee" | "passee" | "annulee";

export type OffreAdmin = Offre & { conducteur: string };

export type DemandeAdmin = {
  id: string;
  date: string;
  sens: SensDemande;
  pickup_adresse: string;
  notes: string | null;
  statut: "active" | "matched" | "annulee";
  created_at: string;
  passager: {
    id: string;
    prenom: string;
    nom: string;
    photo_url: string | null;
    telephone: string | null;
  } | null;
  culte: { id: string; libelle: string; heure: string } | null;
  /** Conducteur du trajet attribué. */
  conducteur: string | null;
  /** Conducteurs dont on attend la réponse. */
  enAttenteDe: string[];
  /** Trajets avec une place, du plus proche au plus loin. */
  offres: Array<{
    trajet_instance_id: string;
    conducteur: string;
    places_restantes: number;
    distance_km: number | null;
  }>;
  alertes: { conducteurs: number; dernier: string | null };
};

/** Une demande sans conducteur dont la date est passée n'est plus « à placer ». */
export function ongletDe(d: Pick<DemandeAdmin, "statut" | "date">, aujourdhui: string): Onglet {
  if (d.statut === "matched") return "placee";
  if (d.statut === "annulee") return "annulee";
  return d.date < aujourdhui ? "passee" : "a_placer";
}

export function offresAdmin(
  demande: {
    passager_id: string;
    culte_id: string;
    date: string;
    sens: SensDemande;
    position: LatLng | null;
  },
  offres: ReadonlyArray<OffreAdmin>,
): DemandeAdmin["offres"] {
  return offresPour(demande, offres).map((o) => ({
    trajet_instance_id: o.trajet_instance_id,
    conducteur: o.conducteur,
    places_restantes: o.places_restantes,
    distance_km: o.distance_km,
  }));
}

export type Groupe = {
  cle: string;
  date: string;
  culte: DemandeAdmin["culte"];
  demandes: DemandeAdmin[];
  /** Places libres ce jour-là pour ces demandes, chaque voiture comptée une fois. */
  placesLibres: number;
};

/** Regroupe par date et programme ; les plus proches d'abord (les plus récentes si `inverse`). */
export function grouper(demandes: ReadonlyArray<DemandeAdmin>, inverse = false): Groupe[] {
  const groupes = new Map<string, DemandeAdmin[]>();
  for (const d of demandes) {
    const cle = `${d.date}:${d.culte?.heure ?? ""}:${d.culte?.id ?? ""}`;
    const liste = groupes.get(cle) ?? [];
    liste.push(d);
    groupes.set(cle, liste);
  }
  const signe = inverse ? -1 : 1;
  return [...groupes]
    .sort(([a], [b]) => signe * a.localeCompare(b))
    .map(([cle, liste]) => {
      const voitures = new Map(
        liste.flatMap((d) => d.offres.map((o) => [o.trajet_instance_id, o.places_restantes])),
      );
      return {
        cle,
        date: liste[0].date,
        culte: liste[0].culte,
        demandes: [...liste].sort(
          (a, b) => a.sens.localeCompare(b.sens) || a.created_at.localeCompare(b.created_at),
        ),
        placesLibres: [...voitures.values()].reduce((s, n) => s + n, 0),
      };
    });
}
