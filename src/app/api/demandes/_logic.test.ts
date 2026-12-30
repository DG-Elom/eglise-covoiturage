import { describe, expect, it } from "vitest";
import { parseDemande } from "./_logic";

const corps = {
  culte_id: "d0000000-0000-0000-0000-000000000004",
  date: "2027-01-03",
  sens: "aller",
  pickup_adresse: " 12 rue des Lilas ",
  pickup_lat: 49.11,
  pickup_lng: 6.17,
};
const auj = "2026-12-27";

describe("parseDemande", () => {
  it("accepte une demande complète et nettoie les textes", () => {
    const res = parseDemande({ ...corps, notes: "  " }, auj);
    expect(res).toEqual({
      ok: true,
      value: { ...corps, pickup_adresse: "12 rue des Lilas", notes: null },
    });
  });

  it("accepte aujourd'hui, refuse hier", () => {
    expect(parseDemande({ ...corps, date: auj }, auj).ok).toBe(true);
    expect(parseDemande({ ...corps, date: "2026-12-26" }, auj)).toEqual({ ok: false, error: "date_passee" });
  });

  it("refuse un corps invalide", () => {
    for (const patch of [
      { culte_id: "x" },
      { date: "demain" },
      { date: "2027-13-40" },
      { sens: "aller_retour" },
      { pickup_adresse: "   " },
      { pickup_lat: "49" },
      { pickup_lat: Number.NaN },
      { pickup_lng: 200 },
      { notes: "a".repeat(501) },
    ]) {
      expect(parseDemande({ ...corps, ...patch }, auj)).toEqual({ ok: false, error: "invalid_body" });
    }
  });
});
