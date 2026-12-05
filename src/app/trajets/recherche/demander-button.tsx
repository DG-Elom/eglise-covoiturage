"use client";

import { Loader2 } from "lucide-react";

/**
 * Bouton « Demander » d'un trajet proposé. Quand il ne reste aucune place
 * (compteur hors RLS, mis à jour en temps réel), il affiche « Complet » et
 * reste désactivé. Sur un trajet dont l'utilisateur est le conducteur, aucun
 * bouton : une simple mention « C'est ton trajet ».
 */
export function DemanderButton({
  placesRestantes,
  loading,
  busy,
  ownTrip = false,
  onClick,
}: {
  placesRestantes: number;
  /** Cette demande-ci est en cours d'envoi. */
  loading: boolean;
  /** Une demande (celle-ci ou une autre) est en cours d'envoi. */
  busy: boolean;
  /** L'utilisateur connecté est le conducteur de ce trajet. */
  ownTrip?: boolean;
  onClick: () => void;
}) {
  if (ownTrip) {
    return (
      <span className="shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        C&apos;est ton trajet
      </span>
    );
  }

  const complet = placesRestantes <= 0;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={complet || busy}
      aria-disabled={complet || busy}
      className={`rounded-lg px-3 py-2 text-xs font-medium transition active:scale-95 transition-transform shrink-0 disabled:cursor-not-allowed ${
        complet
          ? "bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300"
          : "bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 dark:hover:bg-emerald-500"
      }`}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : complet ? "Complet" : "Demander"}
    </button>
  );
}
