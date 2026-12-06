"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  MapPin,
  Phone,
  Users,
  Check,
  X,
  Navigation,
  Trash2,
  CalendarPlus,
  Pencil,
  MessageCircle,
  MessageSquareText,
  Star,
  Clock,
  Heart,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";
import { defaultNavApp, buildNavUrl } from "@/lib/navigation";
import { notify } from "@/lib/notify";
import { annulerTrajet, messageErreurAnnulation } from "@/lib/annulation-client";
import { resumeMotif } from "@/lib/annulation";
import { MotifAnnulationModal, type ChoixMotif } from "@/components/motif-annulation-modal";

import { confirmToast } from "@/lib/confirm";
import { humanizeApiError } from "@/lib/errors";
import { formatProgramme } from "@/lib/dates";
import { ReportButton } from "@/components/report-button";
import { OptimizedRouteCard } from "@/components/optimized-route-card";
import { ConducteurTracking } from "@/components/conducteur-tracking";
import { RateTripModal } from "@/components/rate-trip-modal";
import { ProfileRatingBadge } from "@/components/profile-rating-badge";
import { SendThanksModal } from "@/components/send-thanks-modal";
import { Badge, Button, EmptyState, SeatDots, buttonVariants } from "@/components/ui";
import { MERCI_PREVENIR, apercuPrevenus, resumePlaces } from "@/lib/conducteur-ui";
import { vibrationLegere } from "@/lib/confettis";
import { DemandeActions } from "./demande-actions";

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const JOURS_LONGS = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
];
const SENS_LABEL: Record<string, string> = {
  aller: "Aller",
  retour: "Retour",
  aller_retour: "Aller-retour",
};

export type ConducteurTrajet = {
  id: string;
  depart_adresse: string;
  sens: "aller" | "retour" | "aller_retour";
  places_total: number;
  rayon_detour_km: number;
  heure_depart: string;
  cultes: {
    libelle: string;
    /** nullable depuis v42 */
    jour_semaine: number | null;
    jours_semaine?: number[];
    date_debut?: string | null;
    date_fin?: string | null;
    heure: string;
  } | null;
  trajets_instances: Array<{
    id: string;
    date: string;
    annule_par_conducteur: boolean;
    reservations: Array<{
      id: string;
      statut: "pending" | "accepted" | "refused" | "cancelled" | "completed" | "no_show";
      sens: "aller" | "retour";
      pickup_adresse: string;
      demande_le: string;
      annulee_par?: "passager" | "conducteur" | null;
      motif_annulation?: string | null;
      motif_annulation_detail?: string | null;
      passager: {
        id: string;
        prenom: string;
        nom: string;
        /** Null hors lien actif (RLS v48). */
        telephone: string | null;
        photo_url: string | null;
      } | null;
    }>;
  }>;
};

export type RatingInfo = { avg: number | null; count: number };

export function ConducteurSection({
  trajets,
  alreadyRatedIds,
  passagerRatings,
  myPrenom,
}: {
  trajets: ConducteurTrajet[];
  alreadyRatedIds: string[];
  passagerRatings: Map<string, RatingInfo>;
  myPrenom: string;
}) {
  if (trajets.length === 0) {
    return (
      <EmptyState
        className="mt-3 rounded-carte border border-dashed border-creme-300 bg-white dark:border-slate-700 dark:bg-slate-900"
        icon={<Users className="size-8" strokeWidth={2} />}
        title="Pas encore de trajet proposé"
        description="Quand tu proposeras des places, tes passagers apparaîtront ici."
      />
    );
  }

  return (
    <div className="mt-3 space-y-4">
      {trajets.map((t) => (
        <TrajetCard
          key={t.id}
          trajet={t}
          alreadyRatedIds={alreadyRatedIds}
          passagerRatings={passagerRatings}
          myPrenom={myPrenom}
        />
      ))}
    </div>
  );
}

