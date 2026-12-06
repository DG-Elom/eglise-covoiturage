import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Button } from "./button";
import { IconButton } from "./icon-button";

describe("Button", () => {
  it("est de type button par défaut (ne soumet pas un formulaire)", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Retour</Button>
      </form>,
    );
    const btn = screen.getByRole("button", { name: "Retour" });
    expect(btn).toHaveAttribute("type", "button");
    fireEvent.click(btn);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("chargement : désactivé, aria-busy, libellé conservé", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Demander
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Demander" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("applique la variante et la hauteur tactile minimale", () => {
    render(<Button variant="danger">Confirmer</Button>);
    const btn = screen.getByRole("button", { name: "Confirmer" });
    expect(btn.className).toContain("min-h-11");
    expect(btn.className).toContain("bg-erreur-texte");
  });

  it("pleine largeur : peut rétrécir à côté d'un voisin (pas de débordement mobile)", () => {
    render(
      <>
        <Button fullWidth>Terminer mon inscription</Button>
        <Button>Retour</Button>
      </>,
    );
    const plein = screen.getByRole("button", { name: "Terminer mon inscription" });
    expect(plein.className).toContain("w-full");
    expect(plein.className).not.toContain("shrink-0");
    expect(screen.getByRole("button", { name: "Retour" }).className).toContain("shrink-0");
  });

  it("primaire par défaut", () => {
    render(<Button>Valider</Button>);
    expect(screen.getByRole("button", { name: "Valider" }).className).toContain("bg-emeraude-700");
  });
});

describe("IconButton", () => {
  it("porte le nom accessible fourni et une cible de 44 px", () => {
    render(<IconButton aria-label="Fermer" icon={<svg />} />);
    const btn = screen.getByRole("button", { name: "Fermer" });
    expect(btn.className).toContain("size-11");
  });
});
