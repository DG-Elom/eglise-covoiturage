import { describe, it, expect } from "vitest";
import { merciCourt, ordreAlphabetique, phraseMerci } from "./classement";
import type { TopConducteur } from "@/app/api/top-conducteurs/route";

function makeConducteur(overrides: Partial<TopConducteur> = {}): TopConducteur {
  return {
    id: "user-1",
    prenom: "Jean",
    nom: "Dupont",
    photoUrl: null,
    passagersTransportes: 5,
    kmDetourConsenti: 10,
    trajetsProposes: 3,
    ...overrides,
  };
}

describe("phraseMerci", () => {
  it("remercie pour les personnes emmenées, accordé", () => {
    expect(phraseMerci(makeConducteur({ passagersTransportes: 1 }))).toBe(
      "Merci d'avoir emmené 1 personne ce mois-ci",
    );
    expect(phraseMerci(makeConducteur({ passagersTransportes: 4 }))).toBe(
      "Merci d'avoir emmené 4 personnes ce mois-ci",
    );
  });

  it("n'affiche jamais « 0 » : retombe sur les trajets proposés, puis sur un merci simple", () => {
    expect(phraseMerci(makeConducteur({ passagersTransportes: 0, trajetsProposes: 2 }))).toBe(
      "Merci d'avoir proposé 2 trajets",
    );
    const zero = phraseMerci(makeConducteur({ passagersTransportes: 0, trajetsProposes: 0 }));
    expect(zero).not.toMatch(/\b0\b/);
  });
});

describe("merciCourt", () => {
  it("résume en quelques mots, accordé", () => {
    expect(merciCourt(makeConducteur({ passagersTransportes: 1 }))).toBe("1 personne emmenée");
    expect(merciCourt(makeConducteur({ passagersTransportes: 3 }))).toBe("3 personnes emmenées");
    expect(merciCourt(makeConducteur({ passagersTransportes: 0, trajetsProposes: 1 }))).toBe(
      "1 trajet proposé",
    );
  });

  it("n'affiche jamais « 0 »", () => {
    expect(merciCourt(makeConducteur({ passagersTransportes: 0, trajetsProposes: 0 }))).toBe("Merci !");
  });
});

describe("ordreAlphabetique", () => {
  it("trie par prénom, sans tenir compte du score ni des accents ou majuscules", () => {
    const tries = ordreAlphabetique([
      makeConducteur({ id: "1", prenom: "Zoé" }),
      makeConducteur({ id: "2", prenom: "émile" }),
      makeConducteur({ id: "3", prenom: "Anne" }),
    ]);
    expect(tries.map((c) => c.prenom)).toEqual(["Anne", "émile", "Zoé"]);
  });

  it("ne modifie pas le tableau reçu", () => {
    const entree = [makeConducteur({ prenom: "B" }), makeConducteur({ prenom: "A" })];
    ordreAlphabetique(entree);
    expect(entree.map((c) => c.prenom)).toEqual(["B", "A"]);
  });
});
