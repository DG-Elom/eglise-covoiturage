"use client";

import { useState } from "react";
import { Clock, MapPin, Route } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { ProfileRatingBadge } from "@/components/profile-rating-badge";
import { PlacesRestantesLive } from "@/components/places-restantes-live";
import { Badge } from "@/components/ui/badge";
import { formatDetour } from "@/lib/detour";
import { cn } from "@/lib/utils";
import { DemanderButton } from "./demander-button";
import type { ConducteurRating } from "./page";

/** Ligne renvoyée par la RPC `trajets_compatibles`. */
export type TrajetCompatible = {
  trajet_id: string;
  trajet_instance_id: string;
  conducteur_id: string;
  conducteur_prenom: string;
  conducteur_photo_url: string | null;
  depart_adresse: string;
  heure_depart: string;
  places_restantes: number;
  places_total: number;
  detour_km: number;
  score: number;
  dans_zone: boolean;
};

/**
 * Carte d'un trajet proposé : conducteur, heure, départ, détour, pastilles de
 * sièges (temps réel) et bouton « Demander » (≥ 44 px). Quand le trajet se
 * remplit pendant que la page est ouverte, la carte affiche « Complet » et le
 * bouton se désactive.
 */
export function TrajetCard({
  trajet,
  ownTrip,
  onReserve,
  reserving,
  outOfZone = false,
  rating,
}: {
  trajet: TrajetCompatible;
  ownTrip: boolean;
  onReserve: (t: TrajetCompatible) => void;
  reserving: string | null;
  outOfZone?: boolean;
  rating?: ConducteurRating;
}) {
  // Valeur live (comptage hors RLS) : passe à 0 si le trajet se remplit.
  const [placesRestantes, setPlacesRestantes] = useState(trajet.places_restantes);
  const complet = placesRestantes <= 0;
  const heure = trajet.heure_depart.slice(0, 5);

  return (
    <li
      data-testid="trajet-card"
      aria-label={`Trajet avec ${trajet.conducteur_prenom}, départ à ${heure}`}
      className={cn(
        "rounded-carte border bg-white p-4 shadow-carte dark:bg-slate-900",
        outOfZone ? "border-corail-200 dark:border-orange-900/60" : "border-creme-200 dark:border-slate-800",
        complet && "opacity-80",
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar
          userId={trajet.conducteur_id}
          photoUrl={trajet.conducteur_photo_url}
          prenom={trajet.conducteur_prenom}
          nom=""
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-lg font-semibold text-ardoise dark:text-slate-100">
              {trajet.conducteur_prenom}
            </span>
            {rating && rating.count > 0 && (
              <ProfileRatingBadge avg={rating.avg} count={rating.count} size="sm" />
            )}
            {outOfZone && <Badge tone="attente">Un peu plus loin</Badge>}
          </div>

          <p className="mt-1 flex items-center gap-1.5 text-base text-ardoise dark:text-slate-100">
            <Clock className="size-4 shrink-0 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
            Départ à <strong className="font-semibold">{heure}</strong>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{trajet.depart_adresse}</span>
          </p>
          <p
            className={cn(
              "mt-0.5 flex items-center gap-1.5 text-sm",
              outOfZone ? "text-corail-texte dark:text-orange-300" : "text-ardoise-pale dark:text-slate-400",
            )}
          >
            <Route className="size-4 shrink-0" aria-hidden="true" />
            <span>Détour : {formatDetour(trajet.detour_km)}</span>
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-creme-200 pt-3 dark:border-slate-800">
        <PlacesRestantesLive
          trajetInstanceId={trajet.trajet_instance_id}
          placesTotal={trajet.places_total}
          initialPlacesRestantes={trajet.places_restantes}
          onChange={setPlacesRestantes}
        />
        <DemanderButton
          placesRestantes={placesRestantes}
          loading={reserving === trajet.trajet_instance_id}
          busy={reserving !== null}
          ownTrip={ownTrip}
          onClick={() => onReserve(trajet)}
        />
      </div>
    </li>
  );
}
