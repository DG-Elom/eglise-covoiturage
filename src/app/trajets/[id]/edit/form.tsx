"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Loader2, Save, MapPin } from "lucide-react";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { Map } from "@/components/map";
import { getDrivingRoute, type GeocodeResult, type RouteResult } from "@/lib/mapbox";
import { nextOccurrences, nextOccurrencesMulti, occurrencesFromRange, formatDateShort, toDateString, formatProgramme } from "@/lib/dates";
import { addMinutes } from "@/lib/time";
import { annulerTrajet, messageErreurAnnulation, modifierHoraire } from "@/lib/annulation-client";
import { aujourdhuiParis } from "@/lib/annulation";
import { MotifAnnulationModal, type ChoixMotif } from "@/components/motif-annulation-modal";

type Sens = "aller" | "retour" | "aller_retour";

type TrajetProp = {
  id: string;
  depart_adresse: string;
  sens: Sens;
  places_total: number;
  rayon_detour_km: number;
  heure_depart: string;
  culte_id: string;
};

type CulteProp = {
  libelle: string;
  jour_semaine: number | null;
  jours_semaine: number[];
  date_debut: string | null;
  date_fin: string | null;
  heure: string;
};

type InstanceProp = { id: string; date: string };

type ReservationProp = {
  id: string;
  trajet_instance_id: string;
  statut: "pending" | "accepted" | "refused" | "cancelled" | "completed" | "no_show";
  passager_id: string;
};

