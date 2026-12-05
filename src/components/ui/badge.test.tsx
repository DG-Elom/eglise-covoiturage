import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "./badge";

describe("StatusBadge", () => {
  it.each([
    ["pending", "En attente", "attente"],
    ["en_attente", "En attente", "attente"],
    ["accepted", "Acceptée", "succes"],
    ["refused", "Refusée", "erreur"],
    ["cancelled", "Annulée", "complet"],
    ["complet", "Complet", "complet"],
  ] as const)("%s → « %s »", (statut, label, tone) => {
    render(<StatusBadge statut={statut} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveAttribute("data-statut", statut);
    expect(badge.className).toContain(`bg-${tone}`);
  });

  it("accepte un libellé personnalisé", () => {
    render(<StatusBadge statut="accepted" label="Accepté" />);
    expect(screen.getByText("Accepté")).toBeInTheDocument();
  });
});
