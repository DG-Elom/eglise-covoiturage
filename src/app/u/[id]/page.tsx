import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowLeft,
  Car,
  HeartHandshake,
  Phone,
  ShieldAlert,
  ShieldCheck,
  CalendarClock,
  Route,
  Ticket,
} from "lucide-react";
import { Badge, Card, EmptyState, SectionTitle, buttonVariants } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { Avatar } from "@/components/avatar";
import { ProfileLink } from "@/components/profile-link";

type Props = {
  params: Promise<{ id: string }>;
};

const ROLE_LABEL: Record<string, string> = {
  conducteur: "Conducteur",
  passager: "Passager",
  les_deux: "Conducteur & passager",
};

export default async function PublicProfilePage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const { isAdmin } = await getViewer();

  // Vue publique : prénom, initiale du nom, photo, rôle, bio (v48). Le nom
  // complet et les coordonnées ne sont lus que pour l'admin, plus bas.
  const { data: profilPublic } = await supabase
    .from("profiles_public")
    .select("id, prenom, nom, photo_url, role, bio")
    .eq("id", id)
    .maybeSingle();

  if (!profilPublic) notFound();
  let profile = profilPublic;

  // Données réservées à l'admin : contact, modération, ancienneté, véhicule, activité.
  let adminData:
    | null
    | {
        telephone: string;
        created_at: string;
        suspended: boolean;
        suspended_reason: string | null;
        is_admin: boolean;
        voiture_modele: string | null;
        voiture_couleur: string | null;
        voiture_plaque: string | null;
        nbTrajets: number;
        nbReservations: number;
      } = null;

  if (isAdmin) {
    // RLS (migration_v12_admin_rls) : profiles, trajets ET reservations ont
    // chacun une policy is_admin() → l'admin lit ces données pour n'importe
    // quel membre, sous sa propre session (clé anon + RLS).
    const [{ data: full }, { count: nbTrajets }, { count: nbReservations }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select(
            "nom, telephone, created_at, suspended, suspended_reason, is_admin, voiture_modele, voiture_couleur, voiture_plaque",
          )
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("trajets")
          .select("id", { count: "exact", head: true })
          .eq("conducteur_id", id),
        supabase
          .from("reservations")
          .select("id", { count: "exact", head: true })
          .eq("passager_id", id),
      ]);

    if (full) {
      profile = { ...profilPublic, nom: full.nom };
      adminData = {
        telephone: full.telephone,
        created_at: full.created_at,
        suspended: full.suspended,
        suspended_reason: full.suspended_reason,
        is_admin: full.is_admin,
        voiture_modele: full.voiture_modele,
        voiture_couleur: full.voiture_couleur,
        voiture_plaque: full.voiture_plaque,
        nbTrajets: nbTrajets ?? 0,
        nbReservations: nbReservations ?? 0,
      };
    }
  }

  const { data: thanks } = await supabase
    .from("thanks")
    .select("id, message, created_at, auteur_id")
    .eq("destinataire_id", id)
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(20);

  const auteurIds = [...new Set((thanks ?? []).map((t) => t.auteur_id))];

  const auteurMap = new Map<string, { prenom: string; photo_url: string | null }>();
  if (auteurIds.length > 0) {
    const { data: auteurs } = await supabase
      .from("profiles_public")
      .select("id, prenom, photo_url")
      .in("id", auteurIds);

    for (const a of auteurs ?? []) {
      auteurMap.set(a.id, { prenom: a.prenom, photo_url: a.photo_url });
    }
  }

  const voiture = adminData
    ? [adminData.voiture_modele, adminData.voiture_couleur]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <main className="min-h-dvh bg-creme px-4 py-8 dark:bg-slate-950">
      <div className="mx-auto max-w-lg">
        <Link
          href="/dashboard"
          className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-bouton px-2 text-base font-medium text-ardoise-doux hover:bg-creme-200 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
          Retour à l&apos;accueil
        </Link>

        <Card className="flex flex-col items-center gap-3 p-6">
          <Avatar
            photoUrl={profile.photo_url}
            prenom={profile.prenom}
            nom={profile.nom}
            size="lg"
          />
          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">
              {profile.prenom} {profile.nom}
            </h1>
            {profile.role && (
              <Badge tone="succes" className="mt-2">
                {ROLE_LABEL[profile.role] ?? profile.role}
              </Badge>
            )}
            {profile.bio && (
              <p className="mx-auto mt-3 max-w-xs text-base text-ardoise-doux dark:text-slate-300">
                « {profile.bio} »
              </p>
            )}
          </div>
        </Card>

        {adminData && (
          <section
            aria-label="Vue admin"
            className="mt-4 rounded-carte border border-emeraude-200 bg-emeraude-50 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emeraude-texte dark:text-emeraude-400">
                <ShieldCheck className="size-4" aria-hidden="true" />
                Vue admin
              </span>
              {adminData.is_admin && <Badge tone="succes">Administrateur</Badge>}
            </div>

            {adminData.suspended && (
              <div className="mb-3 flex items-start gap-2 rounded-bouton border border-red-200 bg-erreur-fond p-3 text-base text-erreur-texte dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <span>
                  Compte suspendu
                  {adminData.suspended_reason ? ` — ${adminData.suspended_reason}` : ""}
                </span>
              </div>
            )}

            <dl className="space-y-2 text-base">
              <div className="flex items-center gap-2 text-ardoise-doux dark:text-slate-300">
                <dt className="shrink-0">
                  <Phone className="size-5 text-ardoise-pale dark:text-slate-400" aria-hidden="true" />
                  <span className="sr-only">Téléphone</span>
                </dt>
                <dd>
                  <a
                    href={`tel:${adminData.telephone}`}
                    className="inline-flex min-h-11 items-center font-semibold text-emeraude-700 underline-offset-4 hover:underline dark:text-emeraude-400"
                  >
                    {adminData.telephone}
                  </a>
                </dd>
              </div>
              {voiture && (
                <div className="flex items-center gap-2 text-ardoise-doux dark:text-slate-300">
                  <dt className="shrink-0">
                    <Car className="size-5 text-ardoise-pale dark:text-slate-400" aria-hidden="true" />
                    <span className="sr-only">Voiture</span>
                  </dt>
                  <dd>
                    {voiture}
                    {adminData.voiture_plaque ? ` (${adminData.voiture_plaque})` : ""}
                  </dd>
                </div>
              )}
              <div className="flex items-center gap-2 text-ardoise-doux dark:text-slate-300">
                <dt className="shrink-0">
                  <CalendarClock className="size-5 text-ardoise-pale dark:text-slate-400" aria-hidden="true" />
                  <span className="sr-only">Ancienneté</span>
                </dt>
                <dd>
                  Membre depuis{" "}
                  {formatDistanceToNow(new Date(adminData.created_at), {
                    locale: fr,
                    addSuffix: false,
                  })}
                </dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-bouton border border-creme-200 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-900">
                <Route className="mx-auto mb-1 size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                <p className="text-lg font-bold text-ardoise dark:text-slate-100">{adminData.nbTrajets}</p>
                <p className="text-sm text-ardoise-pale dark:text-slate-400">trajets proposés</p>
              </div>
              <div className="rounded-bouton border border-creme-200 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-900">
                <Ticket className="mx-auto mb-1 size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                <p className="text-lg font-bold text-ardoise dark:text-slate-100">{adminData.nbReservations}</p>
                <p className="text-sm text-ardoise-pale dark:text-slate-400">réservations</p>
              </div>
            </div>

            <Link
              href="/admin/profiles"
              className={buttonVariants({ variant: "secondaire", fullWidth: true, className: "mt-4" })}
            >
              <ShieldCheck className="size-5" aria-hidden="true" />
              Gérer dans l&apos;administration
            </Link>
          </section>
        )}

        <section className="mt-6">
          <SectionTitle className="mb-3">Mots de remerciement</SectionTitle>

          {!thanks || thanks.length === 0 ? (
            <Card>
              <EmptyState
                icon={<HeartHandshake className="size-8" aria-hidden="true" />}
                title="Pas encore de mot de merci"
                description="Les remerciements des passagers apparaîtront ici."
                className="py-6"
              />
            </Card>
          ) : (
            <ul className="space-y-3">
              {thanks.map((t) => {
                const auteur = auteurMap.get(t.auteur_id);
                const distance = formatDistanceToNow(new Date(t.created_at), {
                  locale: fr,
                  addSuffix: true,
                });

                return (
                  <li
                    key={t.id}
                    className="rounded-carte border border-or-100 bg-or-50 p-4 dark:border-yellow-900/40 dark:bg-yellow-950/20"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <ProfileLink userId={t.auteur_id} enabled={isAdmin}>
                        <span className="flex items-center gap-2">
                          <Avatar
                            photoUrl={auteur?.photo_url ?? null}
                            prenom={auteur?.prenom ?? "?"}
                            nom=""
                            size="sm"
                          />
                          <span className="text-base font-semibold text-ardoise dark:text-slate-100">
                            {auteur?.prenom ?? "Un membre"}
                          </span>
                        </span>
                      </ProfileLink>
                      <span className="text-sm text-ardoise-pale dark:text-slate-400">{distance}</span>
                    </div>
                    <p className="text-base leading-relaxed text-ardoise-doux dark:text-slate-300">
                      {t.message}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
