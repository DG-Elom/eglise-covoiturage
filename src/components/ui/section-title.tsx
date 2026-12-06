import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Titre de section commun, avec sous-titre et action à droite facultatifs. */
export function SectionTitle({
  children,
  subtitle,
  action,
  as: Tag = "h2",
  className,
}: {
  children: ReactNode;
  subtitle?: string;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3", className)}>
      <div>
        <Tag className="text-xl font-bold tracking-tight text-ardoise dark:text-slate-100">{children}</Tag>
        {subtitle && <p className="mt-0.5 text-base text-ardoise-pale dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
