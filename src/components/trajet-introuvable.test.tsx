import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TrajetIntrouvable } from "./trajet-introuvable";

describe("TrajetIntrouvable (B23)", () => {
  it("explique clairement et propose de repartir", () => {
    render(<TrajetIntrouvable />);
    expect(screen.getByText("Ce trajet est introuvable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Chercher un trajet" })).toHaveAttribute(
      "href",
      "/trajets/recherche",
    );
  });
});
