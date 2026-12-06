import Link from "next/link";
import { redirect } from "next/navigation";
import { Car, Search, Plus, AlertCircle, Megaphone, Hand, MapPin, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { LienSignalerBug } from "@/components/bug-report-button";
import { DashboardSoundListener } from "@/components/dashboard-sound-listener";
import { OnlineToggle } from "@/components/online-toggle";
import { Badge, Card, SectionTitle, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ActionCard } from "./action-card";
import { ProchainsCultes } from "./prochains-cultes";
import { RemerciementsSection } from "./remerciements-section";
import { chargerCultesAVenir, chargerMercisRecus, chargerPersonnesAmenees } from "./accueil-data";
import { ConducteurSection, type ConducteurTrajet, type RatingInfo } from "./conducteur-section";
import { PassagerSection, type PassagerReservation } from "./passager-section";
import {
  MesDemandesSection,
  type DemandePassagerRow,
} from "./mes-demandes-section";
import {
  DemandesProchesSection,
  type DemandeProcheRow,
} from "./demandes-proches-section";
import { TopConducteurs } from "@/components/top-conducteurs";
import { chargerIdentites, chargerProfilsAffiches, fusionnerProfil } from "@/lib/profils-publics";
import { distanceDepuisDepartsKm, type DepartConducteur } from "@/lib/demande-distance";
import { extractCoords } from "@/app/api/admin/map-data/_logic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "prenom, nom, role, is_admin, photo_url, available_now, available_until, emergency_contact_name, emergency_contact_phone",
    )
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  const today = new Date().toISOString().slice(0, 10);
  const past14 = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const peutConduire = profile.role === "conducteur" || profile.role === "les_deux";
  const peutVoyager = profile.role === "passager" || profile.role === "les_deux";

  let nbTrajetsActifs = 0;
  if (peutConduire) {
    const { count } = await supabase
      .from("trajets")
      .select("id", { count: "exact", head: true })
      .eq("conducteur_id", user.id)
      .eq("actif", true);
    nbTrajetsActifs = count ?? 0;
  }

  let mesTrajets: ConducteurTrajet[] = [];
  if (peutConduire) {
    const { data } = await supabase
      .from("trajets")
      .select(
        `
        id, depart_adresse, sens, places_total, rayon_detour_km, heure_depart,
        cultes (libelle, jour_semaine, jours_semaine, date_debut, date_fin, heure),
        trajets_instances (
          id, date, annule_par_conducteur,
          reservations (
            id, statut, sens, pickup_adresse, demande_le, passager_id,
            annulee_par, motif_annulation, motif_annulation_detail
          )
        )
      `,
      )
      .eq("conducteur_id", user.id)
      .eq("actif", true)
      .gte("trajets_instances.date", past14);
    type ResaBrute = Omit<
      ConducteurTrajet["trajets_instances"][number]["reservations"][number],
      "passager"
    > & { passager_id: string };
    type TrajetBrut = Omit<ConducteurTrajet, "trajets_instances"> & {
      trajets_instances: Array<
        Omit<ConducteurTrajet["trajets_instances"][number], "reservations"> & {
          reservations: ResaBrute[];
        }
      >;
    };
    const bruts = (data ?? []) as unknown as TrajetBrut[];
    // Identité publique pour tous ; téléphone et nom complet seulement si la
    // RLS les rend (demande en cours ou acceptée sur un de mes trajets).
    const profilsPassagers = await chargerProfilsAffiches(
      supabase,
      bruts.flatMap((t) =>
        (t.trajets_instances ?? []).flatMap((i) => (i.reservations ?? []).map((r) => r.passager_id)),
      ),
    );
    mesTrajets = bruts.map((t) => ({
      ...t,
      trajets_instances: (t.trajets_instances ?? []).map((i) => ({
        ...i,
        reservations: (i.reservations ?? []).map(({ passager_id, ...r }) => {
          const p = profilsPassagers.get(passager_id);
          return {
            ...r,
            passager: p
              ? { id: p.id, prenom: p.prenom, nom: p.nom, telephone: p.telephone, photo_url: p.photo_url }
              : null,
          };
        }),
      })),
    }));
  }

  let alreadyRatedIdsAsConduct: string[] = [];
  const passagerRatings: Map<string, RatingInfo> = new Map();
  if (peutConduire) {
    const { data: myRatings } = await supabase
      .from("trip_ratings")
      .select("reservation_id")
      .eq("rater_id", user.id);
    alreadyRatedIdsAsConduct = (myRatings ?? []).map((r) => r.reservation_id);

    // Dérive la liste des passagers de ce conducteur pour filtrer les notes
    const passagerIdsSet = new Set<string>();
    for (const trajet of mesTrajets) {
      for (const instance of trajet.trajets_instances ?? []) {
        for (const resa of instance.reservations ?? []) {
          const pid = resa.passager?.id;
          if (pid) passagerIdsSet.add(pid);
        }
      }
    }
    const passagerIds = Array.from(passagerIdsSet);

    if (passagerIds.length > 0) {
      const { data: ratingsData } = await supabase
        .from("trip_ratings")
        .select("rated_id, stars")
        .in("rated_id", passagerIds);
      if (ratingsData && ratingsData.length > 0) {
        const grouped = new Map<string, number[]>();
        for (const row of ratingsData) {
          const arr = grouped.get(row.rated_id) ?? [];
          arr.push(row.stars);
          grouped.set(row.rated_id, arr);
        }
        for (const [userId, stars] of grouped.entries()) {
          const avg = stars.reduce((a, b) => a + b, 0) / stars.length;
          passagerRatings.set(userId, { avg, count: stars.length });
        }
      }
    }
  }

  // Accueil : prochains cultes avec l'offre de places, compteur et remerciements.
  const [cultesAVenir, personnesAmenees, mercis] = await Promise.all([
    chargerCultesAVenir(supabase, user.id, new Date()),
    peutConduire ? chargerPersonnesAmenees(supabase, user.id, today) : Promise.resolve(0),
    chargerMercisRecus(supabase, user.id),
  ]);

  // Demandes de passagers en attente de ma réponse sur mes dates à venir.
  const demandesATraiter = mesTrajets
    .flatMap((t) => t.trajets_instances)
    .filter((i) => !i.annule_par_conducteur && i.date >= today)
    .flatMap((i) => i.reservations)
    .filter((r) => r.statut === "pending").length;

  const [{ count: nbConducteurs }, { count: nbPassagers }] = await Promise.all([
    supabase
      .from("profiles_public")
      .select("id", { count: "exact", head: true })
      .in("role", ["conducteur", "les_deux"]),
    supabase
      .from("profiles_public")
      .select("id", { count: "exact", head: true })
      .in("role", ["passager", "les_deux"]),
  ]);
  const ratioBas =
    (nbPassagers ?? 0) >= 3 &&
    (nbConducteurs ?? 0) > 0 &&
    (nbPassagers ?? 0) >= (nbConducteurs ?? 0) * 2;

  let mesDemandes: DemandePassagerRow[] = [];
  if (peutVoyager) {
    const { data } = await supabase
      .from("demandes_passager")
      .select(
        `id, date, sens, pickup_adresse, statut, created_at,
         culte:cultes (libelle, heure)`,
      )
      .eq("passager_id", user.id)
      .gte("date", today)
      .order("date", { ascending: true });
    mesDemandes = (data ?? []) as unknown as DemandePassagerRow[];
  }

  let demandesProches: DemandeProcheRow[] = [];
  if (peutConduire) {
    const [{ data }, { data: departsData }] = await Promise.all([
      supabase
        .from("demandes_passager")
        .select(
          `id, date, sens, pickup_adresse, pickup_position, notes, created_at, passager_id,
           culte:cultes (id, libelle, heure)`,
        )
        .eq("statut", "active")
        .gte("date", today)
        .neq("passager_id", user.id)
        .order("date", { ascending: true }),
      supabase
        .from("trajets")
        .select("culte_id, sens, depart_position")
        .eq("conducteur_id", user.id)
        .eq("actif", true),
    ]);
    const departs: DepartConducteur[] = (
      (departsData ?? []) as unknown as {
        culte_id: string;
        sens: DepartConducteur["sens"];
        depart_position: unknown;
      }[]
    ).map((t) => ({
      culte_id: t.culte_id,
      sens: t.sens,
      position: extractCoords(t.depart_position),
    }));
    const demandesBrutes = (data ?? []) as unknown as (Omit<
      DemandeProcheRow,
      "distance" | "passager"
    > & {
      pickup_position: unknown;
      passager_id: string;
    })[];
    // Demandes ouvertes : aucun lien, identité publique seulement.
    const identitesDemandeurs = await chargerIdentites(
      supabase,
      demandesBrutes.map((d) => d.passager_id),
    );
    demandesProches = demandesBrutes.map(({ pickup_position, passager_id, ...d }) => ({
      ...d,
      passager: (() => {
        const p = fusionnerProfil(passager_id, identitesDemandeurs);
        return p ? { id: p.id, prenom: p.prenom, nom: p.nom, photo_url: p.photo_url } : null;
      })(),
      distance: distanceDepuisDepartsKm(
        {
          position: extractCoords(pickup_position),
          culte_id: d.culte?.id ?? null,
          sens: d.sens,
        },
        departs,
      ),
    }));
  }

  let mesReservations: PassagerReservation[] = [];
  let alreadyRatedIds: string[] = [];
  if (peutVoyager) {
    const { data } = await supabase
      .from("reservations")
      .select(
        `
        id, statut, sens, pickup_adresse, demande_le,
        annulee_par, motif_annulation, motif_annulation_detail,
        trajets_instances!inner (
          id,
          date,
          trajet_id,
          trajets (
            depart_adresse,
            heure_depart,
            cultes (libelle, heure),
            conducteur_id
          )
        )
      `,
      )
      .eq("passager_id", user.id)
      .gte("trajets_instances.date", today)
      .order("demande_le", { ascending: false });
    type TrajetsPass = NonNullable<
      NonNullable<PassagerReservation["trajets_instances"]>["trajets"]
    >;
    type ResaPassBrute = Omit<PassagerReservation, "trajets_instances"> & {
      trajets_instances:
        | (Omit<NonNullable<PassagerReservation["trajets_instances"]>, "trajets"> & {
            trajets: (Omit<TrajetsPass, "conducteur"> & { conducteur_id: string }) | null;
          })
        | null;
    };
    const resasBrutes = (data ?? []) as unknown as ResaPassBrute[];
    // Téléphone du conducteur seulement une fois la demande acceptée (RLS).
    const profilsConducteurs = await chargerProfilsAffiches(
      supabase,
      resasBrutes.map((r) => r.trajets_instances?.trajets?.conducteur_id),
    );
    mesReservations = resasBrutes.map((r) => {
      const ti = r.trajets_instances;
      if (!ti) return { ...r, trajets_instances: null };
      const tr = ti.trajets;
      if (!tr) return { ...r, trajets_instances: { ...ti, trajets: null } };
      const { conducteur_id, ...resteTrajet } = tr;
      return {
        ...r,
        trajets_instances: {
          ...ti,
          trajets: { ...resteTrajet, conducteur: profilsConducteurs.get(conducteur_id) ?? null },
        },
      };
    });

    const { data: ratings } = await supabase
      .from("trip_ratings")
      .select("reservation_id")
      .eq("rater_id", user.id);
    alreadyRatedIds = (ratings ?? []).map((r) => r.reservation_id);
  }

  return (
    <>
      <AppHeader
        user={{
          prenom: profile.prenom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <DashboardSoundListener userId={user.id} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ardoise sm:text-3xl dark:text-slate-100">
            Bonjour {profile.prenom} 👋
          </h1>
          <p className="mt-1 text-base text-ardoise-pale dark:text-slate-400">
            Que Dieu bénisse ta journée.
          </p>
        </div>

        <ProchainsCultes
          cultes={cultesAVenir}
          peutConduire={peutConduire}
          peutVoyager={peutVoyager}
        />

        {/* Raccourcis sur grand écran ; en mobile, la navigation basse les porte. */}
        <div className="hidden gap-3 sm:grid sm:grid-cols-2">
          {peutConduire && (
            <ActionCard
              href="/trajets/nouveau"
              icon={<Plus className="size-5" />}
              title="Proposer un trajet"
              tone="emerald"
            />
          )}
          {peutVoyager && (
            <ActionCard
              href="/trajets/recherche"
              icon={<Search className="size-5" />}
              title="Trouver un trajet"
              tone="slate"
            />
          )}
        </div>

        {ratioBas && peutConduire && (
          <Card className="flex items-start gap-3 border-corail-100 bg-corail-50 dark:border-orange-900/50 dark:bg-orange-950/20">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-corail-texte dark:text-orange-300" aria-hidden="true" />
            <div className="text-base">
              <p className="font-semibold text-ardoise dark:text-slate-100">On manque de conducteurs</p>
              <p className="mt-0.5 text-ardoise-doux dark:text-slate-300">
                {nbPassagers} fidèles cherchent un trajet pour {nbConducteurs}{" "}
                conducteur{(nbConducteurs ?? 0) > 1 ? "s" : ""}. Une place de plus, c&apos;est
                quelqu&apos;un de plus au culte 🙏
              </p>
            </div>
          </Card>
        )}

        {ratioBas && !peutConduire && (
          <Card className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-ardoise-pale" aria-hidden="true" />
            <div className="text-base">
              <p className="font-semibold text-ardoise dark:text-slate-100">Tu as une voiture ?</p>
              <p className="mt-0.5 text-ardoise-doux dark:text-slate-300">
                Beaucoup de fidèles cherchent un trajet. Tu peux passer en mode
                « conducteur » dans{" "}
                <Link href="/profil" className="font-semibold underline underline-offset-2">
                  ton profil
                </Link>
                .
              </p>
            </div>
          </Card>
        )}

        <RemerciementsSection personnesAmenees={personnesAmenees} mercis={mercis} userId={user.id} />

        <section aria-labelledby="titre-mes-trajets" className="space-y-6">
          <SectionTitle>
            <span id="titre-mes-trajets">Mes trajets à venir</span>
          </SectionTitle>

          {peutConduire && (
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
                <Car className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                Je conduis
                {demandesATraiter > 0 && (
                  <Badge tone="attente">
                    {demandesATraiter} demande{demandesATraiter > 1 ? "s" : ""} à traiter
                  </Badge>
                )}
              </h3>
              {nbTrajetsActifs === 0 ? (
                // B14 : bandeau empilé en mobile, bouton pleine largeur.
                <Card className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-1 items-start gap-3">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                    <div className="text-base">
                      <p className="font-semibold text-ardoise dark:text-slate-100">
                        Tu n&apos;as pas encore proposé de trajet
                      </p>
                      <p className="mt-0.5 text-ardoise-doux dark:text-slate-300">
                        Quelques places dans ta voiture peuvent amener un frère ou une sœur au culte.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/trajets/nouveau"
                    className={cn(buttonVariants({ variant: "primaire", size: "md" }), "w-full sm:w-auto")}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Créer mon premier trajet
                  </Link>
                </Card>
              ) : (
                <ConducteurSection
                  trajets={mesTrajets}
                  alreadyRatedIds={alreadyRatedIdsAsConduct}
                  passagerRatings={passagerRatings}
                  myPrenom={profile.prenom}
                />
              )}
              <div className="mt-4">
                <OnlineToggle
                  initialAvailable={!!profile.available_now}
                  initialUntil={profile.available_until}
                />
              </div>
            </div>
          )}

          {peutVoyager && (
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
                <Ticket className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                Mes places réservées
              </h3>
              <PassagerSection
                reservations={mesReservations}
                alreadyRatedIds={alreadyRatedIds}
                emergencyName={profile.emergency_contact_name}
                emergencyPhone={profile.emergency_contact_phone}
                myPrenom={profile.prenom}
                myNom={profile.nom ?? ""}
                myPhotoUrl={profile.photo_url}
              />
            </div>
          )}

          {peutVoyager && mesDemandes.length > 0 && (
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
                <Megaphone className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                Mes demandes publiées
              </h3>
              <MesDemandesSection demandes={mesDemandes} />
            </div>
          )}
        </section>

        {peutConduire && demandesProches.length > 0 && (
          <section aria-labelledby="titre-demandes-proches">
            <h2
              id="titre-demandes-proches"
              className="flex items-center gap-2 text-xl font-bold text-ardoise dark:text-slate-100"
            >
              <Hand className="size-5 text-corail-texte dark:text-orange-300" aria-hidden="true" />
              Fidèles qui cherchent un trajet
              <Badge tone="attente">{demandesProches.length}</Badge>
            </h2>
            <DemandesProchesSection demandes={demandesProches} />
          </section>
        )}

        <TopConducteurs />

        <div className="mt-8 flex justify-center sm:hidden">
          <LienSignalerBug />
        </div>
      </main>
      <BottomNav peutConduire={peutConduire} peutVoyager={peutVoyager} />
    </>
  );
}

