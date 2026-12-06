"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, HeartHandshake } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Card } from "@/components/ui";
import type {
  TopConducteur,
  TopConducteursResponse,
} from "@/app/api/top-conducteurs/route";
import { merciCourt } from "@/lib/classement";

function TopConducteursSkeleton() {
  return (
    <Card className="border-or-100 bg-or-50 dark:border-yellow-900/40 dark:bg-yellow-950/20" aria-busy="true">
      <div className="mb-3 h-5 w-48 rounded bg-or-100 motion-safe:animate-pulse dark:bg-slate-700" />
      <div className="flex gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <div className="size-10 rounded-full bg-or-100 motion-safe:animate-pulse dark:bg-slate-700" />
            <div className="h-3 w-16 rounded bg-or-100 motion-safe:animate-pulse dark:bg-slate-700" />
          </div>
        ))}
      </div>
    </Card>
  );
}

function ConducteurMerci({ conducteur }: { conducteur: TopConducteur }) {
  return (
    <li className="flex w-24 flex-col items-center gap-1.5 text-center">
      <Avatar
        userId={conducteur.id}
        photoUrl={conducteur.photoUrl}
        prenom={conducteur.prenom}
        nom={conducteur.nom}
        size="md"
        className="ring-2 ring-or dark:ring-yellow-700"
      />
      <p className="text-base font-semibold leading-tight text-ardoise dark:text-slate-100">
        {conducteur.prenom}
      </p>
      <p className="text-sm leading-tight text-ardoise-pale dark:text-slate-400">{merciCourt(conducteur)}</p>
    </li>
  );
}

/** Bloc « Merci » du tableau de bord : quelques conducteurs du mois, sans rang. */
export function TopConducteurs() {
  const [top, setTop] = useState<TopConducteur[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/top-conducteurs")
      .then((r) => r.json() as Promise<TopConducteursResponse>)
      .then((data) => {
        if (cancelled) return;
        setTop(data.top ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <TopConducteursSkeleton />;
  if (top.length === 0) return null;

  return (
    <Card className="border-or-100 bg-or-50 dark:border-yellow-900/40 dark:bg-yellow-950/20">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
          <HeartHandshake className="size-5 text-or-texte dark:text-yellow-300" aria-hidden="true" />
          Merci à eux ce mois-ci
        </h2>
        <Link
          href="/classement"
          className="inline-flex min-h-11 items-center gap-0.5 rounded-bouton px-2 text-sm font-semibold text-or-texte hover:underline dark:text-yellow-300"
        >
          Voir tous les mercis
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="flex flex-wrap gap-4">
        {top.map((conducteur) => (
          <ConducteurMerci key={conducteur.id} conducteur={conducteur} />
        ))}
      </ul>
    </Card>
  );
}
