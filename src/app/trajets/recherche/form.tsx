"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { CarFront, Check, History, MapPin, Megaphone, Route, Search, Users, X } from "lucide-react";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { SavedPlacesButton } from "@/components/saved-places-button";
import { Avatar } from "@/components/avatar";
import { Map, type MapMarker } from "@/components/map";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { GeocodeResult } from "@/lib/mapbox";
import { geocodeAddress } from "@/lib/mapbox";
import { nextOccurrences, nextOccurrencesMulti, occurrencesFromRange, formatDateShort, toDateString, formatProgramme } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { ConducteurRating } from "./page";
import type { TrajetAlternative } from "@/lib/capacity";
import { formatDetour } from "@/lib/detour";
import { humanizeApiError } from "@/lib/errors";
import { excludeOwnTrips, isOwnTrip } from "@/lib/own-trip";
import { TrajetCard, type TrajetCompatible } from "./trajet-card";

type Culte = {
  id: string;
  libelle: string;
  jour_semaine: number | null;
  jours_semaine: number[];
  date_debut: string | null;
  date_fin: string | null;
  heure: string;
};
type Sens = "aller" | "retour";

/** Pastille radio (programme, sens, date) : cible ≥ 44 px, focus clavier visible. */
const choix = (actif: boolean) =>
  cn(
    "flex min-h-11 cursor-pointer flex-col justify-center rounded-bouton border px-3 py-2 text-base transition",
    "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-emeraude-700 has-[input:focus-visible]:ring-offset-2",
    actif
      ? "border-emeraude-700 bg-emeraude-50 text-emeraude-900 dark:border-emeraude-400 dark:bg-emerald-950/40 dark:text-emerald-100"
      : "border-creme-300 bg-white text-ardoise hover:border-emeraude-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500",
  );

