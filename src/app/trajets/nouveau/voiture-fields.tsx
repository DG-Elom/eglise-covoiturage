"use client";

import { Car } from "lucide-react";
import { Card, Field, Input } from "@/components/ui";
import type { createClient } from "@/lib/supabase/client";
import { erreurVoiture, voitureAEnregistrer, type Voiture } from "@/lib/onboarding";

type ClientProfils = ReturnType<typeof createClient>;

/**
 * Enregistre la voiture sur le profil avant la première publication.
 * Renvoie un message d'erreur à afficher, ou null si c'est bon : en cas
 * d'erreur, l'appelant ne doit PAS créer le trajet.
 */
export async function sauverVoiture(
  supabase: ClientProfils,
  userId: string,
  voiture: Voiture,
): Promise<string | null> {
  const invalide = erreurVoiture(voiture);
  if (invalide) return invalide;
  const { error } = await supabase
    .from("profiles")
    .update(voitureAEnregistrer(voiture))
    .eq("id", userId);
  return error ? "Ta voiture n'a pas pu être enregistrée. Réessaie dans un instant." : null;
}

/** Mini-formulaire montré seulement si le profil n'a pas encore de voiture. */
export function VoitureFields({
  value,
  onChange,
  error,
}: {
  value: Voiture;
  onChange: (voiture: Voiture) => void;
  error?: string | null;
}) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emeraude-50 text-emeraude-700 dark:bg-emeraude-900/30 dark:text-emeraude-400"
          aria-hidden="true"
        >
          <Car className="size-5" strokeWidth={2} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-ardoise dark:text-slate-100">Ta voiture</h2>
          <p className="text-sm text-ardoise-pale dark:text-slate-400">
            Pour ton premier trajet : tes passagers la reconnaîtront plus vite. On ne te le redemandera pas.
          </p>
        </div>
      </div>
      <Field id="voiture-modele" label="Modèle" error={error ?? undefined}>
        <Input
          id="voiture-modele"
          placeholder="Toyota Corolla"
          value={value.modele}
          onChange={(e) => onChange({ ...value, modele: e.target.value })}
          aria-invalid={!!error}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="voiture-couleur" label="Couleur" optional>
          <Input
            id="voiture-couleur"
            placeholder="Blanche"
            value={value.couleur}
            onChange={(e) => onChange({ ...value, couleur: e.target.value })}
          />
        </Field>
        <Field id="voiture-plaque" label="Plaque" optional>
          <Input
            id="voiture-plaque"
            placeholder="AA-123-BB"
            autoCapitalize="characters"
            value={value.plaque}
            onChange={(e) => onChange({ ...value, plaque: e.target.value })}
          />
        </Field>
      </div>
    </Card>
  );
}
