import { Car } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  InactiveConducteursList,
  type InactiveConducteur,
} from "./inactive-conducteurs-list";

type Conducteur = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  photo_url: string | null;
  charte_acceptee_at: string;
};

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export default async function InactiveConducteursPage() {
  const supabase = await createClient();

  const { data: conducteursRaw } = await supabase
    .from("profiles")
    .select("id, prenom, nom, telephone, photo_url, charte_acceptee_at")
    .in("role", ["conducteur", "les_deux"])
    .eq("suspended", false)
    .not("charte_acceptee_at", "is", null);

  const candidats = (conducteursRaw ?? []) as Conducteur[];
  const ids = candidats.map((p) => p.id);

  const actifsIds = new Set<string>();
  if (ids.length > 0) {
    const { data: avecTrajet } = await supabase
      .from("trajets")
      .select("conducteur_id")
      .eq("actif", true)
      .in("conducteur_id", ids);
    for (const t of (avecTrajet ?? []) as Array<{ conducteur_id: string }>) {
      actifsIds.add(t.conducteur_id);
    }
  }

  const inactifs: InactiveConducteur[] = candidats
    .filter((p) => !actifsIds.has(p.id))
    .map((p) => ({
      id: p.id,
      prenom: p.prenom,
      nom: p.nom,
      telephone: p.telephone,
      photo_url: p.photo_url,
      days: daysSince(p.charte_acceptee_at),
    }))
    .sort((a, b) => b.days - a.days);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Conducteurs sans trajet actif
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Membres inscrits comme conducteurs qui n&apos;ont publié aucun trajet
          actif. À relancer.
        </p>
      </div>

      {inactifs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
          <Car className="mx-auto mb-2 size-6 text-emerald-600 dark:text-emerald-400" />
          Tous les conducteurs ont au moins un trajet actif.
        </div>
      ) : (
        <InactiveConducteursList inactifs={inactifs} />
      )}
    </div>
  );
}
