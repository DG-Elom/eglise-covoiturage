import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { DemandesProchesSection, type DemandeProcheRow } from "../demandes-proches-section";

const demande: DemandeProcheRow = {
  id: "d1",
  date: "2026-12-13",
  sens: "aller",
  pickup_adresse: "12 rue des Lilas, Metz",
  notes: "Je suis avec un enfant",
  created_at: "2026-12-08T09:00:00Z",
  passager: { id: "u1", prenom: "Marie", nom: "D.", photo_url: null },
  culte: { id: "c1", libelle: "Culte du dimanche", heure: "10:00:00" },
  distance: { km: 2.4, compatible: true },
};

describe("DemandesProchesSection", () => {
  it("offre un bouton de 44 px au moins, nommé d'après la personne", () => {
    render(<DemandesProchesSection demandes={[demande]} />);
    const bouton = screen.getByRole("link", { name: "Proposer un trajet à Marie" });
    expect(bouton.className).toContain("min-h-11");
    expect(bouton.className).toContain("bg-emeraude-700");
    expect(bouton.getAttribute("href")).toBe("/trajets/nouveau?culte=c1&date=2026-12-13&sens=aller");
  });

  it("n'écrit aucune information en 12 px ni en gris sans variante sombre", () => {
    const { container } = render(<DemandesProchesSection demandes={[demande]} />);
    const carte = container.querySelector("li");
    // Le bloc d'informations, sans l'avatar (ses initiales ont leur propre taille).
    const infos = carte?.querySelector(".min-w-0");
    expect(infos?.innerHTML).not.toContain("text-xs");
    expect(infos?.innerHTML).not.toContain("text-slate-500");
    expect(carte?.className).toContain("bg-corail-50");
    expect(carte?.className).not.toContain("amber");
  });

  it("garde un libellé simple quand le prénom manque", () => {
    render(<DemandesProchesSection demandes={[{ ...demande, passager: null }]} />);
    expect(screen.getByRole("link", { name: "Proposer un trajet" })).toBeTruthy();
  });
});
