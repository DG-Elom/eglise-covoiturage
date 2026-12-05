"use client";

import { Check, X } from "lucide-react";
import { Button } from "@/components/ui";

/**
 * Boutons d'une demande en attente (B13) : libellés texte visibles, et un
 * nom accessible qui commence par ce texte puis nomme le passager.
 */
export function DemandeActions({
  prenom,
  loading,
  disabled,
  onAccept,
  onRefuse,
}: {
  prenom: string;
  loading: "accept" | "refuse" | null;
  disabled: boolean;
  onAccept: () => void;
  onRefuse: () => void;
}) {
  return (
    <div className="flex gap-2">
      <Button
        variant="secondaire"
        size="sm"
        onClick={onRefuse}
        disabled={disabled}
        loading={loading === "refuse"}
        aria-label={`Refuser la demande de ${prenom}`}
      >
        {loading !== "refuse" && <X className="size-4" aria-hidden="true" />}
        Refuser
      </Button>
      <Button
        variant="primaire"
        size="sm"
        onClick={onAccept}
        disabled={disabled}
        loading={loading === "accept"}
        aria-label={`Accepter la demande de ${prenom}`}
      >
        {loading !== "accept" && <Check className="size-4" aria-hidden="true" />}
        Accepter
      </Button>
    </div>
  );
}
