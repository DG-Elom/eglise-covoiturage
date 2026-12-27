"use client";

import { useCallback, useEffect, useState } from "react";
import { Hand } from "lucide-react";
import { Badge } from "@/components/ui";
import { DemandesProchesSection } from "@/app/dashboard/demandes-proches-section";
import type { DemandeOuverte } from "@/lib/demandes-ouvertes";

/**
 * Juste après la publication : les fidèles qui attendaient une place sur ces
 * dates. Le conducteur les choisit ici, sans attendre qu'ils refassent une
 * recherche. Rien ne s'affiche si personne n'attend.
 */
export function DemandesEnAttente({ trajetId }: { trajetId: string }) {
  const [demandes, setDemandes] = useState<DemandeOuverte[]>([]);

  const charger = useCallback(async (): Promise<DemandeOuverte[]> => {
    try {
      const res = await fetch(`/api/trajets/${trajetId}/demandes`);
      if (!res.ok) return [];
      return ((await res.json()) as { demandes?: DemandeOuverte[] }).demandes ?? [];
    } catch {
      // Non bloquant : la même liste est sur l'accueil.
      return [];
    }
  }, [trajetId]);

  useEffect(() => {
    let annule = false;
    void charger().then((d) => {
      if (!annule) setDemandes(d);
    });
    return () => {
      annule = true;
    };
  }, [charger]);

  if (demandes.length === 0) return null;

  return (
    <section aria-labelledby="titre-en-attente">
      <h2
        id="titre-en-attente"
        className="flex items-center gap-2 text-xl font-bold text-ardoise dark:text-slate-100"
      >
        <Hand className="size-5 text-corail-texte dark:text-orange-300" aria-hidden="true" />
        Déjà en attente d&apos;une place
        <Badge tone="attente">{demandes.length}</Badge>
      </h2>
      <p className="mt-0.5 text-base text-ardoise-pale dark:text-slate-400">
        Tu peux les emmener tout de suite.
      </p>
      <DemandesProchesSection
        demandes={demandes}
        onPlace={() => void charger().then(setDemandes)}
      />
    </section>
  );
}
