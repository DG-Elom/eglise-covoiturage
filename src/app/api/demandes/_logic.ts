import { aujourdhuiParis, isUuid } from "@/lib/annulation";
import type { SensDemande } from "@/lib/placement";

export type NouvelleDemande = {
  culte_id: string;
  date: string;
  sens: SensDemande;
  pickup_adresse: string;
  pickup_lat: number;
  pickup_lng: number;
  notes: string | null;
};

const TEXTE_MAX = 500;

function dateValide(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime())
  );
}

/** Valide le corps de POST /api/demandes. */
export function parseDemande(
  corps: Record<string, unknown>,
  aujourdhui: string = aujourdhuiParis(),
): { ok: true; value: NouvelleDemande } | { ok: false; error: "invalid_body" | "date_passee" } {
  const { culte_id, date, sens, pickup_lat, pickup_lng } = corps;
  const adresse = typeof corps.pickup_adresse === "string" ? corps.pickup_adresse.trim() : "";
  const notes = typeof corps.notes === "string" ? corps.notes.trim() : "";
  if (
    !isUuid(culte_id) ||
    !dateValide(date) ||
    (sens !== "aller" && sens !== "retour") ||
    !adresse ||
    adresse.length > TEXTE_MAX ||
    notes.length > TEXTE_MAX ||
    typeof pickup_lat !== "number" ||
    typeof pickup_lng !== "number" ||
    !(Math.abs(pickup_lat) <= 90) ||
    !(Math.abs(pickup_lng) <= 180)
  ) {
    return { ok: false, error: "invalid_body" };
  }
  if (date < aujourdhui) return { ok: false, error: "date_passee" };
  return {
    ok: true,
    value: { culte_id, date, sens, pickup_adresse: adresse, pickup_lat, pickup_lng, notes: notes || null },
  };
}
