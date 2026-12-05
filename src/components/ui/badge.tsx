import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-pastille px-2.5 py-0.5 text-sm font-medium",
  {
    variants: {
      tone: {
        succes: "bg-succes-fond text-succes-texte dark:bg-emerald-950/40 dark:text-emerald-300",
        attente: "bg-attente-fond text-attente-texte dark:bg-orange-950/40 dark:text-orange-300",
        erreur: "bg-erreur-fond text-erreur-texte dark:bg-red-950/40 dark:text-red-300",
        complet: "bg-complet-fond text-complet-texte dark:bg-slate-800 dark:text-slate-300",
        or: "bg-or-50 text-or-texte dark:bg-yellow-950/40 dark:text-yellow-300",
        neutre: "bg-creme-200 text-ardoise-doux dark:bg-slate-800 dark:text-slate-300",
      },
    },
    defaultVariants: { tone: "neutre" },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({
  tone,
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/**
 * Statuts affichés : ceux des réservations (`pending`, `accepted`, `refused`,
 * `cancelled`), d'un compte (`en_attente`) et d'un trajet `complet`.
 */
export type Statut = "pending" | "accepted" | "refused" | "cancelled" | "en_attente" | "complet";

export const STATUTS: Record<Statut, { label: string; tone: BadgeTone }> = {
  pending: { label: "En attente", tone: "attente" },
  en_attente: { label: "En attente", tone: "attente" },
  accepted: { label: "Acceptée", tone: "succes" },
  refused: { label: "Refusée", tone: "erreur" },
  cancelled: { label: "Annulée", tone: "complet" },
  complet: { label: "Complet", tone: "complet" },
};

export function StatusBadge({
  statut,
  label,
  className,
}: {
  statut: Statut;
  /** Remplace le libellé par défaut (ex. « Acceptée » → « Accepté »). */
  label?: string;
  className?: string;
}) {
  const s = STATUTS[statut];
  return (
    <Badge tone={s.tone} data-statut={statut} className={className}>
      {label ?? s.label}
    </Badge>
  );
}