export function EditTrajetForm({
  trajet,
  culte,
  instances,
  reservations,
  eglisePos,
}: {
  trajet: TrajetProp;
  culte: CulteProp;
  instances: InstanceProp[];
  reservations: ReservationProp[];
  eglisePos: { lat: number; lng: number };
}) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  const [editingAdresse, setEditingAdresse] = useState(false);
  const [adresse, setAdresse] = useState<GeocodeResult | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [sens, setSens] = useState<Sens>(trajet.sens);
  const [places, setPlaces] = useState(trajet.places_total);
  const [rayon, setRayon] = useState(trajet.rayon_detour_km);
  const [heureDepart, setHeureDepart] = useState(trajet.heure_depart.slice(0, 5));
  const [motifModal, setMotifModal] = useState<{ reservations: number; dates: number } | null>(
    null,
  );

  useEffect(() => {
    if (!adresse) {
      setRoute(null);
      return;
    }
    let cancelled = false;
    setRouteLoading(true);
    getDrivingRoute({ lat: adresse.lat, lng: adresse.lng }, eglisePos)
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
  }, [adresse, eglisePos]);

  const existingDateStrings = useMemo(
    () => new Set(instances.map((i) => i.date.slice(0, 10))),
    [instances],
  );
  const [datesSelected, setDatesSelected] = useState<Set<string>>(
    () => new Set(existingDateStrings),
  );

  const dates = useMemo(() => {
    if (culte.date_debut && culte.date_fin) {
      return occurrencesFromRange(culte.date_debut, culte.date_fin);
    }
    if (culte.jours_semaine.length > 0) {
      return nextOccurrencesMulti(culte.jours_semaine, 8);
    }
    if (culte.jour_semaine != null) {
      return nextOccurrences(culte.jour_semaine, 8);
    }
    return [];
  }, [culte.date_debut, culte.date_fin, culte.jours_semaine, culte.jour_semaine]);

  // Inclure les dates existantes même si elles ne sont plus dans les 8 prochaines
  const allDateStrings = useMemo(() => {
    const set = new Set<string>(dates.map(toDateString));
    for (const ds of existingDateStrings) set.add(ds);
    return Array.from(set).sort();
  }, [dates, existingDateStrings]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingAdresse && !adresse) {
      toast.error("Choisis une nouvelle adresse ou annule la modification");
      return;
    }
    if (datesSelected.size === 0) {
      toast.error("Choisis au moins une date");
      return;
    }

    // Seules les dates à venir annulent des réservations (prévenues) ; une
    // date passée décochée est seulement retirée.
    const today = aujourdhuiParis();
    const toRemove = instances.filter(
      (i) => !datesSelected.has(i.date.slice(0, 10)) && i.date.slice(0, 10) >= today,
    );
    const removedIds = new Set(toRemove.map((i) => i.id));
    const reservationsToCancel = reservations.filter(
      (r) =>
        removedIds.has(r.trajet_instance_id) &&
        (r.statut === "pending" || r.statut === "accepted"),
    );

    // Des passagers perdent leur date : motif obligatoire (modale), puis
    // enregistrement via saveTrajet. Sinon on enregistre directement.
    if (reservationsToCancel.length > 0) {
      setMotifModal({ reservations: reservationsToCancel.length, dates: toRemove.length });
      return;
    }
    await saveTrajet(null);
  }

  async function saveTrajet(choix: ChoixMotif | null) {
    const today = aujourdhuiParis();
    const decochees = instances.filter((i) => !datesSelected.has(i.date.slice(0, 10)));
    const toRemove = decochees.filter((i) => i.date.slice(0, 10) >= today);
    const pastRemoved = decochees.filter((i) => i.date.slice(0, 10) < today);
    const toAdd = Array.from(datesSelected).filter(
      (ds) => !instances.some((i) => i.date.slice(0, 10) === ds),
    );
    const removedIds = new Set(toRemove.map((i) => i.id));
    const aDesPassagers = reservations.some(
      (r) =>
        removedIds.has(r.trajet_instance_id) &&
        (r.statut === "pending" || r.statut === "accepted"),
    );

    // Les étapes ne sont pas atomiques entre elles : après une première
    // écriture réussie, un échec rafraîchit la page pour ne pas rejouer sur
    // un état périmé.
    let ecritureFaite = false;
    const echec = (message: string) => {
      setLoading(false);
      setMotifModal(null);
      toast.error(
        ecritureFaite ? `${message} Une partie des modifications a été enregistrée.` : message,
      );
      if (ecritureFaite) router.refresh();
    };

    setLoading(true);

    // L'heure de départ passe par le serveur : il relit l'ancienne heure et
    // prévient les passagers des dates à venir (in-app + push + e-mail).
    const trajetUpdate: {
      sens: Sens;
      places_total: number;
      rayon_detour_km: number;
      depart_adresse?: string;
      depart_position?: string;
      trajet_ligne?: string;
    } = {
      sens,
      places_total: places,
      rayon_detour_km: rayon,
    };
    if (editingAdresse && adresse) {
      trajetUpdate.depart_adresse = adresse.address;
      trajetUpdate.depart_position = `POINT(${adresse.lng} ${adresse.lat})`;
      if (route && route.geometry.coordinates.length >= 2) {
        const coords = route.geometry.coordinates
          .map(([lng, lat]) => `${lng} ${lat}`)
          .join(", ");
        trajetUpdate.trajet_ligne = `LINESTRING(${coords})`;
      }
    }

    const { error: updErr } = await supabase
      .from("trajets")
      .update(trajetUpdate as never)
      .eq("id", trajet.id);

    if (updErr) {
      echec(updErr.message);
      return;
    }
    ecritureFaite = true;

    if (toRemove.length > 0 && aDesPassagers) {
      if (!choix) {
        echec("Choisis un motif d'annulation.");
        return;
      }
      // Annulation atomique côté serveur : dates + réservations + motif,
      // passagers prévenus.
      const res = await annulerTrajet(
        trajet.id,
        choix,
        toRemove.map((i) => i.id),
      );
      if (!res.ok) {
        echec(messageErreurAnnulation(res.error));
        return;
      }
    }

    // Dates sans passager à prévenir (à venir sans réservation, ou passées) :
    // simple retrait, comme avant.
    const retraitsDirects = [...(aDesPassagers ? [] : toRemove), ...pastRemoved];
    if (retraitsDirects.length > 0) {
      const { error: instCancelErr } = await supabase
        .from("trajets_instances")
        .update({ annule_par_conducteur: true } as never)
        .in(
          "id",
          retraitsDirects.map((i) => i.id),
        );
      if (instCancelErr) {
        echec(instCancelErr.message);
        return;
      }
    }

    // Après les annulations : seuls les passagers des dates conservées
    // reçoivent l'avis de nouvel horaire.
    if (heureDepart !== trajet.heure_depart.slice(0, 5)) {
      const res = await modifierHoraire(trajet.id, heureDepart);
      if (!res.ok) {
        echec(messageErreurAnnulation(res.error));
        return;
      }
      if (res.count > 0) {
        toast.message(`${res.count} passager(s) prévenu(s) du nouvel horaire`);
      }
    }

    if (toAdd.length > 0) {
      const { error: addErr } = await supabase
        .from("trajets_instances")
        .insert(toAdd.map((d) => ({ trajet_id: trajet.id, date: d })));
      if (addErr) {
        echec(addErr.message);
        return;
      }
    }

    setLoading(false);
    setMotifModal(null);
    toast.success("Trajet mis à jour");
    router.push("/dashboard");
    router.refresh();
  }

  function toggleDate(d: string) {
    setDatesSelected((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  function toggleAllDates() {
    if (datesSelected.size === allDateStrings.length) {
      setDatesSelected(new Set());
    } else {
      setDatesSelected(new Set(allDateStrings));
    }
  }

  return (
    <>
    <form onSubmit={onSubmit} className="space-y-6">
      <Section title="Point de départ">
        {!editingAdresse ? (
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <MapPin className="size-4 text-slate-400 mt-0.5 shrink-0 dark:text-slate-500" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Adresse actuelle</p>
                <p className="text-sm text-slate-800 dark:text-slate-200">{trajet.depart_adresse}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditingAdresse(true)}
              className="text-xs font-medium text-emerald-700 hover:underline shrink-0 dark:text-emerald-400"
            >
              Changer
            </button>
          </div>
        ) : (
          <>
            <AddressAutocomplete
              value={adresse}
              onChange={setAdresse}
              placeholder="Saisis ta nouvelle adresse de départ"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setEditingAdresse(false);
                  setAdresse(null);
                }}
                className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
              >
                Annuler le changement
              </button>
            </div>
            {adresse && (
              <>
                <Map
                  center={[adresse.lng, adresse.lat]}
                  zoom={13}
                  markers={[
                    { lat: adresse.lat, lng: adresse.lng, label: "Départ" },
                    { lat: eglisePos.lat, lng: eglisePos.lng, label: "Église", color: "#a855f7" },
                  ]}
                  route={
                    route
                      ? {
                          coordinates: route.geometry.coordinates,
                          corridorKm: rayon,
                        }
                      : undefined
                  }
                  className="mt-3 h-64 w-full rounded-lg overflow-hidden"
                />
                <p className="mt-2 text-xs text-slate-500">
                  {routeLoading
                    ? "Calcul de l'itinéraire…"
                    : route
                      ? `Itinéraire : ${route.distanceKm.toFixed(1)} km · ${Math.round(route.durationSec / 60)} min · zone visible = ${rayon} km autour de la route`
                      : "Itinéraire non disponible. Le matching se fera en ligne droite."}
                </p>
              </>
            )}
          </>
        )}
      </Section>

      <Section title="Programme">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm opacity-80 dark:border-slate-700 dark:bg-slate-950">
          <div className="font-medium text-slate-800 dark:text-slate-200">{culte.libelle}</div>
          <div className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
            {formatProgramme({ jours_semaine: culte.jours_semaine, date_debut: culte.date_debut, date_fin: culte.date_fin, jour_semaine: culte.jour_semaine })} · {culte.heure.slice(0, 5)}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Le programme ne peut pas être modifié sur un trajet existant.
          </p>
        </div>
      </Section>

      <Section title="Dates où tu es disponible">
        {allDateStrings.length === 0 ? (
          <p className="text-sm text-slate-500">Aucune date disponible.</p>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Coche les dates où tu peux conduire.
              </p>
              <button
                type="button"
                onClick={toggleAllDates}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                {datesSelected.size === allDateStrings.length
                  ? "Tout décocher"
                  : "Tout cocher"}
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              {allDateStrings.map((ds) => {
                const checked = datesSelected.has(ds);
                const d = new Date(ds);
                return (
                  <label
                    key={ds}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm transition ${
                      checked
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-500"
                    }`}
                  >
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
          </>
        )}
      </Section>

      <Section title="Sens du trajet">
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              { v: "aller", l: "Aller seulement" },
              { v: "retour", l: "Retour seulement" },
              { v: "aller_retour", l: "Aller-retour" },
            ] as const
          ).map((s) => (
            <label
              key={s.v}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm transition ${
                sens === s.v
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-500"
              }`}
            >
              <input
                type="radio"
                name="sens"
                checked={sens === s.v}
                onChange={() => setSens(s.v)}
                className="sr-only"
              />
              {s.l}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Heure de départ">
        <label className="block">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Tu pars de chez toi vers
          </span>
          <input
            type="time"
            value={heureDepart}
            onChange={(e) => setHeureDepart(e.target.value)}
            step={300}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm sm:w-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Les passagers verront que tu pars entre <strong>{heureDepart}</strong>{" "}
            et <strong>{addMinutes(heureDepart, 30)}</strong>.
          </p>
        </label>
      </Section>

      <Section title="Détails">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Places disponibles
            </span>
            <input
              type="number"
              min={1}
              max={8}
              value={places}
              onChange={(e) => setPlaces(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Rayon de détour : <strong>{rayon} km</strong>
            </span>
            <input
              type="range"
              min={0.5}
              max={10}
              step={0.5}
              value={rayon}
              onChange={(e) => setRayon(Number(e.target.value))}
              className="mt-2 w-full"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-0.5 dark:text-slate-500">
              <span>1 km</span>
              <span>10 km</span>
            </div>
          </label>
        </div>
      </Section>

      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition dark:bg-emerald-600 dark:hover:bg-emerald-500"
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}
        Enregistrer les modifications
      </button>
    </form>

      <MotifAnnulationModal
        open={motifModal !== null}
        role="conducteur"
        titre="Retirer des dates avec des passagers ?"
        description={
          motifModal
            ? `${motifModal.reservations} réservation(s) sur ${motifModal.dates} date(s) seront annulée(s). Les passagers seront prévenus avec ton motif.`
            : undefined
        }
        confirmLabel="Annuler ces dates"
        loading={loading}
        onConfirm={(c) => void saveTrajet(c)}
        onClose={() => setMotifModal(null)}
      />
    </>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-300">{title}</h2>
      {children}
    </div>
  );
}
