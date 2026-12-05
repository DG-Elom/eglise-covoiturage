import { describe, expect, it } from "vitest";
import {
  fusionnerProfil,
  idsUniques,
  indexerParId,
  type Coordonnees,
  type ProfilIdentite,
} from "./profils-publics";

const identite = (id: string, over: Partial<ProfilIdentite> = {}): ProfilIdentite => ({
  id,
  prenom: "Jean",
  nom: "D.",
  photo_url: "https://x/p.jpg",
  voiture_modele: "Clio",
  voiture_couleur: "Bleue",
  voiture_photo_url: null,
  ...over,
});

const coord = (id: string, over: Partial<Coordonnees> = {}): Coordonnees => ({
  id,
  prenom: "Jean",
  nom: "Dupont",
  photo_url: "https://x/p.jpg",
  telephone: "0600000000",
  ...over,
});

describe("idsUniques", () => {
  it("retire null, undefined, vides et doublons en gardant l'ordre", () => {
    expect(idsUniques(["a", null, "b", undefined, "", "a", "c", "b"])).toEqual(["a", "b", "c"]);
  });

  it("renvoie un tableau vide pour une entrée vide", () => {
    expect(idsUniques([])).toEqual([]);
  });
});

describe("indexerParId", () => {
  it("indexe par id et garde la première ligne en cas de doublon", () => {
    const map = indexerParId([
      { id: "a", v: 1 },
      { id: "b", v: 2 },
      { id: "a", v: 3 },
    ]);
    expect(map.size).toBe(2);
    expect(map.get("a")?.v).toBe(1);
  });

  it("accepte null", () => {
    expect(indexerParId(null).size).toBe(0);
  });
});

describe("fusionnerProfil", () => {
  it("sans lien : identité publique, initiale du nom, pas de téléphone", () => {
    const p = fusionnerProfil("a", new Map([["a", identite("a")]]));
    expect(p).toEqual({
      id: "a",
      prenom: "Jean",
      nom: "D.",
      photo_url: "https://x/p.jpg",
      voiture_modele: "Clio",
      voiture_couleur: "Bleue",
      voiture_photo_url: null,
      telephone: null,
    });
  });

  it("avec lien : nom complet et téléphone, voiture depuis la vue publique", () => {
    const p = fusionnerProfil(
      "a",
      new Map([["a", identite("a")]]),
      new Map([["a", coord("a")]]),
    );
    expect(p?.nom).toBe("Dupont");
    expect(p?.telephone).toBe("0600000000");
    expect(p?.voiture_modele).toBe("Clio");
  });

  it("coordonnées sans identité publique (ex. membre suspendu lié) : reste affichable", () => {
    const p = fusionnerProfil("a", new Map(), new Map([["a", coord("a")]]));
    expect(p?.prenom).toBe("Jean");
    expect(p?.telephone).toBe("0600000000");
    expect(p?.voiture_modele).toBeNull();
  });

  it("téléphone vide traité comme absent", () => {
    const p = fusionnerProfil(
      "a",
      new Map([["a", identite("a")]]),
      new Map([["a", coord("a", { telephone: "" })]]),
    );
    expect(p?.telephone).toBeNull();
  });

  it("ne mélange pas les ids : la coordonnée d'un autre membre n'est jamais utilisée", () => {
    const p = fusionnerProfil(
      "a",
      new Map([["a", identite("a")]]),
      new Map([["b", coord("b")]]),
    );
    expect(p?.telephone).toBeNull();
    expect(p?.nom).toBe("D.");
  });

  it("id inconnu ou absent : null", () => {
    expect(fusionnerProfil("z", new Map([["a", identite("a")]]))).toBeNull();
    expect(fusionnerProfil(null, new Map())).toBeNull();
    expect(fusionnerProfil(undefined, new Map())).toBeNull();
  });
});
