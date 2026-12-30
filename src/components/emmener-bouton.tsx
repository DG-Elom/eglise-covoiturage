"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui";
import { confirmToast } from "@/lib/confirm";
import { humanizeApiError } from "@/lib/errors";

/**
 * Le conducteur choisit un passager : la place est réservée tout de suite et
 * le passager est prévenu par le serveur (v55).
 */
export function EmmenerBouton({
  demandeId,
  trajetInstanceId,
  prenom,
  quand,
  onPlace,
}: {
  demandeId: string;
  trajetInstanceId: string;
  prenom: string | null;
  /** « dim. 3 janvier », rappelé dans la confirmation. */
  quand: string;
  /** Appelé après une réussite, ou quand la demande n'est plus disponible. */
  onPlace?: () => void;
}) {
  const router = useRouter();
  const [envoi, setEnvoi] = useState(false);
  const qui = prenom ?? "cette personne";

  async function emmener() {
    const ok = await confirmToast(
      `Emmener ${qui} le ${quand} ? On lui envoie un message.`,
      { confirmLabel: "Oui, je l'emmène", cancelLabel: "Pas maintenant" },
    );
    if (!ok) return;
    setEnvoi(true);
    try {
      const res = await fetch(`/api/demandes/${demandeId}/placer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trajet_instance_id: trajetInstanceId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(humanizeApiError(data.error));
        // La liste affichée est périmée (déjà pris, trajet complet…).
        if (res.status === 409) {
          onPlace?.();
          router.refresh();
        }
        return;
      }
      toast.success(`Merci ! ${prenom ?? "Ton passager"} sait que tu l'emmènes.`);
      onPlace?.();
      router.refresh();
    } catch {
      toast.error("Pas de connexion. Vérifie ton réseau et réessaie.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Button size="sm" onClick={() => void emmener()} loading={envoi}>
      {!envoi && <UserPlus className="size-4" aria-hidden="true" />}
      {prenom ? `Emmener ${prenom}` : "Emmener cette personne"}
    </Button>
  );
}
