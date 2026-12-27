"use client";

import { useEffect } from "react";
import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { Button, Card, buttonVariants } from "@/components/ui";
import { confettisSobres } from "@/lib/confettis";
import { DemandesEnAttente } from "./demandes-en-attente";

/** Écran chaleureux après publication ; confettis sobres au tout premier trajet. */
export function PublicationConfirmee({
  nbDates,
  premierTrajet,
  trajetId,
  onAutreTrajet,
}: {
  nbDates: number;
  /** Trajet publié : montre qui attend déjà une place sur ses dates. */
  trajetId?: string;
  premierTrajet: boolean;
  onAutreTrajet: () => void;
}) {
  useEffect(() => {
    if (premierTrajet) void confettisSobres();
  }, [premierTrajet]);

  return (
    <div className="space-y-6">
      <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center" role="status">
        <span
          aria-hidden="true"
          className="flex size-16 items-center justify-center rounded-full bg-or-100 text-or-texte"
        >
          <HeartHandshake className="size-8" strokeWidth={2} />
        </span>
        <h2 className="text-2xl font-bold text-ardoise dark:text-slate-100">
          Merci ! Ton trajet est publié
        </h2>
        <p className="max-w-sm text-base text-ardoise-doux dark:text-slate-300">
          {nbDates > 1
            ? `Tes ${nbDates} dates sont ouvertes à tous.`
            : "Ta date est ouverte à tous."}{" "}
          Tu recevras une notification à chaque demande, et c&apos;est toi qui acceptes.
        </p>
        {premierTrajet && (
          <p className="max-w-sm text-base font-medium text-emeraude-texte dark:text-emerald-300">
            Ton premier trajet : merci de rendre l&apos;église plus proche pour tous.
          </p>
        )}
        <div className="mt-2 flex w-full max-w-xs flex-col gap-2">
          <Link href="/dashboard" className={buttonVariants({ variant: "primaire", fullWidth: true })}>
            Voir mes trajets
          </Link>
          <Button variant="secondaire" fullWidth onClick={onAutreTrajet}>
            Proposer un autre trajet
          </Button>
        </div>
      </Card>
      {trajetId && <DemandesEnAttente trajetId={trajetId} />}
    </div>
  );
}
