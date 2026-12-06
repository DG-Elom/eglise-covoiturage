import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Bouton commun. Fond primaire en émeraude-700 (blanc dessus ≥ 4.5:1, WCAG AA ;
 * l'émeraude-600 de la planche ne donne que ~3.8:1 avec du texte blanc).
 * Hauteur minimale 44 px pour toutes les tailles tactiles.
 */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-bouton font-semibold transition motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primaire:
          "bg-emeraude-700 text-white shadow-douce hover:bg-emeraude-800 dark:bg-emeraude-600 dark:hover:bg-emeraude-700",
        secondaire:
          "border border-creme-300 bg-white text-ardoise hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800",
        fantome:
          "text-ardoise-doux hover:bg-creme-200 dark:text-slate-300 dark:hover:bg-slate-800",
        danger:
          "bg-erreur-texte text-white hover:bg-red-800 dark:bg-red-700 dark:hover:bg-red-600",
        complet:
          "bg-complet-fond text-complet-texte dark:bg-slate-800 dark:text-slate-300",
      },
      size: {
        sm: "min-h-11 px-3 text-sm",
        md: "min-h-11 px-4 text-base",
        lg: "min-h-12 px-6 text-base",
      },
      // Pleine largeur : le bouton doit pouvoir rétrécir à côté d'un voisin
      // (ex. Retour + Terminer), sinon 100 % + voisin déborde en mobile.
      fullWidth: { true: "w-full", false: "shrink-0" },
    },
    defaultVariants: { variant: "primaire", size: "md", fullWidth: false },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Affiche un indicateur de chargement et désactive le bouton. Le libellé reste celui fourni. */
    loading?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, fullWidth, loading = false, disabled, type = "button", children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      {...props}
    >
      {loading && <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});
