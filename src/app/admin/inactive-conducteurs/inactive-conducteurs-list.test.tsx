import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  formatDays,
  InactiveConducteursList,
} from "./inactive-conducteurs-list";

const FIXTURES = [
  {
    id: "c1",
    prenom: "Camille",
    nom: "Test",
    telephone: "+33600000001",
    photo_url: null,
    days: 210,
  },
  {
    id: "c2",
    prenom: "",
    nom: "  ",
    telephone: null,
    photo_url: null,
    days: 7,
  },
];

describe("formatDays", () => {
  it("formule les durées d'inscription", () => {
    expect(formatDays(0)).toBe("aujourd'hui");
    expect(formatDays(1)).toBe("depuis hier");
    expect(formatDays(12)).toBe("depuis 12 j");
    expect(formatDays(210)).toBe("depuis 7 mois");
    expect(formatDays(400)).toBe("depuis 1 an");
  });
});

describe("InactiveConducteursList", () => {
  it("affiche le nom et le sous-titre, avec repli si le nom est vide", () => {
    render(<InactiveConducteursList inactifs={FIXTURES} />);
    expect(screen.getByText("Camille Test")).toBeInTheDocument();
    expect(
      screen.getByText("Inscrit depuis 7 mois · aucun trajet actif"),
    ).toBeInTheDocument();
    expect(screen.getByText("Membre")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Appeler" })).toHaveAttribute(
      "href",
      "tel:+33600000001",
    );
    expect(screen.getAllByRole("link", { name: "Voir profil" })).toHaveLength(2);
  });

  it("empile identité et actions sur mobile, et les aligne en ligne dès sm", () => {
    const { container } = render(
      <InactiveConducteursList inactifs={FIXTURES} />,
    );
    const row = container.querySelector("li");
    expect(row?.className).toContain("flex-col");
    expect(row?.className).toContain("sm:flex-row");
    expect(row?.className).toContain("sm:items-center");
  });
});
