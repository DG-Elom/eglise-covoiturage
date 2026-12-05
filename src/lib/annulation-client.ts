import type { MotifAnnulation } from "@/lib/annulation";

type Choix = { motif: MotifAnnulation | null; detail: string | null };

export type ResultatAppel = { ok: true; count: number } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  unauthorized: "Ta session a expiré, reconnecte-toi.",
  forbidden: "Tu ne peux pas faire cette action sur ce trajet.",
  not_found: "Réservation introuvable.",
  invalid_statut: "Cette réservation ne peut plus être annulée.",
  date_passee: "Impossible d'annuler une date passée.",
  motif_requis: "Choisis un motif.",
  motif_invalide: "Motif invalide.",
  detail_trop_long: "La précision est trop longue (500 caractères max).",
  heure_invalide: "Heure invalide.",
  network_error: "Problème de connexion, réessaie.",
};

export function messageErreurAnnulation(code: string): string {
  return MESSAGES[code] ?? "Une erreur est survenue, réessaie.";
}

async function post(url: string, body: unknown, champ: string): Promise<ResultatAppel> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return { ok: false, error: typeof json.error === "string" ? json.error : "server_error" };
    }
    return { ok: true, count: typeof json[champ] === "number" ? (json[champ] as number) : 0 };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export function annulerReservation(reservationId: string, choix: Choix) {
  return post(`/api/reservations/${reservationId}/cancel`, choix, "annulees");
}

/** instanceIds absent → tout le trajet (dates futures + désactivation). */
export function annulerTrajet(trajetId: string, choix: Choix, instanceIds?: string[]) {
  return post(`/api/trajets/${trajetId}/cancel`, { ...choix, instanceIds }, "annulees");
}

export function modifierHoraire(trajetId: string, heure: string) {
  return post(`/api/trajets/${trajetId}/horaire`, { heure }, "prevenus");
}
