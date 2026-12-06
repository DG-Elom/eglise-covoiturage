import { describe, it, expect } from "vitest";
import {
  estChampDeSaisie,
  masquerBoutonBugSurPage,
  pageAvecNavBasse,
} from "./bug-report-visibility";

describe("pageAvecNavBasse", () => {
  it("reconnaît les pages où le bouton flottant chevaucherait la nav basse", () => {
    expect(pageAvecNavBasse("/dashboard")).toBe(true);
    expect(pageAvecNavBasse("/classement")).toBe(true);
    expect(pageAvecNavBasse("/calendrier")).toBe(true);
    expect(pageAvecNavBasse("/impact")).toBe(false);
    expect(pageAvecNavBasse(null)).toBe(false);
  });
});

describe("masquerBoutonBugSurPage", () => {
  it.each([
    "/login",
    "/onboarding",
    "/onboarding/intro",
    "/compte-en-attente",
    "/trajets/nouveau",
    "/trajets/recherche",
    "/trajets/abc-123/edit",
    "/messages/res-1",
    "/track/tok",
    "/profil",
  ])("masque sur %s", (p) => {
    expect(masquerBoutonBugSurPage(p)).toBe(true);
  });

  it.each(["/", "/dashboard", "/calendrier", "/impact", "/profilage", "/u/abc", null])(
    "affiche sur %s",
    (p) => {
      expect(masquerBoutonBugSurPage(p)).toBe(false);
    },
  );
});

describe("estChampDeSaisie", () => {
  it("reconnaît les champs qui ouvrent le clavier", () => {
    const text = document.createElement("input");
    const radio = document.createElement("input");
    radio.type = "radio";
    expect(estChampDeSaisie(text)).toBe(true);
    expect(estChampDeSaisie(document.createElement("textarea"))).toBe(true);
    expect(estChampDeSaisie(radio)).toBe(false);
    expect(estChampDeSaisie(document.createElement("button"))).toBe(false);
    expect(estChampDeSaisie(null)).toBe(false);
  });
});
