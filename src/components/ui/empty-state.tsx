import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** État vide : icône douce, phrase chaleureuse, action facultative. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <div
        aria-hidden="true"
        className="flex size-16 items-center justify-center rounded-full bg-emeraude-50 text-emeraude-700 dark:bg-emerald-950/40 dark:text-emeraude-400"
      >
        {icon}
      </div>
      <p className="text-lg font-semibold text-ardoise dark:text-slate-100">{title}</p>
      {description && <p className="max-w-xs text-base text-ardoise-pale dark:text-slate-400">{description}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
