"use client";

import type { ReactNode } from "react";
import { Minus, Plus, SlidersHorizontal } from "lucide-react";
import { Card, SeatDots } from "@/components/ui";
import { cn } from "@/lib/utils";
import { PLACES_MAX, PLACES_MIN, bornerPlaces } from "@/lib/conducteur-ui";

/**
 * Briques communes aux formulaires conducteur (publication et édition) :
 * même carte d'étape, même stepper de places, même choix du sens, même
 * bloc « Options » replié.
 */

export function EtapeCard({
  numero,
  titre,
  aide,
  children,
}: {
  numero?: number;
  titre: string;
  aide?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-start gap-3">
        {numero != null && (
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emeraude-50 text-sm font-bold text-emeraude-700 dark:bg-emerald-950/40 dark:text-emeraude-400"
          >
            {numero}
          </span>
        )}
        <div>
          <h2 className="text-lg font-semibold text-ardoise dark:text-slate-100">{titre}</h2>
          {aide && <p className="text-sm text-ardoise-pale dark:text-slate-400">{aide}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

/** Classe d'une option cochable (radio/checkbox masquée dans un label). */
export function choixClasse(actif: boolean, className?: string) {
  return cn(
    "flex min-h-11 cursor-pointer items-center justify-center rounded-bouton border px-3 py-2 text-center text-base transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emeraude-700",
    actif
      ? "border-emeraude-700 bg-emeraude-50 font-semibold text-emeraude-800 dark:border-emeraude-400 dark:bg-emerald-950/40 dark:text-emerald-200"
      : "border-creme-300 bg-white text-ardoise-doux hover:border-ardoise-pale dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500",
    className,
  );
}

export type Sens = "aller" | "retour" | "aller_retour";

const SENS_OPTIONS: Array<{ v: Sens; l: string }> = [
  { v: "aller_retour", l: "Aller-retour" },
  { v: "aller", l: "Aller seulement" },
  { v: "retour", l: "Retour seulement" },
];

export function SensChoix({ value, onChange }: { value: Sens; onChange: (s: Sens) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Sens du trajet</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {SENS_OPTIONS.map((s) => (
          <label key={s.v} className={choixClasse(value === s.v)}>
            <input
              type="radio"
              name="sens"
              checked={value === s.v}
              onChange={() => onChange(s.v)}
              className="sr-only"
            />
            {s.l}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Stepper − / + pour les places, avec aperçu en pastilles. */
export function PlacesStepper({
  value,
  onChange,
  min = PLACES_MIN,
  max = PLACES_MAX,
  hint,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  hint?: string;
}) {
  const bouton =
    "flex size-12 items-center justify-center rounded-full border border-creme-300 bg-white text-ardoise transition hover:bg-creme-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800";
  return (
    <div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          className={bouton}
          onClick={() => onChange(bornerPlaces(value - 1, min, max))}
          disabled={value <= min}
          aria-label="Une place de moins"
        >
          <Minus className="size-5" strokeWidth={2} aria-hidden="true" />
        </button>
        <output
          aria-live="polite"
          aria-label={`${value} place${value > 1 ? "s" : ""}`}
          className="min-w-[4.5rem] text-center text-2xl font-bold text-ardoise dark:text-slate-100"
        >
          {value}
          <span className="block text-sm font-medium text-ardoise-pale dark:text-slate-400">
            place{value > 1 ? "s" : ""}
          </span>
        </output>
        <button
          type="button"
          className={bouton}
          onClick={() => onChange(bornerPlaces(value + 1, min, max))}
          disabled={value >= max}
          aria-label="Une place de plus"
        >
          <Plus className="size-5" strokeWidth={2} aria-hidden="true" />
        </button>
        <SeatDots total={value} prises={0} className="ml-1" />
      </div>
      {hint && <p className="mt-2 text-sm text-ardoise-pale dark:text-slate-400">{hint}</p>}
    </div>
  );
}

/** Rayon de détour, replié par défaut dans « Options » (valeur par défaut 5 km). */
export function OptionsRayon({ rayon, onChange }: { rayon: number; onChange: (km: number) => void }) {
  return (
    <details className="group rounded-carte border border-creme-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-medium text-ardoise-doux dark:text-slate-300">
        <SlidersHorizontal className="size-5" strokeWidth={2} aria-hidden="true" />
        Options
        <span className="ml-auto text-sm font-normal text-ardoise-pale dark:text-slate-400">
          Détour jusqu&apos;à {rayon} km
        </span>
      </summary>
      <label className="mt-3 block">
        <span className="text-base text-ardoise-doux dark:text-slate-300">
          Jusqu&apos;où acceptes-tu un détour ? <strong>{rayon} km</strong>
        </span>
        <input
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={rayon}
          onChange={(e) => onChange(Number(e.target.value))}
          className="mt-2 w-full accent-emeraude-700"
        />
        <span className="mt-0.5 flex justify-between text-sm text-ardoise-pale dark:text-slate-400">
          <span>0,5 km</span>
          <span>10 km</span>
        </span>
      </label>
    </details>
  );
}
