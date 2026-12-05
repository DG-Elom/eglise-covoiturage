import { describe, expect, it } from "vitest";
import {
  apercuPrevenus,
  bornerPlaces,
  heureSuggeree,
  listePrenoms,
  placesMinimum,
  resumePlaces,
} from "./conducteur-ui";

describe("resumePlaces", () => {
  it("compte aussi les demandes en attente (B12)", () => {
    expect(resumePlaces(3, 1, 1)).toBe("1 acceptée · 1 en attente · 1 libre");
  });
  it("dit complet quand tout est pris ou demandé", () => {
    expect(resumePlaces(2, 1, 1)).toBe("1 acceptée · 1 en attente · complet");
    expect(resumePlaces(2, 2, 0)).toBe("2 acceptées · complet");
  });
  it("n'affiche que les places libres sans demande", () => {
    expect(resumePlaces(3, 0, 0)).toBe("3 libres");
  });
  it("ne dépasse jamais le total", () => {
    expect(resumePlaces(2, 1, 5)).toBe("1 acceptée · 1 en attente · complet");
  });
});

describe("listePrenoms / apercuPrevenus", () => {
  it("joint les prénoms à la française", () => {
    expect(listePrenoms(["Marie"])).toBe("Marie");
    expect(listePrenoms(["Marie", "Paul"])).toBe("Marie et Paul");
    expect(listePrenoms(["Marie", "Paul", "Awa"])).toBe("Marie, Paul et Awa");
  });
  it("nomme les passagers prévenus", () => {
    expect(apercuPrevenus(["Marie", "Paul"])).toBe(
      "Marie et Paul seront prévenus tout de suite, avec ton motif.",
    );
    expect(apercuPrevenus(["Marie"])).toBe("On prévient Marie tout de suite, avec ton motif.");
    expect(apercuPrevenus([null])).toBe(
      "On prévient 1 passager tout de suite, avec ton motif.",
    );
  });
  it("compte sans nommer un passager au prénom masqué", () => {
    expect(apercuPrevenus(["Marie", null])).toBe(
      "Marie et 1 autre passager seront prévenus tout de suite, avec ton motif.",
    );
  });
  it("dit honnêtement quand personne n'est inscrit", () => {
    expect(apercuPrevenus([])).toMatch(/Personne/);
  });
});

describe("placesMinimum (B9)", () => {
  const resas = [
    { trajet_instance_id: "a", statut: "accepted" },
    { trajet_instance_id: "a", statut: "accepted" },
    { trajet_instance_id: "a", statut: "pending" },
    { trajet_instance_id: "b", statut: "accepted" },
  ];
  it("prend le maximum d'acceptés sur une date conservée", () => {
    expect(placesMinimum(resas, ["a", "b"])).toBe(2);
  });
  it("ignore les dates retirées", () => {
    expect(placesMinimum(resas, ["b"])).toBe(1);
  });
  it("vaut au moins 1", () => {
    expect(placesMinimum([], [])).toBe(1);
  });
});

describe("bornerPlaces", () => {
  it("borne entre min et max", () => {
    expect(bornerPlaces(0)).toBe(1);
    expect(bornerPlaces(12)).toBe(8);
    expect(bornerPlaces(3, 4)).toBe(4);
    expect(bornerPlaces(Number.NaN)).toBe(1);
  });
});

describe("heureSuggeree", () => {
  it("retire la route et 15 min de marge, arrondi aux 5 min", () => {
    // 10:00 − 22 min − 15 min = 09:23 → 09:20
    expect(heureSuggeree("10:00:00", 22 * 60, "aller")).toBe("09:20");
  });
  it("compte 20 min de route sans itinéraire", () => {
    expect(heureSuggeree("10:00", null, "aller_retour")).toBe("09:25");
  });
  it("ne suggère rien pour un retour seul", () => {
    expect(heureSuggeree("10:00", 600, "retour")).toBeNull();
  });
});
