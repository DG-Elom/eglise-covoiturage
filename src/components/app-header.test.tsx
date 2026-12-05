import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/push-subscribe", () => ({ PushSubscribe: () => null }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/app/dashboard/logout-button", () => ({ LogoutButton: () => null }));

import { AppHeader } from "./app-header";

const user = { prenom: "Gracia", nom: "Dossouvi", email: "g@example.org" };

describe("AppHeader", () => {
  it("donne un libellé accessible et une cible de 44 px au bouton du menu", () => {
    render(<AppHeader user={user} />);
    const bouton = screen.getByRole("button", { name: "Menu du compte" });
    expect(bouton.className).toContain("min-h-11");
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
  });

  it("ouvre le menu et garde les liens du compte", () => {
    render(<AppHeader user={user} />);
    fireEvent.click(screen.getByRole("button", { name: "Menu du compte" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    const profil = screen.getByRole("menuitem", { name: /Mon profil/ });
    expect(profil.getAttribute("href")).toBe("/profil");
    expect(profil.className).toContain("min-h-11");
  });

  it("affiche le logo vers le tableau de bord sans bouton retour", () => {
    render(<AppHeader user={user} title="Mes trajets" />);
    const accueil = screen.getByRole("link", { name: "Tableau de bord" });
    expect(accueil.getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("heading", { name: "Mes trajets" })).toBeTruthy();
  });

  it("le bouton retour a un libellé accessible et une cible de 44 px", () => {
    render(<AppHeader user={user} back={{ href: "/dashboard" }} />);
    const retour = screen.getByRole("link", { name: "Retour" });
    expect(retour.getAttribute("href")).toBe("/dashboard");
    expect(retour.className).toContain("min-h-11");
  });
});
