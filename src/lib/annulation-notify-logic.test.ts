import { describe, it, expect } from "vitest";
import {
  regrouperParDestinataire,
  listeDates,
  textePush,
  type ResaANotifier,
} from "./annulation-notify-logic";

const base: Omit<ResaANotifier, "id" | "date" | "passager_id"> = {
  sens: "aller",
  motif_annulation: "malade",
  motif_annulation_detail: null,
  conducteur_id: "cond",
};

describe("regrouperParDestinataire", () => {
  const resas: ResaANotifier[] = [
    { ...base, id: "r2", date: "2026-12-14", passager_id: "p1" },
    { ...base, id: "r1", date: "2026-12-07", passager_id: "p1" },
    { ...base, id: "r3", date: "2026-12-07", passager_id: "p2" },
  ];

  it("conducteur annule : un envoi par passager, dates triées", () => {
    const g = regrouperParDestinataire("annule_par_conducteur", resas);
    expect(g).toHaveLength(2);
    const p1 = g.find((x) => x.destinataireId === "p1");
    expect(p1?.auteurId).toBe("cond");
    expect(p1?.resas.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(p1?.motif).toBe("Malade");
  });

  it("aller et retour du même passager : deux envois distincts", () => {
    const g = regrouperParDestinataire("annule_par_conducteur", [
      { ...base, id: "a", date: "2026-12-07", passager_id: "p1", sens: "aller" },
      { ...base, id: "b", date: "2026-12-07", passager_id: "p1", sens: "retour" },
    ]);
    expect(g.map((x) => x.resas[0].sens).sort()).toEqual(["aller", "retour"]);
  });

  it("passager annule : le destinataire est le conducteur", () => {
    const g = regrouperParDestinataire("annule_par_passager", [resas[2]]);
    expect(g).toEqual([
      expect.objectContaining({ destinataireId: "cond", auteurId: "p2", motif: "Malade" }),
    ]);
  });

  it("passager sans motif : motif null", () => {
    const g = regrouperParDestinataire("annule_par_passager", [
      { ...resas[2], motif_annulation: null },
    ]);
    expect(g[0].motif).toBeNull();
  });

  it("changement d'horaire : pas de motif", () => {
    const g = regrouperParDestinataire("horaire_modifie", resas);
    expect(g.every((x) => x.motif === null)).toBe(true);
  });

  it("aucune réservation : aucun envoi", () => {
    expect(regrouperParDestinataire("annule_par_conducteur", [])).toEqual([]);
  });
});

describe("listeDates", () => {
  it("dédoublonne et formate en français", () => {
    const s = listeDates([{ date: "2026-12-06" }, { date: "2026-12-06" }]);
    expect(s).toMatch(/dimanche 6 décembre/);
    expect(s).not.toMatch(/,/);
  });
});

describe("textePush", () => {
  it("annulation conducteur avec motif", () => {
    const p = textePush("annule_par_conducteur", {
      auteurPrenom: "Paul",
      dates: "dimanche 7 décembre",
      motif: "Malade",
    });
    expect(p.title).toBe("Trajet annulé");
    expect(p.body).toContain("Paul a annulé le trajet du dimanche 7 décembre");
    expect(p.body).toContain("Motif : Malade");
  });

  it("annulation passager : place libre", () => {
    const p = textePush("annule_par_passager", { auteurPrenom: "Léa", dates: "x", motif: null });
    expect(p.title).toBe("Réservation annulée");
    expect(p.body).toContain("La place est libre");
    expect(p.body).not.toContain("Motif");
  });

  it("horaire modifié", () => {
    const p = textePush("horaire_modifie", {
      auteurPrenom: "Paul",
      dates: "x",
      motif: null,
      ancienneHeure: "08:30",
      nouvelleHeure: "09:00",
    });
    expect(p.title).toBe("Horaire modifié");
    expect(p.body).toContain("09:00");
    expect(p.body).toContain("08:30");
  });
});
