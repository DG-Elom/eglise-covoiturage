import { describe, it, expect } from "vitest";
import {
  parseMotif,
  libelleMotif,
  resumeMotif,
  parseHeure,
  aujourdhuiParis,
  isUuid,
  parseInstanceIds,
  statutHttpErreurRpc,
  MOTIFS_CONDUCTEUR,
  MOTIFS_PASSAGER,
  LIBELLES_MOTIF,
} from "./annulation";

describe("parseMotif", () => {
  it("conducteur : motif obligatoire", () => {
    expect(parseMotif("conducteur", {})).toEqual({ ok: false, error: "motif_requis" });
    expect(parseMotif("conducteur", { motif: "  " })).toEqual({ ok: false, error: "motif_requis" });
  });

  it("conducteur : motif connu accepté, détail nettoyé", () => {
    expect(parseMotif("conducteur", { motif: "malade", detail: "  fièvre  " })).toEqual({
      ok: true,
      value: { motif: "malade", detail: "fièvre" },
    });
  });

  it("conducteur : motif réservé au passager refusé", () => {
    expect(parseMotif("conducteur", { motif: "autre_solution" })).toEqual({
      ok: false,
      error: "motif_invalide",
    });
  });

  it("passager : motif facultatif", () => {
    expect(parseMotif("passager", {})).toEqual({ ok: true, value: { motif: null, detail: null } });
    expect(parseMotif("passager", { motif: null, detail: "" })).toEqual({
      ok: true,
      value: { motif: null, detail: null },
    });
  });

  it("passager : motif réservé au conducteur refusé", () => {
    expect(parseMotif("passager", { motif: "vehicule_indisponible" })).toEqual({
      ok: false,
      error: "motif_invalide",
    });
  });

  it("motif non textuel refusé", () => {
    expect(parseMotif("passager", { motif: 42 })).toEqual({ ok: false, error: "motif_invalide" });
  });

  it("détail limité à 500 caractères", () => {
    expect(parseMotif("passager", { detail: "a".repeat(500) }).ok).toBe(true);
    expect(parseMotif("passager", { detail: "a".repeat(501) })).toEqual({
      ok: false,
      error: "detail_trop_long",
    });
  });
});

describe("libellés", () => {
  it("chaque motif proposé a un libellé", () => {
    for (const m of [...MOTIFS_CONDUCTEUR, ...MOTIFS_PASSAGER]) {
      expect(LIBELLES_MOTIF[m]).toBeTruthy();
    }
  });

  it("libelleMotif inconnu → null", () => {
    expect(libelleMotif("xxx")).toBeNull();
    expect(libelleMotif(null)).toBeNull();
    expect(libelleMotif("malade")).toBe("Malade");
  });

  it("resumeMotif combine libellé et détail", () => {
    expect(resumeMotif("autre", "panne")).toBe("Autre — panne");
    expect(resumeMotif("malade", null)).toBe("Malade");
    expect(resumeMotif(null, "texte")).toBe("texte");
    expect(resumeMotif(null, "  ")).toBeNull();
  });
});

describe("aujourdhuiParis", () => {
  it("passe au jour suivant à minuit heure de Paris, pas UTC", () => {
    // 23:30 UTC le 6 décembre = 00:30 le 7 à Paris (UTC+1 en hiver).
    expect(aujourdhuiParis(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
    expect(aujourdhuiParis(new Date("2026-12-06T12:00:00Z"))).toBe("2026-12-06");
  });
});

describe("parseHeure", () => {
  it("accepte HH:MM et HH:MM:SS", () => {
    expect(parseHeure("08:30")).toBe("08:30");
    expect(parseHeure("23:59:00")).toBe("23:59");
  });
  it("refuse le reste", () => {
    expect(parseHeure("24:00")).toBeNull();
    expect(parseHeure("8h30")).toBeNull();
    expect(parseHeure(830)).toBeNull();
  });
});

describe("isUuid", () => {
  it("reconnaît un uuid", () => {
    expect(isUuid("6f1c2c1e-8b1a-4c3e-9a8b-0d2e3f4a5b6c")).toBe(true);
    expect(isUuid("pas-un-uuid")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe("parseInstanceIds", () => {
  const a = "6f1c2c1e-8b1a-4c3e-9a8b-0d2e3f4a5b6c";
  const b = "7f1c2c1e-8b1a-4c3e-9a8b-0d2e3f4a5b6c";
  it("absent → tout le trajet", () => {
    expect(parseInstanceIds(undefined)).toEqual({ ok: true, value: null });
  });
  it("dédoublonne", () => {
    expect(parseInstanceIds([a, b, a])).toEqual({ ok: true, value: [a, b] });
  });
  it("refuse vide, non-uuid, non-tableau", () => {
    expect(parseInstanceIds([])).toEqual({ ok: false });
    expect(parseInstanceIds(["x"])).toEqual({ ok: false });
    expect(parseInstanceIds(a)).toEqual({ ok: false });
  });
});

describe("statutHttpErreurRpc", () => {
  it("traduit les erreurs des RPC", () => {
    expect(statutHttpErreurRpc("forbidden")).toEqual({ code: "forbidden", status: 403 });
    expect(statutHttpErreurRpc("not_found")).toEqual({ code: "not_found", status: 404 });
    expect(statutHttpErreurRpc("invalid_statut")).toEqual({ code: "invalid_statut", status: 409 });
    expect(statutHttpErreurRpc("motif_invalide")).toEqual({ code: "motif_invalide", status: 400 });
    expect(statutHttpErreurRpc("boom")).toEqual({ code: "server_error", status: 500 });
    expect(statutHttpErreurRpc(undefined)).toEqual({ code: "server_error", status: 500 });
  });
});
