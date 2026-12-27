import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { RechercheForm } from "./form";
import { deduplicateRecentAddresses } from "./recent-addresses";

export type ConducteurRating = { avg: number | null; count: number };

export default async function RecherchePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Présélection depuis l'accueil : /trajets/recherche?culte=<id>&date=<YYYY-MM-DD>&sens=<aller|retour>.
  const sp = await searchParams;
  const initialCulteId = typeof sp.culte === "string" ? sp.culte : undefined;
  const initialDate =
    typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const initialSens = sp.sens === "aller" || sp.sens === "retour" ? sp.sens : undefined;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, prenom, nom, photo_url, is_admin, role")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  const { data: cultes } = await supabase
    .from("cultes")
    .select("id, libelle, jour_semaine, jours_semaine, date_debut, date_fin, heure")
    .eq("actif", true)
    .order("heure");

  const today = new Date().toISOString().slice(0, 10);

  const { count: trajetsDisponiblesCount } = await supabase
    .from("trajets_instances")
    .select("id", { count: "exact", head: true })
    .eq("annule_par_conducteur", false)
    .gte("date", today);

  const { data: pastReservations } = await supabase
    .from("reservations")
    .select("pickup_adresse")
    .eq("passager_id", profile.id)
    .order("demande_le", { ascending: false })
    .limit(20);

  const recentAddresses = deduplicateRecentAddresses(
    (pastReservations ?? []) as { pickup_adresse: string }[],
  );

  const { data: ratingsData } = await supabase
    .from("trip_ratings")
    .select("rated_id, stars");

  const conducteurRatings: Record<string, ConducteurRating> = {};
  if (ratingsData && ratingsData.length > 0) {
    const grouped: Record<string, number[]> = {};
    for (const row of ratingsData) {
      const arr = grouped[row.rated_id] ?? [];
      arr.push(row.stars);
      grouped[row.rated_id] = arr;
    }
    for (const [userId, stars] of Object.entries(grouped)) {
      const avg = stars.reduce((a, b) => a + b, 0) / stars.length;
      conducteurRatings[userId] = { avg, count: stars.length };
    }
  }

  return (
    <>
      <AppHeader
        title="Trouver un trajet"
        back={{ href: "/dashboard" }}
        user={{
          prenom: profile.prenom,
          nom: profile.nom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5 flex items-start gap-3 rounded-carte border border-emeraude-200 bg-emeraude-50 p-4 dark:border-emerald-800/40 dark:bg-emerald-950/20">
          <Search className="mt-0.5 size-5 shrink-0 text-emeraude-700 dark:text-emerald-400" aria-hidden="true" />
          <div className="text-base">
            <p className="font-semibold text-emeraude-900 dark:text-emerald-100">
              {trajetsDisponiblesCount ?? 0} trajet
              {(trajetsDisponiblesCount ?? 0) > 1 ? "s" : ""} proposé
              {(trajetsDisponiblesCount ?? 0) > 1 ? "s" : ""} à venir
            </p>
            <p className="mt-0.5 text-sm text-emeraude-800 dark:text-emerald-200/80">
              Choisis ton culte, la date et ton adresse : on te montre les
              conducteurs qui passent près de chez toi.
            </p>
          </div>
        </div>
        <RechercheForm
          passagerId={profile.id}
          cultes={cultes ?? []}
          conducteurRatings={conducteurRatings}
          recentAddresses={recentAddresses}
          initialCulteId={initialCulteId}
          initialDate={initialDate}
          initialSens={initialSens}
        />
      </main>
      <BottomNav
        peutConduire={profile.role === "conducteur" || profile.role === "les_deux"}
        peutVoyager={profile.role !== "conducteur"}
      />
    </>
  );
}
