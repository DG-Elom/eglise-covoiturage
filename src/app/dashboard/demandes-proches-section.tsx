"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Car, Clock, MapPin, Navigation, Plus } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { EmmenerBouton } from "@/components/emmener-bouton";
import { Button, buttonVariants } from "@/components/ui";
import type { DemandeOuverte } from "@/lib/demandes-ouvertes";
import { formatDistance } from "@/lib/distance";

export type DemandeProcheRow = DemandeOuverte;

/** Au-delà, la liste se déplie : elle ne doit pas repousser « Mes trajets ». */
const NB_VISIBLES = 3;

function formatDemandeeLe(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

const SENS_LABEL: Record<DemandeProcheRow["sens"], string> = {
  aller: "Aller",
  retour: "Retour",
};

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "long",
  });
}

export function DemandesProchesSection({
  demandes,
  onPlace,
}: {
  demandes: DemandeProcheRow[];
  /** Pour une liste chargée côté client : la recharger après un choix. */
  onPlace?: () => void;
}) {
  const [toutes, setToutes] = useState(false);
  // L'accueil arrive en flux : la section n'existe pas encore quand le
  // navigateur cherche l'ancre du lien de l'alerte (/dashboard#demandes).
  useEffect(() => {
    if (window.location.hash === "#demandes") {
      document.getElementById("demandes")?.scrollIntoView();
    }
  }, []);

  const visibles = toutes ? demandes : demandes.slice(0, NB_VISIBLES);
  const cachees = demandes.length - visibles.length;

  return (
    <>
      <ul className="mt-3 space-y-3">
        {visibles.map((d) => (
          <li
            key={d.id}
            className="rounded-carte border border-corail-100 bg-corail-50 p-4 dark:border-orange-900/50 dark:bg-orange-950/20"
          >
            <div className="flex items-start gap-3">
              <Avatar
                userId={d.passager?.id}
                photoUrl={d.passager?.photo_url ?? null}
                prenom={d.passager?.prenom}
                nom={d.passager?.nom ?? ""}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-base font-semibold text-ardoise dark:text-slate-100">
                    {d.passager?.prenom} {d.passager?.nom}
                  </span>
                  <span className="text-sm text-ardoise-pale dark:text-slate-400">
                    {d.culte?.libelle}
                  </span>
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-sm text-ardoise-doux dark:text-slate-300">
                  <Calendar className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {formatDate(d.date)}
                    {d.culte?.heure ? ` à ${d.culte.heure.slice(0, 5)}` : ""} ·{" "}
                    {SENS_LABEL[d.sens]}
                  </span>
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
                  <MapPin className="mt-0.5 size-4 shrink-0" />
                  <span className="truncate">{d.pickup_adresse}</span>
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-sm">
                  <Navigation className="mt-0.5 size-4 shrink-0 text-emeraude-700 dark:text-emeraude-400" />
                  {d.distance ? (
                    <span className="font-medium text-emeraude-texte dark:text-emeraude-300">
                      À {formatDistance(d.distance.km)} de ton départ
                      <span className="font-normal text-ardoise-pale dark:text-slate-400">
                        {" "}
                        (à vol d&apos;oiseau
                        {d.distance.compatible ? "" : ", depuis un autre de tes trajets"})
                      </span>
                    </span>
                  ) : (
                    <span className="text-ardoise-pale dark:text-slate-400">
                      Distance inconnue : crée un trajet pour la voir
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
                  <Clock className="mt-0.5 size-4 shrink-0" />
                  <span>Demandée le {formatDemandeeLe(d.created_at)}</span>
                </div>
                {d.notes && (
                  <p className="mt-1 text-sm italic text-ardoise-pale dark:text-slate-400">
                    « {d.notes} »
                  </p>
                )}
                {d.possibilite.type === "place" && (
                  <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-emeraude-texte dark:text-emeraude-300">
                    <Car className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      Il te reste {d.possibilite.places_restantes} place
                      {d.possibilite.places_restantes > 1 ? "s" : ""}, départ à{" "}
                      {d.possibilite.heure_depart.slice(0, 5)}
                    </span>
                  </p>
                )}
                {d.possibilite.type === "complet" && (
                  <p className="mt-2 flex items-start gap-1.5 text-sm text-ardoise-doux dark:text-slate-300">
                    <Car className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>Ta voiture est déjà complète ce jour-là</span>
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                  {d.possibilite.type === "place" && (
                    <EmmenerBouton
                      demandeId={d.id}
                      trajetInstanceId={d.possibilite.trajet_instance_id}
                      prenom={d.passager?.prenom ?? null}
                      quand={formatDate(d.date)}
                      onPlace={onPlace}
                    />
                  )}
                  {d.culte && d.possibilite.type === "aucun_trajet" && (
                    <Link
                      href={`/trajets/nouveau?culte=${d.culte.id}&date=${d.date}&sens=${d.sens}`}
                      className={buttonVariants({ variant: "primaire", size: "sm" })}
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      {d.passager?.prenom
                        ? `Proposer un trajet à ${d.passager.prenom}`
                        : "Proposer un trajet"}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {cachees > 0 && (
        <Button variant="secondaire" fullWidth className="mt-3" onClick={() => setToutes(true)}>
          Voir {cachees > 1 ? `les ${cachees} autres demandes` : "l'autre demande"}
        </Button>
      )}
    </>
  );
}
