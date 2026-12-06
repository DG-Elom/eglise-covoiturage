import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { LienSignalerBug } from "@/components/bug-report-button";
import { chargerIdentites } from "@/lib/profils-publics";
import {
  CalendrierView,
  type CalendrierConducteurTrajet,
  type CalendrierPassagerReservation,
} from "./calendrier-view";

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default async function CalendrierPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("prenom, nom, role, photo_url, is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const windowEnd = new Date(now.getFullYear(), now.getMonth() + 3, 0);
  const startStr = ymd(windowStart);
  const endStr = ymd(windowEnd);

  const peutConduire = profile.role === "conducteur" || profile.role === "les_deux";
  const peutVoyager = profile.role === "passager" || profile.role === "les_deux";

  let mesTrajets: CalendrierConducteurTrajet[] = [];
  if (peutConduire) {
    const { data } = await supabase
      .from("trajets")
      .select(
        `
        id, depart_adresse, heure_depart, sens,
        cultes (libelle, heure),
        trajets_instances (
          id, date, annule_par_conducteur,
          reservations ( id, statut )
        )
      `,
      )
      .eq("conducteur_id", user.id)
      .eq("actif", true)
      .gte("trajets_instances.date", startStr)
      .lte("trajets_instances.date", endStr);
    mesTrajets = (data ?? []) as unknown as CalendrierConducteurTrajet[];
  }

  let mesReservations: CalendrierPassagerReservation[] = [];
  if (peutVoyager) {
    const { data } = await supabase
      .from("reservations")
      .select(
        `
        id, statut, sens, pickup_adresse,
        trajets_instances!inner (
          id, date,
          trajets (
            depart_adresse, heure_depart,
            cultes (libelle, heure),
            conducteur_id
          )
        )
      `,
      )
      .eq("passager_id", user.id)
      .gte("trajets_instances.date", startStr)
      .lte("trajets_instances.date", endStr);
    type ResaCal = {
      trajets_instances: { trajets: { conducteur_id?: string } | null } | null;
    };
    const brutes = (data ?? []) as unknown as ResaCal[];
    // Prénom du conducteur via la vue publique (pas de lien requis).
    const identites = await chargerIdentites(
      supabase,
      brutes.map((r) => r.trajets_instances?.trajets?.conducteur_id),
    );
    mesReservations = brutes.map((r) => {
      const tr = r.trajets_instances?.trajets;
      if (!r.trajets_instances || !tr) return r;
      const p = tr.conducteur_id ? identites.get(tr.conducteur_id) : undefined;
      return {
        ...r,
        trajets_instances: {
          ...r.trajets_instances,
          trajets: { ...tr, conducteur: p ? { prenom: p.prenom } : null },
        },
      };
    }) as unknown as CalendrierPassagerReservation[];
  }

  return (
    <>
      <AppHeader
        title="Calendrier"
        back={{ href: "/dashboard" }}
        user={{
          prenom: profile.prenom,
          nom: profile.nom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        <p className="mb-6 text-base text-ardoise-pale dark:text-slate-400">
          Tes trajets du mois, d&apos;un coup d&apos;œil. Touche un jour pour voir le détail.
        </p>
        <CalendrierView
          trajets={mesTrajets}
          reservations={mesReservations}
          initialYear={now.getFullYear()}
          initialMonth={now.getMonth()}
        />

        <div className="mt-8 flex justify-center sm:hidden">
          <LienSignalerBug />
        </div>
      </main>
      <BottomNav peutConduire={peutConduire} peutVoyager={peutVoyager} />
    </>
  );
}