function TrajetCard({
  trajet,
  alreadyRatedIds,
  passagerRatings,
  myPrenom,
}: {
  trajet: ConducteurTrajet;
  alreadyRatedIds: string[];
  passagerRatings: Map<string, RatingInfo>;
  myPrenom: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const instances = [...trajet.trajets_instances]
    .filter((i) => !i.annule_par_conducteur)
    .filter(
      (i) =>
        i.date >= today ||
        i.reservations.some((r) => r.statut === "accepted" || r.statut === "completed"),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  // Combien de dates futures réellement programmées (non annulées) ? Sert à
  // décider d'afficher le nudge « reproduire ». Le cron generer_trajets_instances
  // matérialise normalement 30 j, mais peut ne pas avoir tourné, ou des dates
  // peuvent avoir été annulées.
  const futureInstancesCount = instances.filter((i) => i.date >= today).length;

  const passagersAPrevenir = instances
    .filter((i) => i.date >= today)
    .flatMap((i) => i.reservations)
    .filter((r) => r.statut === "pending" || r.statut === "accepted").length;

  // Annulation de tout le trajet : dates futures annulées, trajet désactivé,
  // passagers prévenus (in-app + push + e-mail) avec le motif, côté serveur.
  async function deleteTrajet(choix: ChoixMotif) {
    setDeleting(true);
    const res = await annulerTrajet(trajet.id, choix);
    setDeleting(false);
    if (!res.ok) {
      toast.error(messageErreurAnnulation(res.error));
      return;
    }
    setShowDeleteModal(false);
    toast.success(
      res.count > 0
        ? `Trajet supprimé, ${res.count} réservation(s) annulée(s) et passagers prévenus`
        : "Trajet supprimé",
    );
    router.refresh();
  }

  async function repeatNextWeeks() {
    setRepeating(true);
    const res = await fetch(`/api/trajets/${trajet.id}/repeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weeks: 4 }),
    });
    setRepeating(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(body.error ?? "Erreur");
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { created?: number };
    const created = body.created ?? 0;
    if (created === 0) {
      toast.message("Les 4 prochaines semaines sont déjà programmées.");
    } else {
      toast.success(
        `${created} date${created > 1 ? "s" : ""} ajoutée${created > 1 ? "s" : ""} !`,
      );
    }
    router.refresh();
  }

  const jourLabel =
    trajet.cultes && trajet.cultes.jour_semaine != null
      ? JOURS_LONGS[trajet.cultes.jour_semaine]
      : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-medium">{trajet.cultes?.libelle ?? "—"}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {trajet.cultes && formatProgramme({
                jours_semaine: trajet.cultes.jours_semaine ?? [],
                date_debut: trajet.cultes.date_debut ?? null,
                date_fin: trajet.cultes.date_fin ?? null,
                jour_semaine: trajet.cultes.jour_semaine,
              })} ·{" "}
              {trajet.cultes?.heure.slice(0, 5)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              · {SENS_LABEL[trajet.sens]} · {trajet.places_total} place(s)
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Départ à <strong>{trajet.heure_depart.slice(0, 5)}</strong>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="size-3" />
            <span className="truncate">{trajet.depart_adresse}</span>
          </div>
        </div>
        {/* Actions du trajet entier, en libellés texte (cibles ≥ 44 px), comme
            « Modifier » / « Je ne peux plus » sur chaque date. */}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="secondaire"
            size="sm"
            onClick={repeatNextWeeks}
            loading={repeating}
            title="Ajouter ce trajet aux 4 prochaines semaines"
          >
            {!repeating && <CalendarPlus className="size-4" aria-hidden="true" />}
            Répéter 4 semaines
          </Button>
          <Link
            href={`/trajets/${trajet.id}/edit`}
            aria-label="Modifier ce trajet"
            className={buttonVariants({ variant: "secondaire", size: "sm" })}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Modifier
          </Link>
          <Button
            variant="fantome"
            size="sm"
            onClick={() => setShowDeleteModal(true)}
            disabled={deleting}
            aria-label="Supprimer ce trajet"
            className="text-erreur-texte hover:bg-erreur-fond dark:text-red-400 dark:hover:bg-slate-800"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Supprimer
          </Button>
        </div>
      </div>

      <MotifAnnulationModal
        open={showDeleteModal}
        role="conducteur"
        titre="Supprimer ce trajet ?"
        description={
          passagersAPrevenir > 0
            ? `Toutes les dates à venir seront annulées. ${passagersAPrevenir} réservation(s) : les passagers seront prévenus avec ton motif.`
            : "Toutes les dates à venir seront annulées."
        }
        confirmLabel="Supprimer le trajet"
        loading={deleting}
        onConfirm={(c) => void deleteTrajet(c)}
        onClose={() => setShowDeleteModal(false)}
      />

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {instances.map((inst) => (
          <InstanceBlock
            key={inst.id}
            trajetId={trajet.id}
            instance={inst}
            placesTotal={trajet.places_total}
            departAdresse={trajet.depart_adresse}
            heureDepart={trajet.heure_depart}
            alreadyRatedIds={alreadyRatedIds}
            passagerRatings={passagerRatings}
            myPrenom={myPrenom}
          />
        ))}
        {instances.length === 0 && (
          <p className="px-4 py-3 text-sm text-slate-500">Aucune date à venir.</p>
        )}
        {futureInstancesCount < 4 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/60 px-4 py-3 dark:bg-emerald-950/20">
            <p className="text-xs text-emerald-900 dark:text-emerald-200">
              {jourLabel
                ? `Tu fais ça chaque ${jourLabel} ? Programme les 4 prochaines semaines en un clic.`
                : "Programme les 4 prochaines semaines en un clic."}
            </p>
            <button
              type="button"
              onClick={repeatNextWeeks}
              disabled={repeating}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition"
            >
              <CalendarPlus className="size-3.5" />
              {repeating ? "..." : "Reproduire 4 semaines"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InstanceBlock({
  trajetId,
  instance,
  placesTotal,
  departAdresse,
  heureDepart,
  alreadyRatedIds,
  passagerRatings,
  myPrenom,
}: {
  trajetId: string;
  instance: ConducteurTrajet["trajets_instances"][number];
  placesTotal: number;
  departAdresse: string;
  heureDepart: string;
  alreadyRatedIds: string[];
  passagerRatings: Map<string, RatingInfo>;
  myPrenom: string;
}) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const activeReservations = instance.reservations.filter(
    (r) => r.statut === "pending" || r.statut === "accepted",
  );
  const completedReservations = instance.reservations.filter(
    (r) => r.statut === "completed",
  );
  // Annulations par le passager : visibles avec leur motif (trace in-app).
  const annuleesParPassager = instance.reservations.filter(
    (r) => r.statut === "cancelled" && r.annulee_par === "passager",
  );
  const acceptees = activeReservations.filter((r) => r.statut === "accepted").length;
  const enAttente = activeReservations.length - acceptees;
  const today = new Date().toISOString().slice(0, 10);
  const isPast = instance.date < today;
  const dateLabel = new Date(instance.date).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  // Les instances passées sont repliées par défaut : on garde l'accès aux
  // actions post-trajet (noter, remercier) sans empiler des blocs entiers.
  const [expanded, setExpanded] = useState(!isPast);
  const totalToShow = activeReservations.length + completedReservations.length;

  // Annulation d'une date : motif obligatoire, passagers prévenus côté serveur.
  async function cancelDate(choix: ChoixMotif) {
    setCancelling(true);
    const res = await annulerTrajet(trajetId, choix, [instance.id]);
    setCancelling(false);
    if (!res.ok) {
      toast.error(messageErreurAnnulation(res.error));
      return;
    }
    setShowCancelModal(false);
    toast.success(MERCI_PREVENIR, {
      description:
        res.count > 0
          ? `Date annulée, ${res.count} passager${res.count > 1 ? "s" : ""} prévenu${res.count > 1 ? "s" : ""}.`
          : "Date annulée.",
    });
    router.refresh();
  }

  const allDisplayed = [...activeReservations, ...completedReservations];

  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-base">
        {isPast ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex flex-1 items-center gap-1.5 text-left font-medium capitalize text-slate-500 hover:text-slate-700 transition dark:text-slate-400 dark:hover:text-slate-200"
            aria-expanded={expanded}
          >
            {expanded ? (
              <ChevronDown className="size-3.5 shrink-0" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0" />
            )}
            <span>{dateLabel}</span>
            {!expanded && totalToShow > 0 && (
              <span className="ml-1 text-xs font-normal text-slate-400 normal-case dark:text-slate-500">
                · {totalToShow} passager{totalToShow > 1 ? "s" : ""}
              </span>
            )}
          </button>
        ) : (
          <span className="flex items-center gap-1.5 font-medium capitalize">
            <Calendar className="size-3.5 text-slate-400 dark:text-slate-500" />
            {dateLabel}
          </span>
        )}
        <div className="flex items-center gap-2">
          {!isPast && enAttente > 0 && (
            <Badge tone="attente" className="text-xs">
              {enAttente} à traiter
            </Badge>
          )}
        </div>
      </div>

      {/* Compteur B12 : les demandes en attente occupent aussi une place. */}
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <SeatDots total={placesTotal} prises={acceptees} enAttente={enAttente} size="sm" />
        <span className="text-sm text-ardoise-doux dark:text-slate-300">
          {resumePlaces(placesTotal, acceptees, enAttente)}
        </span>
      </div>

      {!isPast && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Link
            href={`/trajets/${trajetId}/edit`}
            aria-label={`Modifier, ${dateLabel}`}
            className={buttonVariants({ variant: "secondaire", size: "sm" })}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Modifier
          </Link>
          <Button
            variant="secondaire"
            size="sm"
            onClick={() => setShowCancelModal(true)}
            disabled={cancelling}
            aria-label={`Je ne peux plus, ${dateLabel}`}
            className="text-corail-texte dark:text-orange-300"
          >
            Je ne peux plus
          </Button>
        </div>
      )}

      <MotifAnnulationModal
        open={showCancelModal}
        role="conducteur"
        titre={`Tu ne peux plus le ${dateLabel} ?`}
        description={`Pas de souci, ça arrive. ${apercuPrevenus(
          activeReservations.map((r) => r.passager?.prenom),
        )}`}
        confirmLabel="Prévenir et retirer la date"
        loading={cancelling}
        onConfirm={(c) => void cancelDate(c)}
        onClose={() => setShowCancelModal(false)}
      />

      {(!isPast || expanded) && (
        <>
          {!isPast && instance.date === today && activeReservations.some((r) => r.statut === "accepted") && (
            <div className="mt-2 flex">
              <ConducteurTracking trajetInstanceId={instance.id} />
            </div>
          )}

          {!isPast && acceptees > 0 && (
            <div className="mt-3">
              <OptimizedRouteCard
                conducteurAdresse={departAdresse}
                heureDepart={heureDepart}
                passengers={activeReservations
                  .filter((r) => r.statut === "accepted" && r.passager)
                  .map((r) => ({
                    reservationId: r.id,
                    prenom: r.passager?.prenom ?? "",
                    nom: r.passager?.nom ?? "",
                    photoUrl: r.passager?.photo_url ?? null,
                    pickupAdresse: r.pickup_adresse,
                  }))}
                eglisePos={{ lat: 49.146943, lng: 6.175955 }}
                egliseLabel="ICC Metz"
              />
            </div>
          )}

          {allDisplayed.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">Aucune demande pour cette date.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {allDisplayed.map((r) => (
                <ReservationRow
                  key={r.id}
                  reservation={r}
                  isPast={isPast}
                  initiallyRated={alreadyRatedIds.includes(r.id)}
                  passagerRating={r.passager ? passagerRatings.get(r.passager.id) : undefined}
                  myPrenom={myPrenom}
                />
              ))}
            </ul>
          )}

          {!isPast && annuleesParPassager.length > 0 && (
            <ul className="mt-2 space-y-1">
              {annuleesParPassager.map((r) => {
                const motif = resumeMotif(r.motif_annulation, r.motif_annulation_detail);
                return (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400"
                  >
                    <span className="line-through">{r.passager?.prenom ?? "Un passager"}</span>
                    <span>
                      a annulé{motif ? ` · ${motif}` : ""}
                    </span>
                    <Link
                      href={`/messages/${r.id}`}
                      className="inline-flex items-center gap-1 text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
                    >
                      <MessageCircle className="size-3" />
                      Message
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ReservationRow({
  reservation,
  isPast,
  initiallyRated,
  passagerRating,
  myPrenom,
}: {
  reservation: ConducteurTrajet["trajets_instances"][number]["reservations"][number];
  isPast: boolean;
  initiallyRated: boolean;
  passagerRating?: RatingInfo;
  myPrenom: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<
    "accept" | "refuse" | "completed" | "no_show" | "revert" | null
  >(null);
  const [rated, setRated] = useState(initiallyRated);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showThanksModal, setShowThanksModal] = useState(false);

  async function update(statut: "accepted" | "refused", action: "accept" | "refuse") {
    setLoading(action);

    if (statut === "accepted") {
      // Route dédiée : update + push aux passagers auto-refusés si trajet devient plein
      const res = await fetch(`/api/reservations/${reservation.id}/accept`, {
        method: "POST",
      });
      setLoading(null);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Erreur");
        return;
      }
      vibrationLegere();
      void notify("reservation_accepted", reservation.id);
      toast.success("Demande acceptée");
      router.refresh();
      return;
    }

    // Refus : route dédiée (symétrique avec l'acceptation)
    const res = await fetch(`/api/reservations/${reservation.id}/refuse`, {
      method: "POST",
    });
    setLoading(null);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(body.error ?? "Erreur");
      return;
    }
    void notify("reservation_refused", reservation.id);
    toast.success("Demande refusée");
    router.refresh();
  }

  async function revertToPending() {
    const ok = await confirmToast(
      "Remettre cette réservation en attente ? Le passager devra à nouveau être confirmé.",
      { confirmLabel: "Remettre en attente" },
    );
    if (!ok) return;
    setLoading("revert");
    const res = await fetch(`/api/reservations/${reservation.id}/revert`, {
      method: "POST",
    });
    setLoading(null);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(body.error ?? "Erreur");
      return;
    }
    toast.success("Remise en attente");
    router.refresh();
  }

  async function markFinal(statut: "completed" | "no_show") {
    setLoading(statut);
    const supabase = createClient();
    const { error } = await supabase
      .from("reservations")
      .update({ statut } as never)
      .eq("id", reservation.id);
    setLoading(null);
    if (error) {
      toast.error(humanizeApiError(error));
      return;
    }
    toast.success(statut === "completed" ? "Marqué comme effectué" : "Marqué pas venu");
    router.refresh();
  }

  const passager = reservation.passager;
  if (!passager) return null;

  return (
    <li className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex items-start gap-2">
          <Avatar
            userId={passager.id}
            photoUrl={passager.photo_url}
            prenom={passager.prenom}
            nom={passager.nom}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium">
                {passager.prenom} {passager.nom}
              </span>
              {passagerRating && passagerRating.count > 0 && (
                <ProfileRatingBadge
                  avg={passagerRating.avg}
                  count={passagerRating.count}
                  size="sm"
                />
              )}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1">
              <MapPin className="size-3" />
              <span className="truncate">{reservation.pickup_adresse}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {reservation.sens === "aller" ? "Aller" : "Retour"}
            </div>
          </div>
        </div>

        {reservation.statut === "pending" ? (
          <DemandeActions
            prenom={passager.prenom}
            loading={loading === "accept" ? "accept" : loading === "refuse" ? "refuse" : null}
            disabled={loading !== null}
            onAccept={() => update("accepted", "accept")}
            onRefuse={() => update("refused", "refuse")}
          />
        ) : reservation.statut === "completed" ? (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            Terminée
          </span>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
              Acceptée
            </span>
            {!isPast && (
              <button
                type="button"
                onClick={revertToPending}
                disabled={loading !== null}
                title="Remettre en attente"
                className="inline-flex size-6 items-center justify-center rounded-md text-slate-400 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50 transition dark:text-slate-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
              >
                {loading === "revert" ? (
                  <span className="text-[10px]">…</span>
                ) : (
                  <Clock className="size-3.5" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {reservation.statut === "accepted" && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
          {passager.telephone && (
            <>
              <a
                href={`tel:${passager.telephone}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50 transition dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Phone className="size-3" />
                {passager.telephone}
              </a>
              <a
                href={`sms:${passager.telephone}?body=${encodeURIComponent(
                  `Bonjour ${passager.prenom}, c'est ${myPrenom} pour notre covoiturage ICC Metz 🚗`,
                )}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50 transition dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <MessageSquareText className="size-3" />
                SMS
              </a>
            </>
          )}
          <Link
            href={`/messages/${reservation.id}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50 transition dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <MessageCircle className="size-3" />
            Discuter
          </Link>
          <NavLink address={reservation.pickup_adresse} />
          <ReportButton
            reservationId={reservation.id}
            cibleId={passager.id}
            cibleNom={`${passager.prenom} ${passager.nom}`}
          />
          {isPast && (
            <>
              <button
                type="button"
                onClick={() => markFinal("completed")}
                disabled={loading !== null}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/40"
              >
                {loading === "completed" ? "..." : <Check className="size-3" />}
                Effectué
              </button>
              <button
                type="button"
                onClick={() => markFinal("no_show")}
                disabled={loading !== null}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-700 hover:bg-red-100 disabled:opacity-50 transition dark:border-red-800 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/40"
              >
                {loading === "no_show" ? "..." : <X className="size-3" />}
                Pas venu
              </button>
            </>
          )}
        </div>
      )}

      {reservation.statut === "completed" && (
        <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800 flex flex-wrap gap-2">
          {!rated && (
            <button
              type="button"
              onClick={() => setShowRateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800 hover:bg-amber-100 transition dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/40"
            >
              <Star className="size-3" />
              Noter ce passager
            </button>
          )}
          {passager && (
            <button
              type="button"
              onClick={() => setShowThanksModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 hover:bg-emerald-100 transition dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/40"
            >
              <Heart className="size-3" />
              Remercier
            </button>
          )}
        </div>
      )}

      {showRateModal && (
        <RateTripModal
          reservationId={reservation.id}
          otherPrenom={passager.prenom}
          otherName={`${passager.prenom} ${passager.nom}`}
          otherAvatarUrl={passager.photo_url}
          onClose={() => setShowRateModal(false)}
          onDone={() => {
            setShowRateModal(false);
            setRated(true);
          }}
        />
      )}

      {showThanksModal && passager && (
        <SendThanksModal
          reservationId={reservation.id}
          destinataire={{
            id: passager.id,
            prenom: passager.prenom,
            nom: passager.nom,
          }}
          open={showThanksModal}
          onClose={() => setShowThanksModal(false)}
        />
      )}
    </li>
  );
}

function NavLink({ address }: { address: string }) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  async function getCoords() {
    if (coords) return coords;
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
      address,
    )}.json?access_token=${token}&limit=1`;
    const res = await fetch(url);
    const data = await res.json();
    const c = data.features?.[0]?.center;
    if (!c) {
      toast.error("Adresse introuvable");
      return null;
    }
    const next = { lng: c[0], lat: c[1] };
    setCoords(next);
    return next;
  }

  async function open() {
    const c = await getCoords();
    if (!c) return;
    window.open(buildNavUrl(defaultNavApp(), c.lat, c.lng), "_blank");
  }

  return (
    <button
      type="button"
      onClick={open}
      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs text-white hover:bg-slate-800 transition"
    >
      <Navigation className="size-3" />
      Itinéraire
    </button>
  );
}

export { Users };
