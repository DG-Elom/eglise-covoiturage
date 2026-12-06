import { cn } from "@/lib/utils";

export type SeatCounts = { prises: number; enAttente: number; libres: number; total: number };

/** Normalise les compteurs : jamais négatifs, jamais plus que le total. */
export function computeSeats(total: number, prises: number, enAttente = 0): SeatCounts {
  const t = Math.max(0, Math.floor(total));
  const p = Math.min(t, Math.max(0, Math.floor(prises)));
  const a = Math.min(t - p, Math.max(0, Math.floor(enAttente)));
  return { prises: p, enAttente: a, libres: t - p - a, total: t };
}

/** Texte accessible : « 1 place libre sur 3 », « Aucune place libre sur 4 ». */
export function seatsLabel({ libres, total, enAttente }: SeatCounts): string {
  const base =
    libres === 0
      ? `Aucune place libre sur ${total}`
      : `${libres} place${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""} sur ${total}`;
  return enAttente > 0 ? `${base}, ${enAttente} en attente` : base;
}

/**
 * Pastilles de sièges : pleines (prises), corail (en attente), vides (libres).
 * Un seul nom accessible pour l'ensemble ; les pastilles sont décoratives.
 */
export function SeatDots({
  total,
  prises,
  enAttente = 0,
  size = "md",
  className,
}: {
  total: number;
  prises: number;
  enAttente?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const seats = computeSeats(total, prises, enAttente);
  const dot = size === "sm" ? "size-2" : "size-3";
  const etats = [
    ...Array<"prise">(seats.prises).fill("prise"),
    ...Array<"attente">(seats.enAttente).fill("attente"),
    ...Array<"libre">(seats.libres).fill("libre"),
  ];
  return (
    <span role="img" aria-label={seatsLabel(seats)} className={cn("inline-flex items-center gap-1", className)}>
      {etats.map((etat, i) => (
        <span
          key={i}
          data-seat={etat}
          className={cn(
            dot,
            "rounded-full border-2 motion-safe:transition-colors motion-safe:duration-300",
            etat === "prise" && "border-emeraude-700 bg-emeraude-700 dark:border-emeraude-400 dark:bg-emeraude-400",
            etat === "attente" && "border-corail bg-corail",
            etat === "libre" && "border-emeraude-700 bg-transparent dark:border-emeraude-400",
          )}
        />
      ))}
    </span>
  );
}
