import { describe, expect, it } from "vitest";
import {
  ROLE_OPTIONS,
  TELEPHONE_FR_PATTERN,
  erreurVoiture,
  erreursIdentite,
  profilAInserer,
  profilAVoiture,
  raisonBlocageFinal,
  telephoneValide,
  voitureAEnregistrer,
} from "./onboarding";

describe("onboarding", () => {
  it("propose exactement les trois rôles de la base", () => {
    expect(ROLE_OPTIONS.map((o) => o.value)).toEqual(["passager", "conducteur", "les_deux"]);
  });

  it("valide les numéros français à 10 chiffres", () => {
    expect(telephoneValide("06 12 34 56 78")).toBe(true);
    expect(telephoneValide("0612345678")).toBe(true);
    expect(telephoneValide("+33 6 12 34 56 78")).toBe(true);
    expect(telephoneValide("12345")).toBe(false);
  });

  it("accepte les séparateurs courants et refuse les numéros mal formés", () => {
    for (const ok of [
      "+33612345678",
      "+336 12 34 56 78",
      "0033 6 12 34 56 78",
      "06.12.34.56.78",
      "06-12-34-56-78",
      " 06 12 34 56 78 ",
    ]) {
      expect(telephoneValide(ok), ok).toBe(true);
    }
    for (const ko of ["0012345678", "061234567", "06123456789", "+44 7911 123456", "06 12 34 56 7a", "+33 06 12 34 56 78"]) {
      expect(telephoneValide(ko), ko).toBe(false);
    }
  });

  it("partage la même règle avec l'attribut HTML pattern (drapeau v)", () => {
    const html = new RegExp(`^(?:${TELEPHONE_FR_PATTERN})$`, "v");
    expect(html.test("+33 6 12 34 56 78")).toBe(true);
    expect(html.test("06-12-34-56-78")).toBe(true);
    expect(html.test("12345")).toBe(false);
  });

  it("nomme chaque champ manquant ou invalide de l'écran « Qui es-tu ? »", () => {
    expect(erreursIdentite({ prenom: "", nom: " ", telephone: "" })).toEqual({
      prenom: "Indique ton prénom.",
      nom: "Indique ton nom.",
      telephone: "Indique ton numéro de téléphone.",
    });
    expect(erreursIdentite({ prenom: "Marie", nom: "Kouassi", telephone: "123" }).telephone).toMatch(
      /06 12 34 56 78/,
    );
    expect(erreursIdentite({ prenom: "Marie", nom: "Kouassi", telephone: "0612345678" })).toEqual({});
  });

  it("explique toujours pourquoi on ne peut pas terminer", () => {
    expect(raisonBlocageFinal(null, false)).toMatch(/Choisis.*charte/);
    expect(raisonBlocageFinal(null, true)).toBe("Choisis comment tu viens au culte.");
    expect(raisonBlocageFinal("passager", false)).toMatch(/charte/);
    expect(raisonBlocageFinal("les_deux", true)).toBeNull();
  });

  it("n'insère jamais de voiture à l'inscription", () => {
    const ligne = profilAInserer(
      "u1",
      { prenom: " Marie ", nom: "Kouassi ", telephone: " 0612345678" },
      "conducteur",
      "https://photo",
      new Date("2026-12-06T10:00:00Z"),
    );
    expect(ligne).toEqual({
      id: "u1",
      prenom: "Marie",
      nom: "Kouassi",
      telephone: "0612345678",
      role: "conducteur",
      photo_url: "https://photo",
      charte_acceptee_at: "2026-12-06T10:00:00.000Z",
    });
    expect(Object.keys(ligne).some((k) => k.startsWith("voiture_"))).toBe(false);
  });

  it("demande la voiture tant que le modèle est vide", () => {
    expect(profilAVoiture({ voiture_modele: null })).toBe(false);
    expect(profilAVoiture({ voiture_modele: "  " })).toBe(false);
    expect(profilAVoiture({ voiture_modele: "Clio" })).toBe(true);
    expect(erreurVoiture({ modele: "", couleur: "Bleue", plaque: "" })).toMatch(/modèle/);
    expect(voitureAEnregistrer({ modele: " Clio ", couleur: "", plaque: "aa-123-bb" })).toEqual({
      voiture_modele: "Clio",
      voiture_couleur: null,
      voiture_plaque: "AA-123-BB",
    });
  });
});
