import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Carte commune : fond blanc sur crème, coins arrondis, ombre douce. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-carte border border-creme-200 bg-white p-4 shadow-carte dark:border-slate-800 dark:bg-slate-900",
        className,
      )}
      {...props}
    />
  );
}
