"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Clock, Sparkles } from "lucide-react";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { SavedPlacesButton } from "@/components/saved-places-button";
import { Button, Textarea } from "@/components/ui";
import {
  EtapeCard,
  OptionsRayon,
  PlacesStepper,
  SensChoix,
  choixClasse,
  type Sens,
} from "@/components/trajet-form-parts";
import { VoitureFields, sauverVoiture } from "./voiture-fields";
import { PublicationConfirmee } from "./confirmation";
import type { Voiture } from "@/lib/onboarding";
import { Map } from "@/components/map";
import {
  geocodeAddress,
  getDrivingRoute,
  type GeocodeResult,
  type RouteResult,
} from "@/lib/mapbox";
import { nextOccurrences, nextOccurrencesMulti, occurrencesFromRange, formatDateShort, toDateString, formatProgramme } from "@/lib/dates";
import { PLACES_MAX, PLACES_MIN, RAYON_DEFAUT_KM, heureSuggeree } from "@/lib/conducteur-ui";

type ParsedTrajet = {
  culte_id?: string | null;
  heure_depart?: string;
  places_total?: number;
  sens?: "aller" | "retour" | "aller_retour";
  rayon_detour_km?: number;
  depart_address_text?: string;
  dates?: string[];
};

type Culte = {
  id: string;
  libelle: string;
  jour_semaine: number | null;
  jours_semaine: number[];
  date_debut: string | null;
  date_fin: string | null;
  heure: string;
  destination_adresse: string | null;
  destination_position: unknown;
};

/** « Chaque semaine » : toutes les dates des N prochaines semaines ; sinon au choix. */
type Frequence = "semaine" | "dates";

/** Occurrences d'un programme : plage de dates, ou N prochaines semaines. */
function occurrencesPour(culte: Culte | undefined, semaines: number): Date[] {
  if (!culte) return [];
  if (culte.date_debut && culte.date_fin) {
    return occurrencesFromRange(culte.date_debut, culte.date_fin);
  }
  if (culte.jours_semaine.length > 0) {
    return nextOccurrencesMulti(culte.jours_semaine, semaines);
  }
  if (culte.jour_semaine != null) {
    return nextOccurrences(culte.jour_semaine, semaines);
  }
  return [];
}

function estPlage(culte: Culte | undefined): boolean {
  return !!(culte?.date_debut && culte?.date_fin);
}

function coordsValides(a: GeocodeResult | null | undefined): boolean {
  return (
    !!a &&
    Number.isFinite(a.lat) &&
    Number.isFinite(a.lng) &&
    !(Math.abs(a.lat) < 0.01 && Math.abs(a.lng) < 0.01)
  );
}

