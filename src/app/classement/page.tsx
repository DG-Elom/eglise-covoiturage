import Link from "next/link";
import { redirect } from "next/navigation";
import { HeartHandshake } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { LienSignalerBug } from "@/components/bug-report-button";
import { Avatar } from "@/components/avatar";
import { Card, EmptyState, buttonVariants } from "@/components/ui";
import { computeTopScore, type RawStats } from "@/lib/top-score";
import { ordreAlphabetique, phraseMerci } from "@/lib/classement";
import type { TopConducteur } from "@/app/api/top-conducteurs/route";

export const metadata = {
  title: "Merci à nos conducteurs",
};

/**
 * Page « Merci » : les conducteurs qui ont pris la route ce mois-ci, par ordre
 * alphabétique. Ni podium, ni médaille, ni numéro de rang : on remercie, on ne
 * compare pas. L'URL /classement est gardée pour les liens existants.
 */
export default async function ClassementPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("prenom, nom, photo_url, is_admin, role")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  const { data: statsRows } = await supabase
    .from("user_top_score")
    .select(
      "user_id, trajets_proposes, demandes_recues, demandes_acceptees, passagers_transportes, km_detour_consenti, median_minutes_reponse, taux_acceptation",
    );

  const raw: RawStats[] = (statsRows ?? []).map((r) => ({
    user_id: r.user_id,
    trajets_proposes: Number(r.trajets_proposes ?? 0),
    demandes_recues: Number(r.demandes_recues ?? 0),
    demandes_acceptees: Number(r.demandes_acceptees ?? 0),
    passagers_transportes: Number(r.passagers_transportes ?? 0),
    km_detour_consenti: Number(r.km_detour_consenti ?? 0),
    median_minutes_reponse:
      r.median_minutes_reponse !== null && r.median_minutes_reponse !== undefined
        ? Number(r.median_minutes_reponse)
        : null,
    taux_acceptation:
      r.taux_acceptation !== null && r.taux_acceptation !== undefined
        ? Number(r.taux_acceptation)
        : null,
  }));

  const scored = computeTopScore(raw);

  let entries: TopConducteur[] = [];
  if (scored.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles_public")
      .select("id, prenom, nom, photo_url")
      .in(
        "id",
        scored.map((r) => r.user_id),
      );

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    const conducteurs: TopConducteur[] = scored
      .map((row): TopConducteur | null => {
        const p = profileMap.get(row.user_id);
        if (!p) return null;
        return {
          id: row.user_id,
          prenom: p.prenom,
          nom: p.nom,
          photoUrl: p.photo_url,
          passagersTransportes: row.passagers_transportes,
          kmDetourConsenti: row.km_detour_consenti,
          trajetsProposes: row.trajets_proposes,
        };
      })
      .filter((c): c is TopConducteur => c !== null);

    entries = ordreAlphabetique(conducteurs);
  }

  const peutConduire = profile.role === "conducteur" || profile.role === "les_deux";

  return (
    <>
      <AppHeader
        title="Merci"
        back={{ href: "/dashboard", label: "Accueil" }}
        user={{
          prenom: profile.prenom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-or-100 text-or-texte dark:bg-yellow-950/40 dark:text-yellow-300"
          >
            <HeartHandshake className="size-6" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">
              Merci à nos conducteurs
            </h2>
            <p className="mt-1 text-base text-ardoise-pale dark:text-slate-400">
              Ce mois-ci, ils ont pris la route pour la famille. Un grand merci à chacun !
            </p>
          </div>
        </div>

        {entries.length === 0 ? (
          <Card>
            <EmptyState
              icon={<HeartHandshake className="size-8" aria-hidden="true" />}
              title="Le mois commence"
              description="Propose un trajet et emmène un frère ou une sœur au culte : ton prénom apparaîtra ici."
              action={
                peutConduire ? (
                  <Link href="/trajets/nouveau" className={buttonVariants()}>
                    Proposer un trajet
                  </Link>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {entries.map((entry) => (
              <MerciLigne key={entry.id} entry={entry} />
            ))}
          </ul>
        )}

        <div className="mt-8 flex justify-center sm:hidden">
          <LienSignalerBug />
        </div>
      </main>
      <BottomNav
        peutConduire={peutConduire}
        peutVoyager={profile.role === "passager" || profile.role === "les_deux"}
      />
    </>
  );
}

function MerciLigne({ entry }: { entry: TopConducteur }) {
  return (
    <li>
      <Link
        href={`/u/${entry.id}`}
        className="flex min-h-11 items-center gap-3 rounded-carte border border-creme-200 bg-white px-4 py-3 shadow-douce transition hover:bg-creme-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
      >
        <Avatar photoUrl={entry.photoUrl} prenom={entry.prenom} nom={entry.nom} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-ardoise dark:text-slate-100">
            {entry.prenom} {entry.nom}
          </p>
          <p className="truncate text-sm text-ardoise-pale dark:text-slate-400">
            {phraseMerci(entry)}
          </p>
        </div>
      </Link>
    </li>
  );
}
