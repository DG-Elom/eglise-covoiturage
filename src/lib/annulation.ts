/**
 * Motifs d'annulation (v51). Miroir des fonctions SQL
 * motif_annulation_valide / libelle_motif_annulation : toute modification
 * ici doit être reportée dans une nouvelle migration.
 */

export const MOTIFS_CONDUCTEUR = [
  "imprevu_personnel",
  "vehicule_indisponible",
  "malade",
  "changement_horaire",
  "autre",
] as const;

export const MOTIFS_PASSAGER = [
  "imprevu_personnel",
  "malade",
  "changement_programme",
  "autre_solution",
  "autre",
] as const;

export type MotifConducteur = (typeof MOTIFS_CONDUCTEUR)[number];
export type MotifPassager = (typeof MOTIFS_PASSAGER)[number];
export type MotifAnnulation = MotifConducteur | MotifPassager;
export type RoleAnnulation = "conducteur" | "passager";

export const LIBELLES_MOTIF: Record<MotifAnnulation, string> = {
  imprevu_personnel: "Imprévu personnel",
  vehicule_indisponible: "Véhicule indisponible",
  malade: "Malade",
  changement_horaire: "Changement d'horaire",
  changement_programme: "Changement de programme",
  autre_solution: "J'ai trouvé une autre solution",
  autre: "Autre",
};

export const DETAIL_MAX = 500;

export function motifsPour(role: RoleAnnulation): readonly MotifAnnulation[] {
  return role === "conducteur" ? MOTIFS_CONDUCTEUR : MOTIFS_PASSAGER;
}

export function libelleMotif(motif: string | null | undefined): string | null {
  if (!motif) return null;
  return (LIBELLES_MOTIF as Record<string, string>)[motif] ?? null;
}

export type MotifSaisi = { motif: MotifAnnulation | null; detail: string | null };

export type MotifErreur = "motif_requis" | "motif_invalide" | "detail_trop_long";

/**
 * Valide un motif reçu d'un client. Conducteur : motif obligatoire.
 * Passager : motif facultatif. Détail : trim, vide → null, ≤ 500 caractères.
 */
export function parseMotif(
  role: RoleAnnulation,
  input: { motif?: unknown; detail?: unknown },
): { ok: true; value: MotifSaisi } | { ok: false; error: MotifErreur } {
  const brut = typeof input.motif === "string" ? input.motif.trim() : "";
  let motif: MotifAnnulation | null = null;
  if (brut) {
    if (!(motifsPour(role) as readonly string[]).includes(brut)) {
      return { ok: false, error: "motif_invalide" };
    }
    motif = brut as MotifAnnulation;
  } else if (input.motif != null && typeof input.motif !== "string") {
    return { ok: false, error: "motif_invalide" };
  }
  if (role === "conducteur" && !motif) {
    return { ok: false, error: "motif_requis" };
  }

  const detailBrut = typeof input.detail === "string" ? input.detail.trim() : "";
  if (detailBrut.length > DETAIL_MAX) {
    return { ok: false, error: "detail_trop_long" };
  }
  return { ok: true, value: { motif, detail: detailBrut || null } };
}

/** Texte « Motif : X — détail » pour l'affichage (null si rien). */
export function resumeMotif(
  motif: string | null | undefined,
  detail: string | null | undefined,
): string | null {
  const libelle = libelleMotif(motif);
  const d = detail?.trim() || null;
  if (libelle && d) return `${libelle} — ${d}`;
  return libelle ?? d;
}

/**
 * Date du jour « YYYY-MM-DD » à Paris : même référence que les RPC v51
 * (date_passee), contrairement à toISOString() qui est en UTC.
 */
export function aujourdhuiParis(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Heure « HH:MM » (00:00–23:59) ou null. */
export function parseHeure(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(input.trim());
  return m ? `${m[1]}:${m[2]}` : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

/**
 * Liste d'instances à annuler : absente → null (= tout le trajet),
 * sinon tableau non vide d'uuid sans doublon (max 200).
 */
export function parseInstanceIds(
  input: unknown,
): { ok: true; value: string[] | null } | { ok: false } {
  if (input == null) return { ok: true, value: null };
  if (!Array.isArray(input) || input.length === 0 || input.length > 200) return { ok: false };
  if (!input.every(isUuid)) return { ok: false };
  return { ok: true, value: [...new Set(input as string[])] };
}

/** Codes d'erreur SQL des RPC v51 et v55 → statut HTTP. */
export function statutHttpErreurRpc(message: string | undefined): {
  code: string;
  status: number;
} {
  const m = message ?? "";
  const codes: Array<[string, number]> = [
    ["unauthorized", 401],
    ["forbidden", 403],
    ["not_found", 404],
    ["invalid_statut", 409],
    ["date_passee", 409],
    ["motif_invalide", 400],
    ["detail_trop_long", 400],
    ["heure_invalide", 400],
    ["demande_indisponible", 409],
    ["trajet_annule", 409],
    ["trajet_incompatible", 409],
    ["deja_place", 409],
    ["deja_propose", 409],
    ["instance_full", 409],
    ["own_trip", 409],
  ];
  for (const [code, status] of codes) {
    if (m.includes(code)) return { code, status };
  }
  return { code: "server_error", status: 500 };
}
