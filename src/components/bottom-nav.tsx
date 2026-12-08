"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, PlusCircle, Search, User } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: typeof Home };

/** Entrées de la navigation basse selon le rôle (Proposer réservé aux conducteurs). */
export function itemsNavBasse({
  peutConduire,
  peutVoyager,
}: {
  peutConduire: boolean;
  peutVoyager: boolean;
}): Item[] {
  return [
    { href: "/dashboard", label: "Accueil", icon: Home },
    ...(peutVoyager ? [{ href: "/trajets/recherche", label: "Trouver", icon: Search }] : []),
    ...(peutConduire ? [{ href: "/trajets/nouveau", label: "Proposer", icon: PlusCircle }] : []),
    { href: "/profil", label: "Profil", icon: User },
  ];
}

/**
 * Navigation basse, mobile seulement (masquée à partir de `sm`). Un espaceur
 * réserve sa hauteur en bas de page pour ne jamais recouvrir le contenu.
 */
export function BottomNav({
  peutConduire,
  peutVoyager,
}: {
  peutConduire: boolean;
  peutVoyager: boolean;
}) {
  const pathname = usePathname();
  const items = itemsNavBasse({ peutConduire, peutVoyager });
  return (
    <>
      <div aria-hidden="true" className="h-[calc(4.5rem+env(safe-area-inset-bottom))] sm:hidden" />
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-creme-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <ul className="mx-auto flex max-w-md items-stretch justify-around">
          {items.map(({ href, label, icon: Icon }) => {
            const actif = pathname === href;
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={actif ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm focus-visible:-outline-offset-2",
                    actif
                      ? "font-bold text-emeraude-700 dark:text-emeraude-400"
                      : "font-medium text-ardoise-pale hover:text-ardoise dark:text-slate-400 dark:hover:text-slate-100",
                  )}
                >
                  <Icon className="size-6" strokeWidth={actif ? 2.5 : 2} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
