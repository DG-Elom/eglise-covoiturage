import Link from "next/link";
import { Heart, HeartHandshake } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Card } from "@/components/ui";
import { phrasePersonnesAmenees } from "@/lib/accueil";

export type MerciRecu = {
  id: string;
  message: string;
  created_at: string;
  auteur: { id: string; prenom: string; nom: string; photo_url: string | null } | null;
};

/**
 * Moments de remerciement : compteur discret « Tu as amené N personnes au
 * culte » (conducteur) et derniers mots de remerciement reçus. Rien n'est
 * affiché tant qu'il n'y a ni l'un ni l'autre.
 */
export function RemerciementsSection({
  personnesAmenees,
  mercis,
  userId,
}: {
  personnesAmenees: number;
  mercis: MerciRecu[];
  userId: string;
}) {
  if (personnesAmenees === 0 && mercis.length === 0) return null;

  return (
    <section aria-labelledby="titre-remerciements">
      <Card className="border-or-100 bg-or-50/70 dark:border-yellow-900/40 dark:bg-yellow-950/20">
        <h2
          id="titre-remerciements"
          className="flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100"
        >
          <HeartHandshake className="size-5 text-or-texte dark:text-yellow-300" aria-hidden="true" />
          Merci pour ce que tu fais
        </h2>

        {personnesAmenees > 0 && (
          <p className="mt-2 text-base text-ardoise-doux dark:text-slate-300">
            <strong className="font-bold text-emeraude-700 dark:text-emeraude-400">
              {phrasePersonnesAmenees(personnesAmenees)}
            </strong>
            . Ton engagement compte pour la famille.
          </p>
        )}

        {mercis.length > 0 && (
          <ul className="mt-3 space-y-2">
            {mercis.map((m) => (
              <li
                key={m.id}
                className="flex items-start gap-3 rounded-bouton bg-white/80 p-3 dark:bg-slate-900/60"
              >
                {m.auteur ? (
                  <Avatar
                    userId={m.auteur.id}
                    photoUrl={m.auteur.photo_url}
                    prenom={m.auteur.prenom}
                    nom={m.auteur.nom}
                    size="sm"
                  />
                ) : (
                  <Heart className="mt-0.5 size-5 shrink-0 text-corail" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ardoise dark:text-slate-100">
                    {m.auteur ? `${m.auteur.prenom} te dit merci` : "Un mot de remerciement"}
                  </p>
                  <p className="break-words text-base text-ardoise-doux dark:text-slate-300">
                    « {m.message} »
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {mercis.length > 0 && (
          <Link
            href={`/u/${userId}`}
            className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-emeraude-700 underline-offset-4 hover:underline dark:text-emeraude-400"
          >
            Voir tous mes remerciements
          </Link>
        )}
      </Card>
    </section>
  );
}
