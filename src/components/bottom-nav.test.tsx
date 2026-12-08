import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));

import { BottomNav, itemsNavBasse } from "./bottom-nav";

describe("itemsNavBasse", () => {
  it("montre Trouver et Proposer selon le rôle", () => {
    const labels = (peutConduire: boolean, peutVoyager: boolean) =>
      itemsNavBasse({ peutConduire, peutVoyager }).map((i) => i.label);
    expect(labels(true, true)).toEqual(["Accueil", "Trouver", "Proposer", "Profil"]);
    expect(labels(false, true)).toEqual(["Accueil", "Trouver", "Profil"]);
    expect(labels(true, false)).toEqual(["Accueil", "Proposer", "Profil"]);
  });
});

describe("BottomNav", () => {
  it("marque la page courante et garde des cibles de 44 px au moins", () => {
    render(<BottomNav peutConduire peutVoyager />);
    const nav = screen.getByRole("navigation", { name: "Navigation principale" });
    expect(nav.className).toContain("sm:hidden");
    const accueil = screen.getByRole("link", { name: "Accueil" });
    expect(accueil.getAttribute("aria-current")).toBe("page");
    expect(accueil.className).toContain("min-h-14");
    // La page courante se distingue aussi par la graisse, pas par la couleur seule.
    expect(accueil.className).toContain("font-bold");
    expect(screen.getByRole("link", { name: "Trouver" }).className).not.toContain("font-bold");
    expect(screen.getByRole("link", { name: "Trouver" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Proposer" }).getAttribute("href")).toBe("/trajets/nouveau");
  });
});
