import { forwardRef, type InputHTMLAttributes, type LabelHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const champ =
  "w-full rounded-bouton border border-creme-300 bg-white px-3 py-2.5 text-base text-ardoise placeholder:text-ardoise-pale/70 focus:border-emeraude-700 focus:outline-none focus:ring-2 focus:ring-emeraude-700/30 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emeraude-400";

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-1.5 block text-base font-medium text-ardoise-doux dark:text-slate-300", className)}
      {...props}
    />
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(champ, "min-h-11", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(champ, "resize-none", className)} {...props} />;
  },
);

/** Libellé + champ + aide/erreur, reliés par `id`. */
export function Field({
  id,
  label,
  optional = false,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-ardoise-pale dark:text-slate-400"> (facultatif)</span>}
      </Label>
      {children}
      {hint && !error && <p className="mt-1 text-sm text-ardoise-pale dark:text-slate-400">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-sm text-erreur-texte dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
