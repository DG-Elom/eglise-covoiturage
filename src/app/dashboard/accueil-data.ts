import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { chargerIdentites } from "@/lib/profils-publics";
import {
  compterPersonnesAmenees,
  libelleJour,
  prochainsCultes,
  type CulteAccueil,
} from "@/lib/accueil";
import type { CulteAVenir } from "./prochains-cultes";
import type { MerciRecu } from "./remerciements-section";

type Client = SupabaseClient<Database>;

/** Plafond d'appels à instance_places_restantes par affichage de l'accueil. */
const MAX_INSTANCES_COMPTEES = 60;

/**
 * Prochains cultes et événements avec l'offre de places des autres
 * conducteurs. Les places viennent d'instance_places_restantes (SECURITY
 * DEFINER, v45) : compter les réservations en direct sous-compterait à cause
 * de la RLS (B3).
 */
export async function chargerCultesAVenir(
  supabase: Client,
  userId: string,
  now: Date,
): Promise<CulteAVenir[]> {
  const { data: cultesData } = await supabase
    .from("cultes")
    .select("id, libelle, heure, jour_semaine, jours_semaine, date_debut, date_fin")
    .eq("actif", true);
  const prochains = prochainsCultes((cultesData ?? []) as CulteAccueil[], now, { limit: 4 });
  if (prochains.length === 0) return [];

  const dates = [...new Set(prochains.map((p) => p.date))];
  const { data: instData, error: instError } = await supabase
    .from("trajets_instances")
    .select("id, date, trajets!inner(culte_id, conducteur_id, actif)")
    .in("date", dates)
    .eq("annule_par_conducteur", false)
    .eq("trajets.actif", true);
  type InstBrute = {
    id: string;
    date: string;
    trajets: { culte_id: string; conducteur_id: string } | null;
  };
  const cle = (culteId: string, date: string) => `${culteId}|${date}`;
  const voulues = new Set(prochains.map((p) => cle(p.culte.id, p.date)));
  const instances = ((instData ?? []) as unknown as InstBrute[]).filter(
    (i) => i.trajets && voulues.has(cle(i.trajets.culte_id, i.date)),
  );

  const conduits = new Set(
    instances
      .filter((i) => i.trajets!.conducteur_id === userId)
      .map((i) => cle(i.trajets!.culte_id, i.date)),
  );
  // Les trajets de l'utilisateur ne comptent pas dans « places libres » :
  // il ne peut pas y réserver (own_trip). Tri par date avant le plafond pour
  // que les cultes les plus proches gardent leur offre complète.
  const toutesAutres = instances
    .filter((i) => i.trajets!.conducteur_id !== userId)
    .sort((a, b) => a.date.localeCompare(b.date));
  const autres = toutesAutres.slice(0, MAX_INSTANCES_COMPTEES);
  const restantes = await Promise.all(
    autres.map(async (i) => {
      const { data, error } = await supabase.rpc(
        "instance_places_restantes" as never,
        { p_instance_id: i.id } as never,
      );
      return !error && typeof data === "number" ? Math.max(0, data) : null;
    }),
  );

  // Offre inconnue (lecture en échec ou plafond atteint) : on n'affiche pas
  // « 0 place » à tort, la ligne d'offre est simplement masquée.
  const inconnues = new Set<string>();
  if (instError) {
    console.error("[accueil] lecture trajets_instances", instError.message);
    for (const k of voulues) inconnues.add(k);
  }
  for (const i of toutesAutres.slice(MAX_INSTANCES_COMPTEES)) {
    inconnues.add(cle(i.trajets!.culte_id, i.date));
  }
  const offre = new Map<string, { places: number; trajets: number }>();
  autres.forEach((i, idx) => {
    const k = cle(i.trajets!.culte_id, i.date);
    const r = restantes[idx];
    if (r === null) inconnues.add(k);
    const o = offre.get(k) ?? { places: 0, trajets: 0 };
    o.places += r ?? 0;
    o.trajets += 1;
    offre.set(k, o);
  });

  return prochains.map(({ culte, date, estEvenement }) => {
    const k = cle(culte.id, date);
    const o = offre.get(k) ?? { places: 0, trajets: 0 };
    return {
      offreConnue: !inconnues.has(k),
      id: culte.id,
      libelle: culte.libelle,
      jourLabel: libelleJour(date, now),
      date,
      heure: culte.heure.slice(0, 5).replace(":", "h"),
      estEvenement,
      places: o.places,
      trajets: o.trajets,
      jeConduis: conduits.has(k),
    };
  });
}

/**
 * Personnes amenées au culte par ce conducteur : réservations acceptées ou
 * terminées sur ses trajets, dates passées, une personne comptée une fois
 * par jour. Calcul côté serveur, sans migration (la vue user_stats multiplie
 * les lignes par ses jointures).
 */
export async function chargerPersonnesAmenees(
  supabase: Client,
  userId: string,
  today: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("reservations")
    .select("passager_id, trajets_instances!inner(date, trajets!inner(conducteur_id))")
    .eq("trajets_instances.trajets.conducteur_id", userId)
    .lt("trajets_instances.date", today)
    .in("statut", ["accepted", "completed"])
    .limit(5000);
  if (error || !data) return 0;
  type Ligne = { passager_id: string; trajets_instances: { date: string } | null };
  return compterPersonnesAmenees(
    (data as unknown as Ligne[]).flatMap((r) =>
      r.trajets_instances ? [{ passager_id: r.passager_id, date: r.trajets_instances.date }] : [],
    ),
  );
}

/** Derniers mots de remerciement reçus (publics et privés, RLS), auteurs en identité publique. */
export async function chargerMercisRecus(
  supabase: Client,
  userId: string,
  limite = 3,
): Promise<MerciRecu[]> {
  const { data } = await supabase
    .from("thanks")
    .select("id, message, created_at, auteur_id")
    .eq("destinataire_id", userId)
    .order("created_at", { ascending: false })
    .limit(limite);
  const lignes = (data ?? []) as { id: string; message: string; created_at: string; auteur_id: string }[];
  const auteurs = await chargerIdentites(
    supabase,
    lignes.map((l) => l.auteur_id),
  );
  return lignes.map(({ auteur_id, ...l }) => {
    const a = auteurs.get(auteur_id);
    return {
      ...l,
      auteur: a ? { id: a.id, prenom: a.prenom, nom: a.nom, photo_url: a.photo_url } : null,
    };
  });
}
