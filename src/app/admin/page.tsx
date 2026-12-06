import Link from "next/link";
import { ShieldCheck, Car } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { StatsSection } from "./stats-section";

export default async function AdminPage() {
  const supabase = await createClient();
  const [stats, nbInactifsConducteurs] = await Promise.all([
    loadStats(supabase),
    countInactiveConducteurs(supabase),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-base text-ardoise-pale dark:text-slate-400">
        <ShieldCheck className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
        Vue d&apos;ensemble de la plateforme.
      </div>

      {nbInactifsConducteurs > 0 && (
        <Link
          href="/admin/inactive-conducteurs"
          className="flex min-h-11 items-center gap-3 rounded-carte border border-corail-100 bg-corail-50 px-4 py-3 text-base hover:bg-corail-100 dark:border-orange-900/50 dark:bg-orange-950/20 dark:hover:bg-orange-950/40"
        >
          <Car className="size-5 shrink-0 text-corail-texte dark:text-corail-200" aria-hidden="true" />
          <span className="text-ardoise dark:text-slate-100">
            <strong>{nbInactifsConducteurs}</strong> conducteur
            {nbInactifsConducteurs > 1 ? "s" : ""} inscrit
            {nbInactifsConducteurs > 1 ? "s" : ""} sans trajet actif
          </span>
          <span className="ml-auto text-sm font-semibold text-corail-texte dark:text-corail-200">
            Voir la liste <span aria-hidden="true">→</span>
          </span>
        </Link>
      )}

      <StatsSection stats={stats} />
    </div>
  );
}

async function countInactiveConducteurs(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<number> {
  const { data: conducteursRaw } = await supabase
    .from("profiles")
    .select("id")
    .in("role", ["conducteur", "les_deux"])
    .eq("suspended", false)
    .not("charte_acceptee_at", "is", null);

  const ids = (conducteursRaw ?? []).map((p: { id: string }) => p.id);
  if (ids.length === 0) return 0;

  const { data: avecTrajet } = await supabase
    .from("trajets")
    .select("conducteur_id")
    .eq("actif", true)
    .in("conducteur_id", ids);

  const idsAvecTrajet = new Set(
    (avecTrajet ?? []).map((t: { conducteur_id: string }) => t.conducteur_id),
  );
  return ids.filter((id: string) => !idsAvecTrajet.has(id)).length;
}

type ReservationStatut =
  | "pending"
  | "accepted"
  | "refused"
  | "cancelled"
  | "completed"
  | "no_show";

export type StatsPayload = {
  users: number;
  conducteurs: number;
  trajetsActifs: number;
  prochainesDates: number;
  demandesEnAttente: number;
  trajetsParProgramme: { libelle: string; count: number }[];
  statutsReservations: { statut: ReservationStatut; count: number }[];
  topConducteurs: {
    id: string;
    prenom: string;
    nom: string;
    photo_url: string | null;
    count: number;
  }[];
  sparkline14j: { date: string; count: number }[];
};

async function loadStats(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<StatsPayload> {
  const today = new Date().toISOString().slice(0, 10);
  const since14d = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const [
    users,
    conducteurs,
    trajets,
    instances,
    reservationsPending,
    cultesActifs,
    trajetsForCultes,
    reservationsAll,
    completedReservations,
    sparklineRows,
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }),
    supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .in("role", ["conducteur", "les_deux"]),
    supabase.from("trajets").select("*", { count: "exact", head: true }).eq("actif", true),
    supabase
      .from("trajets_instances")
      .select("*", { count: "exact", head: true })
      .gte("date", today)
      .eq("annule_par_conducteur", false),
    supabase
      .from("reservations")
      .select("*", { count: "exact", head: true })
      .eq("statut", "pending"),
    supabase
      .from("cultes")
      .select("id, libelle")
      .eq("actif", true),
    supabase
      .from("trajets")
      .select("culte_id")
      .eq("actif", true),
    supabase.from("reservations").select("statut"),
    supabase
      .from("reservations")
      .select("trajet_instance_id, trajets_instances(trajet_id, trajets(conducteur_id))")
      .eq("statut", "completed"),
    supabase
      .from("reservations")
      .select("demande_le")
      .gte("demande_le", `${since14d}T00:00:00`),
  ]);

  const cultesList = (cultesActifs.data ?? []) as { id: string; libelle: string }[];
  const trajetsRows = (trajetsForCultes.data ?? []) as { culte_id: string }[];
  const culteCount = new Map<string, number>();
  for (const t of trajetsRows) {
    culteCount.set(t.culte_id, (culteCount.get(t.culte_id) ?? 0) + 1);
  }
  const trajetsParProgramme = cultesList
    .map((c) => ({ libelle: c.libelle, count: culteCount.get(c.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const statutsOrder: ReservationStatut[] = [
    "pending",
    "accepted",
    "refused",
    "cancelled",
    "completed",
    "no_show",
  ];
  const statutCount = new Map<ReservationStatut, number>();
  for (const r of (reservationsAll.data ?? []) as { statut: ReservationStatut }[]) {
    statutCount.set(r.statut, (statutCount.get(r.statut) ?? 0) + 1);
  }
  const statutsReservations = statutsOrder.map((s) => ({
    statut: s,
    count: statutCount.get(s) ?? 0,
  }));

  type CompletedRow = {
    trajets_instances: {
      trajets: { conducteur_id: string } | null;
    } | null;
  };
  const completedRows = (completedReservations.data ?? []) as unknown as CompletedRow[];
  const conducteurCount = new Map<string, number>();
  for (const row of completedRows) {
    const cid = row.trajets_instances?.trajets?.conducteur_id;
    if (!cid) continue;
    conducteurCount.set(cid, (conducteurCount.get(cid) ?? 0) + 1);
  }
  const topIds = [...conducteurCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  let topConducteurs: StatsPayload["topConducteurs"] = [];
  if (topIds.length > 0) {
    const { data: profilesTop } = await supabase
      .from("profiles")
      .select("id, prenom, nom, photo_url")
      .in(
        "id",
        topIds.map(([id]) => id),
      );
    const byId = new Map(
      ((profilesTop ?? []) as {
        id: string;
        prenom: string;
        nom: string;
        photo_url: string | null;
      }[]).map((p) => [p.id, p]),
    );
    topConducteurs = topIds
      .map(([id, count]) => {
        const p = byId.get(id);
        if (!p) return null;
        return {
          id: p.id,
          prenom: p.prenom,
          nom: p.nom,
          photo_url: p.photo_url,
          count,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  const dayBuckets = new Map<string, number>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.now() - (13 - i) * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    dayBuckets.set(d, 0);
  }
  for (const r of (sparklineRows.data ?? []) as { demande_le: string }[]) {
    const day = r.demande_le.slice(0, 10);
    if (dayBuckets.has(day)) dayBuckets.set(day, (dayBuckets.get(day) ?? 0) + 1);
  }
  const sparkline14j = [...dayBuckets.entries()].map(([date, count]) => ({
    date,
    count,
  }));

  return {
    users: users.count ?? 0,
    conducteurs: conducteurs.count ?? 0,
    trajetsActifs: trajets.count ?? 0,
    prochainesDates: instances.count ?? 0,
    demandesEnAttente: reservationsPending.count ?? 0,
    trajetsParProgramme,
    statutsReservations,
    topConducteurs,
    sparkline14j,
  };
}
