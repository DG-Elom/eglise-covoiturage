import { describe, expect, it } from "vitest";
import {
  PAGE_COMPTE_EN_ATTENTE,
  compteEstValide,
  redirectionStatutCompte,
} from "./compte-statut";

describe("compteEstValide", () => {
  it("valide seulement le statut 'valide' ou un admin", () => {
    expect(compteEstValide("valide")).toBe(true);
    expect(compteEstValide("en_attente")).toBe(false);
    expect(compteEstValide(null)).toBe(false);
    expect(compteEstValide(undefined)).toBe(false);
    expect(compteEstValide("autre")).toBe(false);
    expect(compteEstValide("en_attente", true)).toBe(true);
  });
});

describe("redirectionStatutCompte", () => {
  it("compte en attente : renvoie vers l'écran d'attente depuis l'app", () => {
    for (const p of ["/dashboard", "/trajets/recherche", "/messages/abc", "/profil", "/admin"]) {
      expect(redirectionStatutCompte(p, "en_attente")).toBe(PAGE_COMPTE_EN_ATTENTE);
    }
  });

  it("compte en attente : laisse passer l'écran d'attente, l'onboarding, les mentions légales, l'API", () => {
    for (const p of [
      "/compte-en-attente",
      "/onboarding",
      "/onboarding/intro",
      "/legal/cgu",
      "/api/notify",
    ]) {
      expect(redirectionStatutCompte(p, "en_attente")).toBeNull();
    }
  });

  it("ne confond pas un préfixe voisin avec un chemin autorisé", () => {
    expect(redirectionStatutCompte("/onboarding-bis", "en_attente")).toBe(PAGE_COMPTE_EN_ATTENTE);
    expect(redirectionStatutCompte("/compte-en-attente-x", "en_attente")).toBe(
      PAGE_COMPTE_EN_ATTENTE,
    );
  });

  it("statut inconnu ou absent : traité comme en attente (fail-closed)", () => {
    expect(redirectionStatutCompte("/dashboard", null)).toBe(PAGE_COMPTE_EN_ATTENTE);
    expect(redirectionStatutCompte("/dashboard", "bizarre")).toBe(PAGE_COMPTE_EN_ATTENTE);
  });

  it("compte validé : passe partout, quitte l'écran d'attente", () => {
    expect(redirectionStatutCompte("/dashboard", "valide")).toBeNull();
    expect(redirectionStatutCompte("/compte-en-attente", "valide")).toBe("/dashboard");
  });

  it("admin : jamais bloqué", () => {
    expect(redirectionStatutCompte("/admin", "en_attente", true)).toBeNull();
  });
});
