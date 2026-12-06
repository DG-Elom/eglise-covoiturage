"use client";

import { useMemo, useState } from "react";
import { Car, ChevronLeft, ChevronRight, UserRound } from "lucide-react";
import { Card, IconButton } from "@/components/ui";
import { cn } from "@/lib/utils";
import { DayDetail, type DayEvent } from "./day-detail";

/** Nom accessible d'une case : « dimanche 14 décembre, 2 trajets ». */
export function libelleJour(date: Date, nbTrajets: number): string {
  const jour = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  if (nbTrajets === 0) return jour;
  return `${jour}, ${nbTrajets} trajet${nbTrajets > 1 ? "s" : ""}`;
}

export type CalendrierConducteurTrajet = {
  id: string;
  depart_adresse: string;
  heure_depart: string;
  sens: "aller" | "retour" | "aller_retour";
  cultes: { libelle: string; heure: string } | null;
  trajets_instances: Array<{
    id: string;
    date: string;
    annule_par_conducteur: boolean;
    reservations: Array<{
      id: string;
      statut:
        | "pending"
        | "accepted"
        | "refused"
        | "cancelled"
        | "completed"
        | "no_show";
    }>;
  }>;
};

export type CalendrierPassagerReservation = {
  id: string;
  statut:
    | "pending"
    | "accepted"
    | "refused"
    | "cancelled"
    | "completed"
    | "no_show";
  sens: "aller" | "retour";
  pickup_adresse: string;
  trajets_instances: {
    id: string;
    date: string;
    trajets: {
      depart_adresse: string;
      heure_depart: string;
      cultes: { libelle: string; heure: string } | null;
      conducteur: { prenom: string } | null;
    } | null;
  } | null;
};

const MONTH_NAMES = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const WEEKDAY_NAMES = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildEventsByDay(
  trajets: CalendrierConducteurTrajet[],
  reservations: CalendrierPassagerReservation[],
): Map<string, DayEvent[]> {
  const map = new Map<string, DayEvent[]>();

  for (const t of trajets) {
    for (const inst of t.trajets_instances) {
      if (inst.annule_par_conducteur) continue;
      const heure =
        t.cultes?.heure?.slice(0, 5) ?? t.heure_depart.slice(0, 5);
      const ev: DayEvent = {
        kind: "conducteur",
        id: inst.id,
        date: inst.date,
        libelle: t.cultes?.libelle ?? "Trajet",
        heure,
        depart_adresse: t.depart_adresse,
        nb_reservations: inst.reservations.filter(
          (r) => r.statut === "accepted" || r.statut === "pending",
        ).length,
      };
      const arr = map.get(inst.date);
      if (arr) arr.push(ev);
      else map.set(inst.date, [ev]);
    }
  }

  for (const r of reservations) {
    const inst = r.trajets_instances;
    if (!inst) continue;
    const trajet = inst.trajets;
    const heure =
      trajet?.cultes?.heure?.slice(0, 5) ??
      trajet?.heure_depart.slice(0, 5) ??
      "";
    const ev: DayEvent = {
      kind: "passager",
      id: r.id,
      date: inst.date,
      libelle: trajet?.cultes?.libelle ?? "Trajet",
      heure,
      conducteur_prenom: trajet?.conducteur?.prenom ?? "—",
      statut: r.statut,
    };
    const arr = map.get(inst.date);
    if (arr) arr.push(ev);
    else map.set(inst.date, [ev]);
  }

  return map;
}

export function CalendrierView({
  trajets,
  reservations,
  initialYear,
  initialMonth,
}: {
  trajets: CalendrierConducteurTrajet[];
  reservations: CalendrierPassagerReservation[];
  initialYear: number;
  initialMonth: number;
}) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const eventsByDay = useMemo(
    () => buildEventsByDay(trajets, reservations),
    [trajets, reservations],
  );

  const todayStr = ymd(new Date());

  const cells = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startWeekday);
    const out: Array<{ date: Date; dateStr: string; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i,
      );
      out.push({
        date: d,
        dateStr: ymd(d),
        inMonth: d.getMonth() === month,
      });
    }
    return out;
  }, [year, month]);

  function prev() {
    setSelectedDate(null);
    if (month === 0) {
      setYear(year - 1);
      setMonth(11);
    } else {
      setMonth(month - 1);
    }
  }

  function next() {
    setSelectedDate(null);
    if (month === 11) {
      setYear(year + 1);
      setMonth(0);
    } else {
      setMonth(month + 1);
    }
  }

  const selectedEvents = selectedDate ? eventsByDay.get(selectedDate) ?? [] : [];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold capitalize text-ardoise dark:text-slate-100" aria-live="polite">
          {MONTH_NAMES[month]} {year}
        </h2>
        <div className="flex gap-1">
          <IconButton
            variant="contour"
            onClick={prev}
            aria-label="Mois précédent"
            icon={<ChevronLeft className="size-5" />}
          />
          <IconButton
            variant="contour"
            onClick={next}
            aria-label="Mois suivant"
            icon={<ChevronRight className="size-5" />}
          />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-4 grid grid-cols-7 gap-1 text-center text-sm font-medium text-ardoise-pale dark:text-slate-400"
      >
        {WEEKDAY_NAMES.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((c) => {
          const events = eventsByDay.get(c.dateStr) ?? [];
          const hasConducteur = events.some((e) => e.kind === "conducteur");
          const hasPassager = events.some((e) => e.kind === "passager");
          const isToday = c.dateStr === todayStr;
          const isSelected = c.dateStr === selectedDate;
          const tinted = events.length > 0;

          const colors = !c.inMonth
            ? "border-transparent font-normal text-ardoise-pale dark:text-slate-400"
            : tinted
              ? "border-emeraude-200 bg-emeraude-50 text-ardoise hover:bg-emeraude-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-slate-100 dark:hover:bg-emerald-900/30"
              : "border-creme-200 bg-white text-ardoise-doux hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800";

          return (
            <button
              key={c.dateStr}
              type="button"
              onClick={() => setSelectedDate(c.dateStr)}
              aria-label={libelleJour(c.date, events.length)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              className={cn(
                "relative flex aspect-square min-h-11 flex-col items-center justify-start rounded-bouton border p-1 text-sm transition",
                colors,
                isToday && "font-bold ring-2 ring-emeraude-700 dark:ring-emeraude-400",
                isSelected && "bg-ardoise text-white hover:bg-ardoise dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-100",
              )}
            >
              <span>{c.date.getDate()}</span>
              {(hasConducteur || hasPassager) && (
                <span aria-hidden="true" className="mt-1 flex gap-0.5">
                  {hasConducteur && (
                    <Car
                      className={cn(
                        "size-3.5",
                        isSelected ? "text-white dark:text-slate-900" : "text-emeraude-700 dark:text-emeraude-400",
                      )}
                    />
                  )}
                  {hasPassager && (
                    <UserRound
                      className={cn(
                        "size-3.5",
                        isSelected ? "text-white dark:text-slate-900" : "text-corail-texte dark:text-corail-200",
                      )}
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-ardoise-pale dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Car className="size-4 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" /> Je conduis
        </span>
        <span className="inline-flex items-center gap-1.5">
          <UserRound className="size-4 text-corail-texte dark:text-corail-200" aria-hidden="true" /> Je suis passager
        </span>
      </div>

      {selectedDate && (
        <div className="mt-5 border-t border-creme-200 pt-5 dark:border-slate-700">
          <DayDetail dateStr={selectedDate} events={selectedEvents} />
        </div>
      )}
    </Card>
  );
}