export function RechercheForm({
  passagerId,
  cultes,
  conducteurRatings,
  recentAddresses,
  initialCulteId,
  initialDate,
  initialSens,
}: {
  passagerId: string;
  cultes: Culte[];
  conducteurRatings?: Record<string, ConducteurRating>;
  recentAddresses?: string[];
  /** Présélection depuis l'accueil (« Trouver une place » sur un culte). */
  initialCulteId?: string;
  initialDate?: string;
  initialSens?: Sens;
}) {
  const userId = passagerId;
  const router = useRouter();
  const supabase = createClient();
  const ids = useId();
  const adresseId = `${ids}-adresse`;
  const adresseAideId = `${ids}-adresse-aide`;
  const autreDateId = `${ids}-autre-date`;
  const [loading, setLoading] = useState(false);
  const [reserving, setReserving] = useState<string | null>(null);
  const [adresse, setAdresse] = useState<GeocodeResult | null>(null);
  const [culteId, setCulteId] = useState(
    initialCulteId && cultes.some((c) => c.id === initialCulteId)
      ? initialCulteId
      : (cultes[0]?.id ?? ""),
  );
  const [sens, setSens] = useState<Sens>(initialSens ?? "aller");
  const [date, setDate] = useState<string>(initialDate ?? "");
  const [results, setResults] = useState<TrajetCompatible[] | null>(null);
  const [fullDialog, setFullDialog] = useState<{
    alternatives: TrajetAlternative[];
  } | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const culte = cultes.find((c) => c.id === culteId);
  const dates = culte
    ? culte.date_debut && culte.date_fin
      ? occurrencesFromRange(culte.date_debut, culte.date_fin).slice(0, 4)
      : culte.jours_semaine.length > 0
        ? nextOccurrencesMulti(culte.jours_semaine, 4)
        : culte.jour_semaine != null
          ? nextOccurrences(culte.jour_semaine, 4)
          : []
    : [];
  const autreDate = date !== "" && !dates.some((d) => toDateString(d) === date);

  // Reset les resultats des qu'un critere de recherche change (oblige a relancer Rechercher)
  useEffect(() => {
    setResults(null);
  }, [adresse, culteId, sens, date]);
  const todayStr = useMemo(() => toDateString(new Date()), []);

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    // Feedback ciblé : chaque champ manquant a son propre message pour eviter le
    // "rien ne se passe" sur mobile (cas typique : adresse tapee mais suggestion
    // jamais selectionnee dans l'autocomplete)
    if (!culteId) {
      toast.error("Choisis d'abord un culte ou un programme.");
      return;
    }
    if (!date) {
      toast.error("Choisis une date.");
      return;
    }
    if (!adresse) {
      toast.error("Tape ton adresse puis choisis-la dans la liste.");
      return;
    }
    // Garde-fou anti-null-island : refuse si l'adresse n'a pas de coordonnees valides
    if (
      !Number.isFinite(adresse.lat) ||
      !Number.isFinite(adresse.lng) ||
      (Math.abs(adresse.lat) < 0.01 && Math.abs(adresse.lng) < 0.01)
    ) {
      toast.error("On n'a pas réussi à situer ton adresse. Tape-la à nouveau.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.rpc("trajets_compatibles", {
      p_passager_lat: adresse.lat,
      p_passager_lng: adresse.lng,
      p_culte_id: culteId,
      p_sens: sens,
      p_date: date,
    });
    setLoading(false);
    if (error) {
      toast.error(humanizeApiError(error));
      return;
    }
    // Filtre les detours aberrants (> 100 km = bug geocoding cote conducteur)
    const MAX_DETOUR_KM = 100;
    // Un conducteur ne se voit pas proposer ses propres trajets.
    const trajets = excludeOwnTrips((data ?? []) as TrajetCompatible[], userId)
      .filter((t) => {
        const detour = Number(t.detour_km);
        return !Number.isFinite(detour) || detour <= MAX_DETOUR_KM;
      })
      .map((t) => ({
        ...t,
        places_total: t.places_total ?? t.places_restantes,
      }));
    setResults(trajets);
    // Defile vers les resultats apres render
    setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  async function reserver(t: TrajetCompatible) {
    if (!adresse) return;
    setReserving(t.trajet_instance_id);

    const res = await fetch("/api/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trajet_instance_id: t.trajet_instance_id,
        sens,
        pickup_adresse: adresse.address,
        pickup_lat: adresse.lat,
        pickup_lng: adresse.lng,
        passager_lat: adresse.lat,
        passager_lng: adresse.lng,
        culte_id: culteId,
        date,
      }),
    }).catch(() => null);

    setReserving(null);

    if (!res) {
      toast.error("Pas de connexion. Vérifie ton réseau et réessaie.");
      return;
    }

    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        alternatives?: TrajetAlternative[];
      };
      if (body.error === "instance_full") {
        setFullDialog({ alternatives: body.alternatives ?? [] });
        return;
      }
      if (body.error === "already_requested") {
        toast.info(
          body.message ?? "Tu as déjà une demande pour ce trajet.",
          {
            action: {
              label: "Voir mes demandes",
              onClick: () => router.push("/dashboard"),
            },
          },
        );
        return;
      }
    }

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(humanizeApiError(body.error));
      return;
    }

    const data = (await res.json()) as { id?: string; resubmitted?: boolean };
    if (!data.id) {
      toast.error("Quelque chose s'est mal passé. Réessaie dans un instant.");
      return;
    }
    void notify("reservation_created", data.id);
    tap(30);
    toast.success(
      data.resubmitted ? "Demande renouvelée !" : `Demande envoyée à ${t.conducteur_prenom} !`,
      { description: "Tu seras prévenu dès sa réponse. Retrouve-la sur ton accueil." },
    );
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <form onSubmit={onSearch} className="space-y-5" aria-label="Rechercher un trajet">
        <Section title="Pour quel culte ?">
          <fieldset>
            <legend className="sr-only">Programme</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {cultes.map((c) => (
                <label key={c.id} className={choix(culteId === c.id)}>
                  <input
                    type="radio"
                    name="culte"
                    checked={culteId === c.id}
                    onChange={() => {
                      setCulteId(c.id);
                      setDate("");
                    }}
                    className="sr-only"
                  />
                  <span className="font-semibold">{c.libelle}</span>
                  <span className="mt-0.5 text-sm text-ardoise-pale dark:text-slate-400">
                    {formatProgramme({ jours_semaine: c.jours_semaine, date_debut: c.date_debut, date_fin: c.date_fin, jour_semaine: c.jour_semaine })} · {c.heure.slice(0, 5)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section title="Quand ?">
          {dates.length === 0 ? (
            <p className="text-base text-ardoise-pale dark:text-slate-400">Choisis d&apos;abord un culte.</p>
          ) : (
            <>
              <fieldset>
                <legend className="sr-only">Date</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {dates.map((d) => {
                    const ds = toDateString(d);
                    return (
                      <label key={ds} className={cn(choix(date === ds), "items-center text-center")}>
                        <input
                          type="radio"
                          name="date"
                          checked={date === ds}
                          onChange={() => setDate(ds)}
                          className="sr-only"
                        />
                        {formatDateShort(d)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mt-4 border-t border-creme-200 pt-4 dark:border-slate-800">
                <label
                  htmlFor={autreDateId}
                  className="mb-1.5 block text-base font-medium text-ardoise-doux dark:text-slate-300"
                >
                  Ou choisis une autre date
                </label>
                <input
                  id={autreDateId}
                  type="date"
                  min={todayStr}
                  value={autreDate ? date : ""}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-11 w-full rounded-bouton border border-creme-300 bg-white px-3 py-2 text-base text-ardoise focus:border-emeraude-700 focus:outline-none focus:ring-2 focus:ring-emeraude-700/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                {autreDate && (
                  <p className="mt-2 text-sm text-emeraude-texte dark:text-emerald-400">
                    Date choisie : {formatDateShort(new Date(`${date}T12:00:00`))}
                  </p>
                )}
              </div>
            </>
          )}

          <fieldset className="mt-4">
            <legend className="mb-1.5 text-base font-medium text-ardoise-doux dark:text-slate-300">Sens</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["aller", "retour"] as const).map((s) => (
                <label key={s} className={cn(choix(sens === s), "items-center text-center")}>
                  <input
                    type="radio"
                    name="sens"
                    checked={sens === s}
                    onChange={() => setSens(s)}
                    className="sr-only"
                  />
                  {s === "aller" ? "Aller" : "Retour"}
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section title="D'où pars-tu ?">
          <label
            htmlFor={adresseId}
            className="mb-1.5 block text-base font-medium text-ardoise-doux dark:text-slate-300"
          >
            Ton adresse
          </label>
          <AddressAutocomplete
            id={adresseId}
            ariaDescribedBy={adresseAideId}
            value={adresse}
            onChange={setAdresse}
            placeholder="Saisis ton adresse de domicile"
          />
          <p id={adresseAideId} className="mt-1 text-sm text-ardoise-pale dark:text-slate-400">
            Tape quelques mots puis choisis ton adresse dans la liste.
          </p>
          {recentAddresses && recentAddresses.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-sm text-ardoise-pale dark:text-slate-400">Adresses récentes</p>
              <div className="flex flex-wrap gap-2">
                {recentAddresses.map((addr) => (
                  <button
                    key={addr}
                    type="button"
                    onClick={async () => {
                      const found = await geocodeAddress(addr);
                      if (found.length > 0) setAdresse(found[0]);
                      else toast.error("Cette adresse n'a pas été retrouvée. Tape-la à nouveau.");
                    }}
                    className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-pastille border border-creme-300 bg-white px-3 text-sm text-ardoise transition hover:border-emeraude-300 hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <History className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{addr}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3">
            <SavedPlacesButton userId={userId} value={adresse} onChange={setAdresse} />
          </div>
        </Section>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {!loading && <Search className="size-5" aria-hidden="true" />}
          Rechercher
        </Button>
      </form>

      <p role="status" className="sr-only">
        {results === null
          ? ""
          : results.some((r) => (r.places_restantes ?? 0) > 0)
            ? `${results.filter((r) => (r.places_restantes ?? 0) > 0).length} trajet(s) avec de la place.`
            : "Pas encore de place pour ce culte."}
      </p>
      <div>
        {results !== null && (
          <div ref={resultsRef} className="scroll-mt-4">
            <Resultats
              userId={userId}
              results={results}
              adresse={adresse}
              culteId={culteId}
              date={date}
              sens={sens}
              onReserve={reserver}
              reserving={reserving}
              conducteurRatings={conducteurRatings}
            />
          </div>
        )}
      </div>

      {fullDialog !== null && (
        <InstanceFullDialog
          alternatives={excludeOwnTrips(fullDialog.alternatives, userId)}
          onClose={() => setFullDialog(null)}
          onReserveAlternative={(alt) => {
            setFullDialog(null);
            void reserver({
              trajet_id: alt.trajet_id,
              trajet_instance_id: alt.trajet_instance_id,
              conducteur_id: alt.conducteur_id,
              conducteur_prenom: alt.conducteur_prenom,
              conducteur_photo_url: alt.conducteur_photo_url,
              depart_adresse: alt.depart_adresse,
              heure_depart: alt.heure_depart,
              places_restantes: alt.places_restantes,
              places_total: alt.places_restantes,
              detour_km: alt.detour_km,
              score: alt.score,
              dans_zone: alt.dans_zone,
            });
          }}
        />
      )}
    </div>
  );
}

/**
 * Publication d'une demande de passager (`/api/demandes`) quand aucune place
 * n'est disponible : les conducteurs sont prévenus.
 */
export function PublierDemande({
  adresse,
  culteId,
  date,
  sens,
  onPublished,
}: {
  adresse: GeocodeResult;
  culteId: string;
  date: string;
  sens: Sens;
  onPublished?: () => void;
}) {
  const router = useRouter();
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);

  async function publier() {
    setPublishing(true);
    try {
      const res = await fetch("/api/demandes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          culte_id: culteId,
          date,
          sens,
          pickup_adresse: adresse.address,
          pickup_lat: adresse.lat,
          pickup_lng: adresse.lng,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(humanizeApiError(data.error));
        setPublishing(false);
        return;
      }
      const { dejaPubliee } = (await res.json().catch(() => ({}))) as { dejaPubliee?: boolean };
      setPublished(true);
      onPublished?.();
      tap(30);
      toast.success(
        dejaPubliee
          ? "Ta demande est à jour. Les conducteurs la voient déjà."
          : "C'est noté ! Les conducteurs sont prévenus.",
      );
      setTimeout(() => router.push("/dashboard"), 1500);
    } catch {
      toast.error("Pas de connexion. Vérifie ton réseau et réessaie.");
      setPublishing(false);
    }
  }

  if (published) {
    return (
      <p
        role="status"
        className="inline-flex items-center gap-2 rounded-bouton bg-succes-fond px-4 py-3 text-base font-medium text-succes-texte dark:bg-emerald-950/40 dark:text-emerald-300"
      >
        <Check className="size-5" aria-hidden="true" />
        Ta demande est publiée.
      </p>
    );
  }

  return (
    <Button onClick={publier} loading={publishing}>
      {!publishing && <Megaphone className="size-5" aria-hidden="true" />}
      Demande quand même
    </Button>
  );
}

function Resultats({
  userId,
  results,
  adresse,
  culteId,
  date,
  sens,
  onReserve,
  reserving,
  conducteurRatings,
}: {
  userId: string;
  results: TrajetCompatible[];
  adresse: GeocodeResult | null;
  culteId: string;
  date: string;
  sens: Sens;
  onReserve: (t: TrajetCompatible) => void;
  reserving: string | null;
  conducteurRatings?: Record<string, ConducteurRating>;
}) {
  // Exclut les trajets sans place restante (sinon bouton "Demander" inutile + frustrant)
  const avecPlace = results.filter((r) => (r.places_restantes ?? 0) > 0);
  const dansZone = avecPlace.filter((r) => r.dans_zone);
  const horsZone = avecPlace.filter((r) => !r.dans_zone).slice(0, 3);
  const completsCount = results.length - avecPlace.length;
  const [publie, setPublie] = useState(false);

  if (avecPlace.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={publie ? <Check className="size-8" /> : <CarFront className="size-8" />}
          title={publie ? "C'est noté !" : "Pas encore de place pour ce culte."}
          description={
            publie
              ? "On prévient les conducteurs. Tu recevras un message dès que quelqu'un peut t'aider."
              : results.length > 0
                ? `${results.length} trajet${results.length > 1 ? "s sont" : " est"} déjà complet${results.length > 1 ? "s" : ""}. Demande quand même, on prévient les conducteurs.`
                : "Demande quand même, on prévient les conducteurs."
          }
          action={
            adresse && culteId && date ? (
              <PublierDemande
                adresse={adresse}
                culteId={culteId}
                date={date}
                sens={sens}
                onPublished={() => setPublie(true)}
              />
            ) : undefined
          }
        />
      </Card>
    );
  }

  const markers: MapMarker[] = adresse
    ? [{ lat: adresse.lat, lng: adresse.lng, color: "#0ea5e9", label: "Toi" }]
    : [];

  return (
    <div className="space-y-4">
      {dansZone.length > 0 ? (
        <section aria-labelledby="resultats-zone" className="space-y-3">
          <h2 id="resultats-zone" className="text-xl font-bold tracking-tight text-ardoise dark:text-slate-100">
            {dansZone.length} trajet{dansZone.length > 1 ? "s" : ""} sur ton chemin
          </h2>
          <ul className="space-y-3">
            {dansZone.map((t) => (
              <TrajetCard
                key={t.trajet_instance_id}
                trajet={t}
                ownTrip={isOwnTrip(t.conducteur_id, userId)}
                onReserve={onReserve}
                reserving={reserving}
                rating={conducteurRatings?.[t.conducteur_id]}
              />
            ))}
          </ul>
        </section>
      ) : (
        <div className="flex items-start gap-3 rounded-carte border border-corail-200 bg-corail-50 p-4 text-base text-ardoise dark:border-orange-900/60 dark:bg-orange-950/30 dark:text-slate-100">
          <Route className="mt-0.5 size-5 shrink-0 text-corail-texte dark:text-orange-300" aria-hidden="true" />
          <div>
            <p className="font-semibold">Personne ne passe juste devant chez toi.</p>
            <p className="mt-1 text-sm text-ardoise-doux dark:text-slate-300">
              Voici les conducteurs les plus proches. Ils peuvent faire un petit détour : demande-leur, ils restent libres de répondre.
            </p>
          </div>
        </div>
      )}

      {horsZone.length > 0 && (
        <section aria-labelledby="resultats-hors-zone" className="space-y-3">
          <h2 id="resultats-hors-zone" className="pt-2 text-xl font-bold tracking-tight text-ardoise dark:text-slate-100">
            {dansZone.length > 0 ? "Un peu plus loin" : "Les plus proches de chez toi"}
          </h2>
          <ul className="space-y-3">
            {horsZone.map((t) => (
              <TrajetCard
                key={t.trajet_instance_id}
                trajet={t}
                ownTrip={isOwnTrip(t.conducteur_id, userId)}
                onReserve={onReserve}
                reserving={reserving}
                outOfZone
                rating={conducteurRatings?.[t.conducteur_id]}
              />
            ))}
          </ul>
        </section>
      )}

      {completsCount > 0 && (
        <p className="text-sm text-ardoise-pale dark:text-slate-400">
          {completsCount} autre{completsCount > 1 ? "s" : ""} trajet{completsCount > 1 ? "s" : ""} déjà complet{completsCount > 1 ? "s" : ""}.
        </p>
      )}

      {adresse && (
        <Map
          center={[adresse.lng, adresse.lat]}
          zoom={12}
          markers={markers}
          className="h-56 w-full overflow-hidden rounded-carte"
        />
      )}
    </div>
  );
}

function InstanceFullDialog({
  alternatives,
  onClose,
  onReserveAlternative,
}: {
  alternatives: TrajetAlternative[];
  onClose: () => void;
  onReserveAlternative: (alt: TrajetAlternative) => void;
}) {
  const titreId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus dans la boîte à l'ouverture (rendu à l'élément d'origine à la
  // fermeture), Tab reste dans la boîte, Échap ferme.
  useEffect(() => {
    const precedent = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href], input:not([disabled])",
      );
      if (focusables.length === 0) return;
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      precedent?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titreId}
        className="w-full max-w-lg rounded-carte bg-white shadow-flottante dark:bg-slate-900"
      >
        <div className="flex items-start justify-between border-b border-creme-200 px-5 py-4 dark:border-slate-800">
          <div>
            <p id={titreId} className="text-lg font-semibold text-ardoise dark:text-slate-100">
              Oups, ce trajet vient d&apos;être complet
            </p>
            <p className="mt-0.5 text-base text-ardoise-pale dark:text-slate-400">
              {alternatives.length > 0
                ? "D'autres conducteurs ont encore de la place :"
                : "Toutes les places ont été prises."}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="-mr-2 ml-4 inline-flex size-11 shrink-0 items-center justify-center rounded-bouton text-ardoise-pale transition hover:bg-creme-100 hover:text-ardoise dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fermer"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-96 space-y-3 overflow-y-auto px-5 py-4">
          {alternatives.length === 0 ? (
            <p className="text-base text-ardoise-pale dark:text-slate-400">
              Pas d&apos;autre trajet pour ce créneau. Essaie une autre date.
            </p>
          ) : (
            alternatives.map((alt) => (
              <div
                key={alt.trajet_instance_id}
                className="flex items-center justify-between gap-3 rounded-bouton border border-creme-200 bg-creme-50 p-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Avatar
                      userId={alt.conducteur_id}
                      photoUrl={alt.conducteur_photo_url}
                      prenom={alt.conducteur_prenom}
                      nom=""
                      size="sm"
                    />
                    <span className="text-base font-semibold">{alt.conducteur_prenom}</span>
                    <span className="text-sm text-ardoise-pale dark:text-slate-400">
                      {alt.heure_depart.slice(0, 5)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-sm text-ardoise-pale dark:text-slate-400">
                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{alt.depart_adresse}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-sm text-ardoise-doux dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-4" aria-hidden="true" /> {alt.places_restantes} place
                      {alt.places_restantes > 1 ? "s" : ""}
                    </span>
                    <span>Détour : {formatDetour(alt.detour_km)}</span>
                  </div>
                </div>
                <Button size="sm" onClick={() => onReserveAlternative(alt)}>
                  Demander
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-creme-200 px-5 py-3 dark:border-slate-800">
          <Button variant="secondaire" fullWidth onClick={onClose}>
            Revenir aux résultats
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-lg font-semibold text-ardoise dark:text-slate-100">{title}</h2>
      {children}
    </Card>
  );
}
