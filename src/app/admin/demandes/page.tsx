import { aujourdhuiParis } from "@/lib/annulation";
import { displayName } from "@/lib/display-name";
import { lirePoint } from "@/lib/geo-point";
import { placesRestantes, type SensDemande, type SensTrajet } from "@/lib/placement";
import { createClient } from "@/lib/supabase/server";
import { offresAdmin, type DemandeAdmin, type OffreAdmin } from "./_logic";
import { DemandesListe } from "./demandes-liste";

type Nom = { prenom: string; nom: string };

type DemandeBrute = Omit<DemandeAdmin, "conducteur" | "enAttenteDe" | "offres" | "alertes"> & {
  passager_id: string;
  culte_id: string;
  pickup_position: unknown;
  trajet: { conducteur: Nom | null } | null;
};

type InstanceBrute = {
  id: string;
  date: string;
  trajets: {
    conducteur_id: string;
    culte_id: string;
    sens: SensTrajet;
    places_total: number;
    heure_depart: string;
    depart_position: unknown;
    conducteur: Nom | null;
  };
  reservations: Array<{ statut: string; passager_id: string; sens: SensDemande }>;
};

const nomComplet = (p: Nom | null) => (p ? displayName(p.prenom, p.nom) : "Conducteur");

export default async function AdminDemandesPage() {
  const supabase = await createClient();
  const aujourdhui = aujourdhuiParis();

  const [demandesRes, instancesRes, alertesRes] = await Promise.all([
    supabase
      .from("demandes_passager")
      .select(
        `id, date, sens, pickup_adresse, pickup_position, notes, statut, created_at, passager_id, culte_id,
         passager:profiles!demandes_passager_passager_id_fkey (id, prenom, nom, photo_url, telephone),
         culte:cultes (id, libelle, heure),
         trajet:trajets!demandes_passager_matched_trajet_id_fkey (
           conducteur:profiles!trajets_conducteur_id_fkey (prenom, nom)
         )`,
      )
      .order("date", { ascending: false })
      .limit(500),
    supabase
      .from("trajets_instances")
      .select(
        `id, date,
         trajets!inner (
           conducteur_id, culte_id, actif, sens, places_total, heure_depart, depart_position,
           conducteur:profiles!trajets_conducteur_id_fkey!inner (prenom, nom, suspended)
         ),
         reservations (statut, passager_id, sens)`,
      )
      .gte("date", aujourdhui)
      .eq("annule_par_conducteur", false)
      .eq("trajets.actif", true)
      .eq("trajets.conducteur.suspended", false),
    supabase
      .from("demandes_notifications")
      .select("demande_id, dernier_envoi_le, demandes_passager!inner (date)")
      .gte("demandes_passager.date", aujourdhui),
  ]);

  const erreur = demandesRes.error ?? instancesRes.error ?? alertesRes.error;
  if (erreur) console.error("[admin/demandes] lecture", erreur.message);

  const instances = (instancesRes.data ?? []) as unknown as InstanceBrute[];
  const offres: OffreAdmin[] = instances.map((i) => ({
    trajet_instance_id: i.id,
    conducteur_id: i.trajets.conducteur_id,
    culte_id: i.trajets.culte_id,
    date: i.date,
    sens: i.trajets.sens,
    heure_depart: i.trajets.heure_depart,
    places_restantes: placesRestantes(i.trajets.places_total, i.reservations ?? []),
    position: lirePoint(i.trajets.depart_position),
    conducteur: nomComplet(i.trajets.conducteur),
  }));

  // Propositions sans réponse, par passager + programme + date + sens.
  const enAttente = new Map<string, string[]>();
  for (const i of instances) {
    for (const r of i.reservations ?? []) {
      if (r.statut !== "pending") continue;
      const cle = [r.passager_id, i.trajets.culte_id, i.date, r.sens].join(":");
      enAttente.set(cle, [...(enAttente.get(cle) ?? []), nomComplet(i.trajets.conducteur)]);
    }
  }

  const alertes = new Map<string, DemandeAdmin["alertes"]>();
  for (const a of (alertesRes.data ?? []) as unknown as Array<{
    demande_id: string;
    dernier_envoi_le: string;
  }>) {
    const avant = alertes.get(a.demande_id) ?? { conducteurs: 0, dernier: null };
    alertes.set(a.demande_id, {
      conducteurs: avant.conducteurs + 1,
      dernier:
        avant.dernier && avant.dernier > a.dernier_envoi_le ? avant.dernier : a.dernier_envoi_le,
    });
  }

  const demandes: DemandeAdmin[] = ((demandesRes.data ?? []) as unknown as DemandeBrute[]).map(
    ({ passager_id, culte_id, pickup_position, trajet, ...d }) => ({
      ...d,
      conducteur: trajet ? nomComplet(trajet.conducteur) : null,
      enAttenteDe: enAttente.get([passager_id, culte_id, d.date, d.sens].join(":")) ?? [],
      offres:
        d.statut === "active"
          ? offresAdmin(
              { passager_id, culte_id, date: d.date, sens: d.sens, position: lirePoint(pickup_position) },
              offres,
            )
          : [],
      alertes: alertes.get(d.id) ?? { conducteurs: 0, dernier: null },
    }),
  );

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Demandes passagers</h1>
      {erreur ? (
        <p role="alert" className="rounded-carte bg-erreur-fond p-4 text-base text-erreur-texte dark:bg-red-950/40 dark:text-red-300">
          Les demandes n&apos;ont pas pu être chargées en entier. Recharge la page.
        </p>
      ) : null}
      <DemandesListe demandes={demandes} aujourdhui={aujourdhui} />
    </div>
  );
}
