"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { toast } from "sonner";

export function ShareImpactButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const url = "https://icc-covoit.fr";
  const message = `${text}\n\nRejoins le covoiturage ICC Metz 👉 ${url}`;

  async function share() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Notre impact — Covoiturage ICC Metz",
          text,
          url,
        });
        return;
      } catch {
        // annulé ou non supporté : on retombe sur la copie
      }
    }
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast.success("Carte d'impact copiée");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("La copie n'a pas marché. Réessaie.");
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-bouton bg-white px-5 text-base font-semibold text-emeraude-800 shadow-douce hover:bg-emeraude-50 focus-visible:outline-white"
    >
      {copied ? <Check className="size-5" aria-hidden="true" /> : <Share2 className="size-5" aria-hidden="true" />}
      {copied ? "Copié !" : "Partager notre impact"}
    </button>
  );
}
