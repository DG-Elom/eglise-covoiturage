import Link from "next/link";
import { redirect } from "next/navigation";
import { Car, Search, Plus, AlertCircle, Megaphone, Hand, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { DashboardSoundListener } from "@/components/dashboard-sound-listener";
import { OnlineToggle } from "@/components/online-toggle";
import { ActionCard } from "./action-card";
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
    const rawReservations: PassagerReservation[] = resasBrutes.map((r) => {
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

    // Fetch subscriptions actives pour enrichir chaque réservation eligible
    const eligibleTrajetIds = rawReservations
      .filter((r) => r.statut === "accepted" || r.statut === "completed")
      .map((r) => r.trajets_instances?.trajet_id)
      .filter((id): id is string => Boolean(id));

    const subsByTrajetSens: Map<string, string> = new Map();
    if (eligibleTrajetIds.length > 0) {
      const { data: subsData } = await supabase
        .from("subscriptions")
        .select("id, trajet_id, sens")
        .eq("passager_id", user.id)
        .eq("actif", true)
        .in("trajet_id", eligibleTrajetIds);

      for (const sub of subsData ?? []) {
        subsByTrajetSens.set(`${sub.trajet_id}:${sub.sens}`, sub.id);
      }
    }

    mesReservations = rawReservations.map((r) => {
      const trajetId = r.trajets_instances?.trajet_id;
      if (!trajetId || (r.statut !== "accepted" && r.statut !== "completed")) {
        return r;
      }
      const subId = subsByTrajetSens.get(`${trajetId}:${r.sens}`);
      return { ...r, subscription: subId ? { id: subId } : null };
    });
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
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        {peutConduire && nbTrajetsActifs === 0 && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
            <Car className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex-1 text-sm">
              <p className="font-medium text-amber-900 dark:text-amber-100">
                Tu n&apos;as pas encore proposé de trajet
              </p>
              <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/90">
                Sans conducteurs, les passagers ne peuvent pas covoiturer.
              </p>
            </div>
            <Link
              href="/trajets/nouveau"
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400"
            >
              <MapPin className="size-3.5" />
              Créer mon premier trajet
            </Link>
          </div>
        )}

        <div className="mb-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Bonjour {profile.prenom} 👋
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Bienvenue sur ton espace de covoiturage.
          </p>
        </div>

        <div className="mt-4">
          <TopConducteurs />
        </div>

        {ratioBas && peutConduire && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-sm">
              <p className="font-medium text-amber-900 dark:text-amber-100">
                Manque de conducteurs
              </p>
              <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/90">
                {nbPassagers} fidèles cherchent un trajet pour seulement {nbConducteurs}{" "}
                conducteur{(nbConducteurs ?? 0) > 1 ? "s" : ""}. Propose tes trajets pour
                aider la famille 🙏
              </p>
            </div>
          </div>
        )}

        {ratioBas && !peutConduire && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-slate-500" />
            <div className="text-sm">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Tu as une voiture ?
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                Beaucoup de fidèles cherchent un trajet. Tu peux passer en mode
                « conducteur » dans <Link href="/profil" className="underline">ton profil</Link>.
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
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

      {peutConduire && (
        <div className="mt-4">
          <OnlineToggle
            initialAvailable={!!profile.available_now}
            initialUntil={profile.available_until}
          />
        </div>
      )}

      {peutConduire && demandesProches.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Hand className="size-5 text-amber-600 dark:text-amber-400" />
            Fidèles qui cherchent un trajet
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {demandesProches.length}
            </span>
          </h2>
          <DemandesProchesSection demandes={demandesProches} />
        </section>
      )}

      {peutConduire && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Car className="size-5 text-emerald-600 dark:text-emerald-400" />
            Mes trajets proposés
          </h2>
          <ConducteurSection
            trajets={mesTrajets}
            alreadyRatedIds={alreadyRatedIdsAsConduct}
            passagerRatings={passagerRatings}
            myPrenom={profile.prenom}
          />
        </section>
      )}

      {peutVoyager && mesDemandes.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Megaphone className="size-5 text-emerald-600 dark:text-emerald-400" />
            Mes demandes publiées
          </h2>
          <MesDemandesSection demandes={mesDemandes} />
        </section>
      )}

      {peutVoyager && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Search className="size-5 text-emerald-600 dark:text-emerald-400" />
            Mes demandes de trajet
          </h2>
          <PassagerSection
            reservations={mesReservations}
            alreadyRatedIds={alreadyRatedIds}
            emergencyName={profile.emergency_contact_name}
            emergencyPhone={profile.emergency_contact_phone}
            myPrenom={profile.prenom}
            myNom={profile.nom ?? ""}
            myPhotoUrl={profile.photo_url}
          />
        </section>
      )}
      </main>
    </>
  );
}

