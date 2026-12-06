import Link from "next/link";
import { Phone } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { displayName } from "@/lib/display-name";
import { SendSmsButton } from "./send-sms-button";

export type InactiveConducteur = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  photo_url: string | null;
  days: number;
};

export function formatDays(d: number): string {
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "depuis hier";
  if (d < 30) return `depuis ${d} j`;
  const months = Math.floor(d / 30);
  if (months < 12) return `depuis ${months} mois`;
  const years = Math.floor(months / 12);
  return `depuis ${years} an${years > 1 ? "s" : ""}`;
}

export function InactiveConducteursList({
  inactifs,
}: {
  inactifs: InactiveConducteur[];
}) {
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
      {inactifs.map((p) => {
        const nomAffiche = displayName(p.prenom, p.nom);
        return (
          <li
            key={p.id}
            className="flex flex-col gap-3 p-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4 dark:hover:bg-slate-800/50"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar
                userId={p.id}
                photoUrl={p.photo_url}
                prenom={p.prenom}
                nom={p.nom}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {nomAffiche}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Inscrit {formatDays(p.days)} · aucun trajet actif
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              {p.telephone && (
                <a
                  href={`tel:${p.telephone}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Phone className="size-3.5" />
                  Appeler
                </a>
              )}
              {p.telephone && (
                <SendSmsButton userId={p.id} userName={nomAffiche} />
              )}
              <Link
                href={`/admin/profiles?q=${encodeURIComponent(nomAffiche)}`}
                className="inline-flex items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Voir profil
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
