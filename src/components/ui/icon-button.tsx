import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  /** Obligatoire : seul nom accessible du bouton. */
  "aria-label": string;
  icon: ReactNode;
  variant?: "fantome" | "contour";
};

/** Bouton icône seul, cible tactile 44 px, nom accessible obligatoire. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, variant = "fantome", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ardoise-pale transition disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400",
        variant === "fantome" && "hover:bg-creme-200 dark:hover:bg-slate-800",
        variant === "contour" &&
          "border border-creme-300 bg-white hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="inline-flex">
        {icon}
      </span>
    </button>
  );
});
