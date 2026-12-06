import { describe, expect, it } from "vitest";
import {
  compterPersonnesAmenees,
  libelleJour,
  libelleOffre,
  phrasePersonnesAmenees,
  prochaineDate,
  prochainsCultes,
  type CulteAccueil,
} from "./accueil";

// Mercredi 9 décembre 2026, en heure locale.
const MERCREDI = new Date(2026, 11, 9, 15, 0);

function culte(partiel: Partial<CulteAccueil> & { id: string }): CulteAccueil {
  return {
    libelle: partiel.id,
    heure: "10:00:00",
    jour_semaine: null,
    jours_semaine: [],
    date_debut: null,
    date_fin: null,
    ...partiel,
  };
}

describe("prochaineDate", () => {
  it("donne le prochain dimanche pour un culte récurrent", () => {
    expect(prochaineDate(culte({ id: "dim", jours_semaine: [0] }), MERCREDI)).toBe("2026-12-13");
  });

  it("compte aujourd'hui quand le jour tombe aujourd'hui", () => {
    expect(prochaineDate(culte({ id: "mer", jours_semaine: [3] }), MERCREDI)).toBe("2026-12-09");
  });

  it("retombe sur jour_semaine quand jours_semaine est vide (legacy)", () => {
    expect(prochaineDate(culte({ id: "ven", jour_semaine: 5 }), MERCREDI)).toBe("2026-12-11");
  });

  it("donne le début d'un événement à venir, aujourd'hui s'il est en cours, null s'il est fini", () => {
    expect(
      prochaineDate(culte({ id: "conf", date_debut: "2026-12-20", date_fin: "2026-12-22" }), MERCREDI),
    ).toBe("2026-12-20");
    expect(
      prochaineDate(culte({ id: "conf", date_debut: "2026-12-07", date_fin: "2026-12-12" }), MERCREDI),
    ).toBe("2026-12-09");
    expect(
      prochaineDate(culte({ id: "conf", date_debut: "2026-12-01", date_fin: "2026-12-08" }), MERCREDI),
    ).toBeNull();
  });

  it("renvoie null sans jour ni date", () => {
    expect(prochaineDate(culte({ id: "vide" }), MERCREDI)).toBeNull();
  });
});

describe("prochainsCultes", () => {
  const cultes = [
    culte({ id: "dim", jours_semaine: [0], heure: "10:00:00" }),
    culte({ id: "priere", jours_semaine: [3], heure: "19:00:00" }),
    culte({ id: "jeunes", jours_semaine: [6], heure: "16:00:00" }),
    culte({ id: "lointain", date_debut: "2027-06-01", date_fin: "2027-06-03" }),
    culte({ id: "fini", date_debut: "2026-11-01", date_fin: "2026-11-02" }),
  ];

  it("trie par date, écarte les événements finis ou trop lointains", () => {
    const r = prochainsCultes(cultes, MERCREDI);
    expect(r.map((p) => p.culte.id)).toEqual(["priere", "jeunes", "dim"]);
    expect(r[0].date).toBe("2026-12-09");
  });

  it("départage par l'heure le même jour et respecte la limite", () => {
    const memeJour = [
      culte({ id: "soir", jours_semaine: [0], heure: "18:00:00" }),
      culte({ id: "matin", jours_semaine: [0], heure: "09:00:00" }),
    ];
    expect(prochainsCultes(memeJour, MERCREDI).map((p) => p.culte.id)).toEqual(["matin", "soir"]);
    expect(prochainsCultes(cultes, MERCREDI, { limit: 1 })).toHaveLength(1);
  });

  it("marque les événements datés", () => {
    const r = prochainsCultes(
      [culte({ id: "conf", date_debut: "2026-12-20", date_fin: "2026-12-22" })],
      MERCREDI,
    );
    expect(r[0].estEvenement).toBe(true);
  });
});

describe("libelleJour", () => {
  it("dit aujourd'hui, demain, puis la date en toutes lettres", () => {
    expect(libelleJour("2026-12-09", MERCREDI)).toBe("Aujourd'hui");
    expect(libelleJour("2026-12-10", MERCREDI)).toBe("Demain");
    expect(libelleJour("2026-12-13", MERCREDI)).toBe("dimanche 13 décembre");
  });
});

describe("libelleOffre", () => {
  it("accorde au singulier et au pluriel", () => {
    expect(libelleOffre({ places: 1, trajets: 1 })).toBe("1 place libre · 1 trajet proposé");
    expect(libelleOffre({ places: 5, trajets: 2 })).toBe("5 places libres · 2 trajets proposés");
  });

  it("reste doux quand il n'y a rien ou que tout est pris", () => {
    expect(libelleOffre({ places: 0, trajets: 0 })).toBe("Pas encore de trajet proposé");
    expect(libelleOffre({ places: 0, trajets: 3 })).toBe("3 trajets proposés, complet pour l'instant");
  });
});

describe("compterPersonnesAmenees", () => {
  it("compte une personne une fois par jour, aller et retour compris", () => {
    expect(
      compterPersonnesAmenees([
        { passager_id: "a", date: "2026-11-29" },
        { passager_id: "a", date: "2026-11-29" },
        { passager_id: "a", date: "2026-12-06" },
        { passager_id: "b", date: "2026-12-06" },
      ]),
    ).toBe(3);
    expect(compterPersonnesAmenees([])).toBe(0);
  });

  it("accorde la phrase", () => {
    expect(phrasePersonnesAmenees(1)).toBe("Tu as amené 1 personne au culte");
    expect(phrasePersonnesAmenees(12)).toBe("Tu as amené 12 personnes au culte");
  });
});