export function NouveauTrajetForm({
  conducteurId,
  cultes,
  eglisePos,
  voitureManquante = false,
  departInitial = null,
  premierTrajet = false,
}: {
  conducteurId: string;
  cultes: Culte[];
  eglisePos: { lat: number; lng: number };
  /** Premier trajet sans voiture sur le profil : on la demande ici (plus à l'inscription). */
  voitureManquante?: boolean;
  /** Domicile enregistré (lieu « Maison »), proposé comme départ. */
  departInitial?: GeocodeResult | null;
  /** Aucun trajet publié jusqu'ici : confettis sobres à la confirmation. */
  premierTrajet?: boolean;
}) {
  const userId = conducteurId;
  const searchParams = useSearchParams();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [adresse, setAdresse] = useState<GeocodeResult | null>(
    departInitial && coordsValides(departInitial) ? departInitial : null,
  );
  const initialCulteId =
    searchParams.get("culte") &&
    cultes.some((c) => c.id === searchParams.get("culte"))
      ? (searchParams.get("culte") as string)
      : cultes[0]?.id ?? "";
  const sensParam = searchParams.get("sens");
  const initialSens: Sens =
    sensParam === "aller" || sensParam === "retour" || sensParam === "aller_retour"
      ? sensParam
      : "aller_retour";
  const dateParam = searchParams.get("date");
  const initialDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : null;
  const [culteId, setCulteId] = useState<string>(initialCulteId);
  const [sens, setSens] = useState<Sens>(initialSens);
  const [places, setPlaces] = useState(3);
  const [rayon, setRayon] = useState(RAYON_DEFAUT_KM);
  const [heureDepart, setHeureDepart] = useState("08:00");
  // L'heure suggérée suit le programme et l'itinéraire tant que l'utilisateur
  // (ou l'IA) n'a pas choisi lui-même.
  const [heureChoisie, setHeureChoisie] = useState(false);
  const [voiture, setVoiture] = useState<Voiture>({ modele: "", couleur: "", plaque: "" });
  const [voitureErreur, setVoitureErreur] = useState<string | null>(null);
  const [recurrenceWeeks, setRecurrenceWeeks] = useState(4);
  // Une date venue d'une demande passager (?date=) garde la main : mode « dates ».
  const [frequence, setFrequence] = useState<Frequence>(initialDate ? "dates" : "semaine");
  const [datesSelected, setDatesSelected] = useState<Set<string>>(() => {
    if (initialDate) return new Set([initialDate]);
    const c = cultes.find((x) => x.id === initialCulteId);
    // Programme sur une plage de dates : rien de pré-coché, on choisit.
    if (estPlage(c)) return new Set();
    return new Set(occurrencesPour(c, 4).map(toDateString));
  });
  const [publie, setPublie] = useState<{ nbDates: number; trajetId: string } | null>(null);
  // Les confettis ne valent que pour le tout premier trajet, pas pour un
  // second publié dans la même visite.
  const [dejaPublie, setDejaPublie] = useState(false);

  useEffect(() => {
    if (initialDate && datesSelected.size === 1 && datesSelected.has(initialDate)) {
      toast.message(`Trajet pré-rempli depuis une demande passager.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Domicile enregistré sans coordonnées exploitables : on le géocode une fois.
  useEffect(() => {
    if (!departInitial || coordsValides(departInitial)) return;
    let cancelled = false;
    geocodeAddress(departInitial.address)
      .then((r) => {
        if (!cancelled && r.length > 0) setAdresse((prev) => prev ?? r[0]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [departInitial]);

  const [aiText, setAiText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const culte = cultes.find((c) => c.id === culteId);

  // Destination effective : celle du programme si définie, sinon l'église globale.
  const destination = useMemo(() => {
    const raw = culte?.destination_position;
    if (raw && typeof raw === "object") {
      const coords = (raw as { coordinates?: unknown }).coordinates;
      if (Array.isArray(coords)) {
        const [lng, lat] = coords;
        if (typeof lng === "number" && typeof lat === "number") {
          return { lat, lng };
        }
      }
    }
    return eglisePos;
  }, [culte, eglisePos]);
  const destinationLabel = culte?.destination_adresse ? "Destination" : "Église";

  useEffect(() => {
    if (!adresse) {
      setRoute(null);
      return;
    }
    let cancelled = false;
    setRouteLoading(true);
    getDrivingRoute(
      { lat: adresse.lat, lng: adresse.lng },
      destination,
    )
      .then((r) => {
        if (!cancelled) setRoute(r);
      })
      .catch(() => {
        if (!cancelled) setRoute(null);
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [adresse, destination]);
  const dates = useMemo(() => occurrencesPour(culte, recurrenceWeeks), [culte, recurrenceWeeks]);
  const todayStr = useMemo(() => toDateString(new Date()), []);

  const suggestion = culte ? heureSuggeree(culte.heure, route?.durationSec ?? null, sens) : null;
  // Heure retenue : la suggestion tant que personne n'a choisi, sinon le choix.
  const heure = !heureChoisie && suggestion ? suggestion : heureDepart;

  /** Re-sélectionne toutes les dates en mode « chaque semaine ». */
  function toutesLesDates(c: Culte | undefined, semaines: number) {
    setDatesSelected(new Set(occurrencesPour(c, semaines).map(toDateString)));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adresse) {
      toast.error("Choisis une adresse de départ");
      return;
    }
    if (!culteId) {
      toast.error("Choisis un programme");
      return;
    }
    if (datesSelected.size === 0) {
      toast.error("Choisis au moins une date");
      return;
    }
    if (!/^\d{2}:\d{2}/.test(heure)) {
      toast.error("Indique l'heure à laquelle tu pars");
      return;
    }

    setLoading(true);
    if (voitureManquante) {
      // Voiture d'abord : si elle n'est pas enregistrée, on ne crée pas le trajet.
      const erreur = await sauverVoiture(supabase, conducteurId, voiture);
      setVoitureErreur(erreur);
      if (erreur) {
        setLoading(false);
        toast.error(erreur);
        return;
      }
    }
    let trajetLigne: string | undefined;
    if (route && route.geometry.coordinates.length >= 2) {
      const coords = route.geometry.coordinates
        .map(([lng, lat]) => `${lng} ${lat}`)
        .join(", ");
      trajetLigne = `LINESTRING(${coords})`;
    }
    const { data: trajet, error } = await supabase
      .from("trajets")
      .insert({
        conducteur_id: conducteurId,
        culte_id: culteId,
        depart_adresse: adresse.address,
        depart_position: `POINT(${adresse.lng} ${adresse.lat})`,
        sens,
        places_total: places,
        rayon_detour_km: rayon,
        heure_depart: heure,
        ...(trajetLigne ? { trajet_ligne: trajetLigne } : {}),
      })
      .select("id")
      .single();

    if (error || !trajet) {
      setLoading(false);
      toast.error(error?.message ?? "Erreur");
      return;
    }

    const { error: instErr } = await supabase.from("trajets_instances").insert(
      Array.from(datesSelected).map((d) => ({ trajet_id: trajet.id, date: d })),
    );
    setLoading(false);

    if (instErr) {
      toast.error(instErr.message);
      return;
    }
    setPublie({ nbDates: datesSelected.size, trajetId: trajet.id });
    window.scrollTo({ top: 0 });
  }

  async function handleAiPrefill() {
    const text = aiText.trim();
    if (text.length === 0) {
      toast.error("Décris ton trajet avant de cliquer.");
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch("/api/parse-trajet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, cultes }),
      });
      const data: { parsed?: ParsedTrajet; error?: string } = await res.json();

      if (!res.ok) {
        if (res.status === 503 || data.error === "ai_disabled") {
          toast.error("L'IA n'est pas configurée.");
        } else {
          toast.error(data.error ?? "Erreur lors de l'analyse.");
        }
        return;
      }

      const parsed = data.parsed;
      if (!parsed) {
        toast.error("Aucune information extraite.");
        return;
      }

      let activeCulteId = culteId;
      if (parsed.culte_id && cultes.some((c) => c.id === parsed.culte_id)) {
        activeCulteId = parsed.culte_id;
        setCulteId(parsed.culte_id);
      }

      if (parsed.heure_depart) {
        setHeureDepart(parsed.heure_depart);
        setHeureChoisie(true);
      }
      if (typeof parsed.places_total === "number") {
        setPlaces(Math.min(PLACES_MAX, Math.max(PLACES_MIN, parsed.places_total)));
      }
      if (parsed.sens) setSens(parsed.sens);
      if (typeof parsed.rayon_detour_km === "number") {
        setRayon(Math.min(10, Math.max(0.5, parsed.rayon_detour_km)));
      }

      if (parsed.dates && parsed.dates.length > 0) {
        const activeCulte = cultes.find((c) => c.id === activeCulteId);
        if (activeCulte) {
          const slots = new Set(occurrencesPour(activeCulte, 4).map(toDateString));
          // Dates précises détectées : on passe en « certaines dates ».
          const next = new Set<string>(
            activeCulteId === culteId && frequence === "dates" ? datesSelected : [],
          );
          let added = 0;
          for (const d of parsed.dates) {
            if (slots.has(d)) {
              next.add(d);
              added++;
            }
          }
          if (added > 0) {
            setFrequence("dates");
            setRecurrenceWeeks(4);
            setDatesSelected(next);
          } else {
            toast.message(
              "Les dates détectées ne correspondent pas au programme. Coche-les manuellement.",
            );
          }
        }
      } else if (activeCulteId !== culteId) {
        // Programme changé par l'IA sans date : on garde la logique du mode courant.
        const activeCulte = cultes.find((c) => c.id === activeCulteId);
        if (frequence === "semaine" && !estPlage(activeCulte)) toutesLesDates(activeCulte, recurrenceWeeks);
        else setDatesSelected(new Set());
      }

      if (parsed.depart_address_text) {
        try {
          const results = await geocodeAddress(parsed.depart_address_text);
          if (results.length > 0) {
            setAdresse(results[0]);
          } else {
            toast.message(
              "Adresse non trouvée automatiquement. Choisis-la manuellement.",
            );
          }
        } catch {
          toast.message(
            "Adresse non trouvée automatiquement. Choisis-la manuellement.",
          );
        }
      }

      toast.success("Formulaire pré-rempli !");
    } catch {
      toast.error("Erreur réseau lors de l'analyse.");
    } finally {
      setAiLoading(false);
    }
  }

  function toggleDate(d: string) {
    setDatesSelected((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  function autreTrajet() {
    setPublie(null);
    setDejaPublie(true);
    setFrequence("semaine");
    if (estPlage(culte)) setDatesSelected(new Set());
    else toutesLesDates(culte, recurrenceWeeks);
    window.scrollTo({ top: 0 });
  }

  if (publie) {
    return (
      <PublicationConfirmee
        nbDates={publie.nbDates}
        trajetId={publie.trajetId}
        premierTrajet={premierTrajet && !dejaPublie}
        onAutreTrajet={autreTrajet}
      />
    );
  }

  const plage = estPlage(culte);
  // Dates ajoutées à la main hors des créneaux proposés : affichées en puces.
  const datesHorsCreneaux = Array.from(datesSelected)
    .filter((ds) => !dates.some((d) => toDateString(d) === ds))
    .sort();

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <details className="rounded-carte border border-emeraude-200 bg-emeraude-50/60 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-emeraude-texte dark:text-emerald-200">
          <Sparkles className="size-5" strokeWidth={2} aria-hidden="true" />
          Dis-le en une phrase, on remplit pour toi
        </summary>
        <label htmlFor="ai-texte" className="mt-2 block text-sm text-ardoise-doux dark:text-slate-400">
          Décris ton trajet, puis vérifie ce qui a été rempli.
        </label>
        <Textarea
          id="ai-texte"
          value={aiText}
          onChange={(e) => setAiText(e.target.value)}
          rows={2}
          placeholder="Ex : Je pars de Borny dimanche 9h, 3 places"
          className="mt-2"
        />
        <div className="mt-3 flex justify-end">
          <Button
            onClick={handleAiPrefill}
            disabled={aiText.trim().length === 0}
            loading={aiLoading}
          >
            {!aiLoading && <Sparkles className="size-4" aria-hidden="true" />}
            Pré-remplir
          </Button>
        </div>
      </details>

      <EtapeCard
        numero={1}
        titre="D'où pars-tu ?"
        aide={departInitial ? "On a mis ton domicile enregistré. Tu peux le changer." : undefined}
      >
        <SavedPlacesButton
          userId={userId}
          value={adresse}
          onChange={setAdresse}
        />
        <AddressAutocomplete
          value={adresse}
          onChange={setAdresse}
          placeholder="Saisis ton adresse de départ"
        />
        {adresse && (
          <>
            <Map
              center={[adresse.lng, adresse.lat]}
              zoom={13}
              markers={[
                { lat: adresse.lat, lng: adresse.lng, label: "Départ" },
                { lat: destination.lat, lng: destination.lng, label: destinationLabel, color: "#a855f7" },
              ]}
              route={
                route
                  ? {
                      coordinates: route.geometry.coordinates,
                      corridorKm: rayon,
                    }
                  : undefined
              }
              className="mt-3 h-56 w-full rounded-bouton overflow-hidden"
            />
            <p className="mt-2 text-sm text-ardoise-pale dark:text-slate-400">
              {routeLoading
                ? "Calcul de l'itinéraire…"
                : route
                  ? `Itinéraire : ${route.distanceKm.toFixed(1)} km · ${Math.round(route.durationSec / 60)} min`
                  : "Itinéraire non disponible : on te proposera les passagers en ligne droite."}
            </p>
          </>
        )}
      </EtapeCard>

      <EtapeCard numero={2} titre="Pour quel programme ?">
        <fieldset>
          <legend className="sr-only">Programme</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {cultes.map((c) => (
              <label
                key={c.id}
                className={choixClasse(culteId === c.id, "flex-col items-start text-left")}
              >
                <input
                  type="radio"
                  name="culte"
                  checked={culteId === c.id}
                  onChange={() => {
                    setCulteId(c.id);
                    if (frequence === "semaine" && !estPlage(c)) toutesLesDates(c, recurrenceWeeks);
                    else setDatesSelected(new Set());
                  }}
                  className="sr-only"
                />
                <span className="font-semibold">{c.libelle}</span>
                <span className="text-sm font-normal text-ardoise-pale dark:text-slate-400">
                  {formatProgramme({ jours_semaine: c.jours_semaine, date_debut: c.date_debut, date_fin: c.date_fin, jour_semaine: c.jour_semaine })} · {c.heure.slice(0, 5)}
                </span>
              </label>
            ))}
            {cultes.length === 0 && (
              <div className="rounded-bouton border border-corail-200 bg-corail-50 p-3 text-base text-corail-texte sm:col-span-2 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200">
                Aucun programme configuré. Contacte l&apos;admin.
              </div>
            )}
          </div>
        </fieldset>
      </EtapeCard>

      <EtapeCard
        numero={3}
        titre="Quand ?"
        aide="Chaque date reste ouverte à tous : les passagers réservent date par date."
      >
        {dates.length === 0 && datesHorsCreneaux.length === 0 ? (
          <p className="text-base text-ardoise-pale dark:text-slate-400">Choisis d&apos;abord un programme.</p>
        ) : (
          <>
            {!plage && (
              <fieldset className="mb-3">
                <legend className="sr-only">Fréquence</legend>
                <div className="grid grid-cols-2 gap-2">
                  <label className={choixClasse(frequence === "semaine")}>
                    <input
                      type="radio"
                      name="frequence"
                      checked={frequence === "semaine"}
                      onChange={() => {
                        setFrequence("semaine");
                        toutesLesDates(culte, recurrenceWeeks);
                      }}
                      className="sr-only"
                    />
                    Chaque semaine
                  </label>
                  <label className={choixClasse(frequence === "dates")}>
                    <input
                      type="radio"
                      name="frequence"
                      checked={frequence === "dates"}
                      onChange={() => {
                        setFrequence("dates");
                        setDatesSelected(new Set());
                      }}
                      className="sr-only"
                    />
                    Certaines dates
                  </label>
                </div>
              </fieldset>
            )}

            {!plage && frequence === "semaine" && (
              <label className="mb-3 block">
                <span className="text-base text-ardoise-doux dark:text-slate-300">Pendant</span>
                <select
                  value={recurrenceWeeks}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setRecurrenceWeeks(n);
                    toutesLesDates(culte, n);
                  }}
                  className="mt-1 min-h-11 w-full rounded-bouton border border-creme-300 bg-white px-3 text-base text-ardoise dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value={4}>les 4 prochaines semaines</option>
                  <option value={8}>les 8 prochaines semaines</option>
                  <option value={12}>les 12 prochaines semaines</option>
                </select>
              </label>
            )}

            <p className="mb-2 text-sm text-ardoise-pale dark:text-slate-400">
              {frequence === "semaine" && !plage
                ? "Décoche une date si tu n'es pas là."
                : "Coche les dates où tu peux conduire."}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {dates.map((d) => {
                const ds = toDateString(d);
                const checked = datesSelected.has(ds);
                return (
                  <label key={ds} className={choixClasse(checked)}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDate(ds)}
                      className="sr-only"
                    />
                    {formatDateShort(d)}
                  </label>
                );
              })}
            </div>

            <details className="mt-4 border-t border-creme-200 pt-3 dark:border-slate-700">
              <summary className="flex min-h-11 cursor-pointer list-none items-center text-base font-medium text-emeraude-texte dark:text-emerald-300">
                + Ajouter une autre date
              </summary>
              <label className="mt-1 block">
                <span className="sr-only">Autre date</span>
                <input
                  type="date"
                  min={todayStr}
                  className="min-h-11 w-full rounded-bouton border border-creme-300 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v && v >= todayStr) {
                      const next = new Set(datesSelected);
                      next.add(v);
                      setDatesSelected(next);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </details>
            {datesHorsCreneaux.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {datesHorsCreneaux.map((ds) => {
                  const libelle = formatDateShort(new Date(`${ds}T12:00:00`));
                  return (
                    <span
                      key={ds}
                      className="inline-flex items-center gap-1 rounded-pastille bg-emeraude-100 py-1 pl-3 text-sm font-medium text-emeraude-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    >
                      {libelle}
                      <button
                        type="button"
                        onClick={() => toggleDate(ds)}
                        className="flex size-11 items-center justify-center rounded-full hover:bg-emeraude-200 dark:hover:bg-emerald-900"
                        aria-label={`Retirer le ${libelle}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-sm font-medium text-ardoise-doux dark:text-slate-300" aria-live="polite">
              {datesSelected.size === 0
                ? "Aucune date choisie pour l'instant."
                : `${datesSelected.size} date${datesSelected.size > 1 ? "s" : ""} choisie${datesSelected.size > 1 ? "s" : ""}.`}
            </p>
          </>
        )}
      </EtapeCard>

      <EtapeCard numero={4} titre="Dans quel sens ?">
        <SensChoix value={sens} onChange={setSens} />
      </EtapeCard>

      <EtapeCard numero={5} titre="À quelle heure pars-tu ?">
        <label className="block">
          <span className="text-base text-ardoise-doux dark:text-slate-300">
            Tu pars de chez toi vers
          </span>
          <input
            type="time"
            value={heure}
            onChange={(e) => {
              setHeureDepart(e.target.value);
              setHeureChoisie(true);
            }}
            step={300}
            className="mt-1 min-h-11 w-full rounded-bouton border border-creme-300 bg-white px-3 py-2 text-base text-ardoise focus:border-emeraude-700 focus:outline-none focus:ring-2 focus:ring-emeraude-700/30 sm:w-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        {suggestion && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ardoise-pale dark:text-slate-400">
            <Clock className="size-4" aria-hidden="true" />
            <span>
              Suggestion : <strong>{suggestion}</strong> pour arriver un peu avant le début.
            </span>
            {heure !== suggestion && (
              <Button variant="fantome" size="sm" onClick={() => setHeureChoisie(false)}>
                Utiliser {suggestion}
              </Button>
            )}
          </div>
        )}
      </EtapeCard>

      <EtapeCard numero={6} titre="Combien de places ?">
        <PlacesStepper value={places} onChange={setPlaces} />
      </EtapeCard>

      <OptionsRayon rayon={rayon} onChange={setRayon} />

      {voitureManquante && (
        <VoitureFields
          value={voiture}
          onChange={(v) => {
            setVoiture(v);
            setVoitureErreur(null);
          }}
          error={voitureErreur}
        />
      )}

      <Button type="submit" size="lg" fullWidth loading={loading} disabled={!adresse}>
        Publier mon trajet
      </Button>
      {!adresse && (
        <p className="-mt-3 text-center text-sm text-ardoise-pale dark:text-slate-400">
          Choisis d&apos;abord ton point de départ.
        </p>
      )}
    </form>
  );
}
