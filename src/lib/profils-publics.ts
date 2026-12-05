import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * Profils des AUTRES membres (v48, audit B4).
 *
 * La table `profiles` n'est lisible en entier que pour soi, un admin, ou un
 * membre lié par une réservation active (le conducteur voit le passager dès la
 * demande ; le passager voit le conducteur une fois accepté). Pour afficher
 * l'identité d'un autre membre, on passe par la vue `profiles_public` : prénom,
 * initiale du nom (`nom` = « D. »), photo, voiture (sans plaque)… jamais le
 * téléphone.
 *
 * Règle d'usage : l'identité vient toujours de `profiles_public` ; les
 * coordonnées (téléphone, nom complet) viennent de la vue `profiles_contacts`
 * et sont absentes quand le lien n'existe pas (ou plus : refusée, annulée,
 * terminée, trajet passé).
 *
 * Chargement en deux temps (`.in("id", ids)`) plutôt que par jointure
 * PostgREST sur la vue, dont l'inférence de relation n'est pas garantie.
 */

export type ProfilPublic = Database["public"]["Views"]["profiles_public"]["Row"];

export type ProfilIdentite = Pick<
  ProfilPublic,
  "id" | "prenom" | "nom" | "photo_url" | "voiture_modele" | "voiture_couleur" | "voiture_photo_url"
>;

export type Coordonnees = {
  id: string;
  prenom: string;
  nom: string;
  photo_url: string | null;
  telephone: string | null;
};

/** Identité affichable + téléphone si (et seulement si) le lien le permet. */
export type ProfilAffiche = ProfilIdentite & { telephone: string | null };

export const COLONNES_IDENTITE =
  "id, prenom, nom, photo_url, voiture_modele, voiture_couleur, voiture_photo_url";

const COLONNES_COORDONNEES = "id, prenom, nom, photo_url, telephone";

/** Ids uniques, sans null/undefined/chaîne vide, ordre de première apparition. */
export function idsUniques(ids: ReadonlyArray<string | null | undefined>): string[] {
  const vus = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || vus.has(id)) continue;
    vus.add(id);
    out.push(id);
  }
  return out;
}

/** Indexe des lignes par `id` (les doublons gardent la première ligne). */
export function indexerParId<T extends { id: string }>(
  lignes: ReadonlyArray<T> | null | undefined,
): Map<string, T> {
  const map = new Map<string, T>();
  for (const l of lignes ?? []) {
    if (!map.has(l.id)) map.set(l.id, l);
  }
  return map;
}

/**
 * Profil à afficher pour `id` : coordonnées (nom complet, téléphone) si la RLS
 * les a rendues, sinon identité publique (initiale, sans téléphone), sinon null.
 */
export function fusionnerProfil(
  id: string | null | undefined,
  identites: ReadonlyMap<string, ProfilIdentite>,
  coordonnees: ReadonlyMap<string, Coordonnees> = new Map(),
): ProfilAffiche | null {
  if (!id) return null;
  const pub = identites.get(id);
  const coord = coordonnees.get(id);
  if (!pub && !coord) return null;
  return {
    id,
    prenom: coord?.prenom ?? pub?.prenom ?? "",
    nom: coord?.nom ?? pub?.nom ?? "",
    photo_url: coord?.photo_url ?? pub?.photo_url ?? null,
    voiture_modele: pub?.voiture_modele ?? null,
    voiture_couleur: pub?.voiture_couleur ?? null,
    voiture_photo_url: pub?.voiture_photo_url ?? null,
    telephone: coord?.telephone || null,
  };
}

/**
 * Identités publiques des membres donnés. Map vide si aucun id ou en cas
 * d'erreur (affichage dégradé, jamais d'exception côté page).
 */
export async function chargerIdentites(
  supabase: SupabaseClient<Database>,
  ids: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, ProfilIdentite>> {
  const uniques = idsUniques(ids);
  if (uniques.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles_public")
    .select(COLONNES_IDENTITE)
    .in("id", uniques);
  if (error) {
    console.error("[profils-publics] lecture profiles_public", error.message);
    return new Map();
  }
  return indexerParId((data ?? []) as ProfilIdentite[]);
}

/**
 * Coordonnées lues dans la vue `profiles_contacts` : elle ne renvoie que soi,
 * tout le monde pour un admin, et les membres liés ; les autres ids sont
 * simplement absents de la Map.
 */
export async function chargerCoordonnees(
  supabase: SupabaseClient<Database>,
  ids: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, Coordonnees>> {
  const uniques = idsUniques(ids);
  if (uniques.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles_contacts")
    .select(COLONNES_COORDONNEES)
    .in("id", uniques);
  if (error) {
    console.error("[profils-publics] lecture coordonnées", error.message);
    return new Map();
  }
  return indexerParId((data ?? []) as Coordonnees[]);
}

/** Identités + coordonnées, puis fusion par id. */
export async function chargerProfilsAffiches(
  supabase: SupabaseClient<Database>,
  ids: ReadonlyArray<string | null | undefined>,
  { avecCoordonnees = true }: { avecCoordonnees?: boolean } = {},
): Promise<Map<string, ProfilAffiche>> {
  const uniques = idsUniques(ids);
  const [identites, coordonnees] = await Promise.all([
    chargerIdentites(supabase, uniques),
    avecCoordonnees ? chargerCoordonnees(supabase, uniques) : Promise.resolve(new Map<string, Coordonnees>()),
  ]);
  const out = new Map<string, ProfilAffiche>();
  for (const id of uniques) {
    const p = fusionnerProfil(id, identites, coordonnees);
    if (p) out.set(id, p);
  }
  return out;
}
