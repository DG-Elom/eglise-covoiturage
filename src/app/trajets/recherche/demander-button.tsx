"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
      <Badge tone="neutre" className="shrink-0 px-3 py-2">
        C&apos;est ton trajet
      </Badge>
    );
  }

  const complet = placesRestantes <= 0;

  return (
    <Button
      size="sm"
      variant={complet ? "complet" : "primaire"}
      onClick={onClick}
      disabled={complet || busy}
      aria-disabled={complet || busy}
      loading={loading}
    >
      {complet ? "Complet" : "Demander"}
    </Button>
  );
}
