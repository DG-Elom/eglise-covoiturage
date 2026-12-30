import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { aujourdhuiParis } from "@/lib/annulation";
import { distanceDepuisDepartsKm } from "@/lib/demande-distance";
import { lirePoint } from "@/lib/geo-point";
import { possibilitePour, type Offre, type Possibilite, type SensDemande } from "@/lib/placement";
import { chargerIdentites, fusionnerProfil } from "@/lib/profils-publics";

/** Une demande ouverte vue par un conducteur : identité publique seulement (v48). */
export type DemandeOuverte = {
  id: string;
  date: string;
  sens: SensDemande;
  pickup_adresse: string;
  notes: string | null;
  created_at: string;
  passager: { id: string; prenom: string; nom: string; photo_url: string | null } | null;
  culte: { id: string; libelle: string; heure: string } | null;
  /** Distance à vol d'oiseau depuis le départ le plus proche du conducteur. */
  distance: { km: number; compatible: boolean } | null;
  /** Ce que le conducteur peut faire avec ses trajets de ce jour-là. */
  possibilite: Possibilite;
};

const RANG: Record<Possibilite["type"], number> = { place: 0, aucun_trajet: 1, complet: 2 };

/** Celles que le conducteur peut prendre d'abord, puis par date et par distance. */
export function trierPourConducteur(demandes: ReadonlyArray<DemandeOuverte>): DemandeOuverte[] {
  return [...demandes].sort(
    (a, b) =>
      RANG[a.possibilite.type] - RANG[b.possibilite.type] ||
      a.date.localeCompare(b.date) ||
      (a.distance?.km ?? 1e6) - (b.distance?.km ?? 1e6),
  );
}

/**
 * Demandes actives à venir des autres membres, avec ce que `offres` (les
 * dates de trajet du conducteur) permet pour chacune.
 */
export async function chargerDemandesOuvertes(
  supabase: SupabaseClient<Database>,
  conducteurId: string,
  offres: ReadonlyArray<Offre>,
): Promise<DemandeOuverte[]> {
  const { data, error } = await supabase
    .from("demandes_passager")
    .select(
      `id, date, sens, pickup_adresse, pickup_position, notes, created_at, passager_id,
       culte:cultes (id, libelle, heure)`,
    )
    .eq("statut", "active")
    .gte("date", aujourdhuiParis())
    .neq("passager_id", conducteurId)
    .order("date", { ascending: true });
  if (error) {
    console.error("[demandes-ouvertes] lecture", error.message);
    return [];
  }
  const brutes = (data ?? []) as unknown as (Omit<
    DemandeOuverte,
    "distance" | "passager" | "possibilite"
  > & { pickup_position: unknown; passager_id: string })[];
  const identites = await chargerIdentites(supabase, brutes.map((d) => d.passager_id));

  return trierPourConducteur(
    brutes.map(({ pickup_position, passager_id, ...d }) => {
      const p = fusionnerProfil(passager_id, identites);
      const besoin = {
        passager_id,
        culte_id: d.culte?.id ?? "",
        date: d.date,
        sens: d.sens,
        position: lirePoint(pickup_position),
      };
      return {
        ...d,
        passager: p ? { id: p.id, prenom: p.prenom, nom: p.nom, photo_url: p.photo_url } : null,
        distance: distanceDepuisDepartsKm(besoin, [...offres]),
        possibilite: possibilitePour(besoin, offres),
      };
    }),
  );
}
