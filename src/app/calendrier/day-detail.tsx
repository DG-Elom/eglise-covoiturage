"use client";

import Link from "next/link";
import { CalendarX2, Car, MapPin, UserRound } from "lucide-react";
import { Badge, EmptyState, type BadgeTone } from "@/components/ui";

type StatutResa = "pending" | "accepted" | "refused" | "cancelled" | "completed" | "no_show";

export type DayEvent =
  | {
      kind: "conducteur";
      id: string;
      date: string;
      libelle: string;
      heure: string;
      depart_adresse: string;
      nb_reservations: number;
    }
  | {
      kind: "passager";
      id: string;
      date: string;
      libelle: string;
      heure: string;
      conducteur_prenom: string;
      statut: StatutResa;
    };

/** Libellé et ton du badge de statut d'une réservation passager. */
export const STATUT_RESA: Record<StatutResa, { label: string; tone: BadgeTone }> = {
  pending: { label: "En attente", tone: "attente" },
  accepted: { label: "Acceptée", tone: "succes" },
  refused: { label: "Refusée", tone: "erreur" },
  cancelled: { label: "Annulée", tone: "complet" },
  completed: { label: "Effectuée", tone: "succes" },
  no_show: { label: "Absent", tone: "erreur" },
};

function formatLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function DayDetail({
  dateStr,
  events,
}: {
  dateStr: string;
  events: DayEvent[];
}) {
  return (
    <div>
      <h3 className="text-lg font-bold capitalize text-ardoise dark:text-slate-100">
        {formatLongDate(dateStr)}
      </h3>

      {events.length === 0 ? (
        <EmptyState
          icon={<CalendarX2 className="size-8" aria-hidden="true" />}
          title="Rien de prévu ce jour-là"
          className="py-6"
        />
      ) : (
        <ul className="mt-3 space-y-2">
          {events
            .slice()
            .sort((a, b) => a.heure.localeCompare(b.heure))
            .map((ev) => {
              const statut = ev.kind === "passager" ? STATUT_RESA[ev.statut] : null;
              return (
                <li key={`${ev.kind}-${ev.id}`}>
                  <Link
                    href="/dashboard"
                    className="block min-h-11 rounded-bouton border border-creme-200 bg-white p-3 text-base transition hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {ev.kind === "conducteur" ? (
                        <Badge tone="succes">
                          <Car className="size-4" aria-hidden="true" /> Je conduis
                        </Badge>
                      ) : (
                        <Badge tone="attente">
                          <UserRound className="size-4" aria-hidden="true" /> Passager
                        </Badge>
                      )}
                      <span className="font-semibold text-ardoise dark:text-slate-100">{ev.libelle}</span>
                      {ev.heure && (
                        <span className="text-sm text-ardoise-pale dark:text-slate-400">· {ev.heure}</span>
                      )}
                    </div>

                    {ev.kind === "conducteur" ? (
                      <div className="mt-1.5 space-y-1 text-sm text-ardoise-pale dark:text-slate-400">
                        <div className="flex items-center gap-1">
                          <MapPin className="size-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{ev.depart_adresse}</span>
                        </div>
                        <div>
                          {ev.nb_reservations === 0
                            ? "Pas encore de réservation"
                            : `${ev.nb_reservations} réservation${ev.nb_reservations > 1 ? "s" : ""}`}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ardoise-pale dark:text-slate-400">
                        <span>Avec {ev.conducteur_prenom}</span>
                        {statut && <Badge tone={statut.tone}>{statut.label}</Badge>}
                      </div>
                    )}
                  </Link>
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}
