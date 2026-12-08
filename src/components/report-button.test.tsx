import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ReportButton } from "./report-button";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

afterEach(cleanup);

/** Cible tactile de 44 px : bouton du design system ou bouton icône. */
function cible44(el: HTMLElement): boolean {
  return /\b(min-h-11|size-11|min-h-12)\b/.test(el.className);
}
// jsdom n'ouvre pas <dialog> : on interroge aussi le contenu masqué.
const masque = { hidden: true } as const;

describe("ReportButton", () => {
  it("offre une cible de 44 px et un texte lisible pour « Signaler »", () => {
    render(<ReportButton reservationId="r1" cibleId="u1" cibleNom="Marie D." />);
    const bouton = screen.getByRole("button", { name: "Signaler" });
    expect(bouton.className).toContain("min-h-11");
    expect(bouton.className).not.toContain("text-[11px]");
  });

  it("fenêtre : boutons de 44 px, croix nommée, champs reliés à leur libellé, texte lisible", () => {
    const { container } = render(<ReportButton reservationId="r1" cibleId="u1" cibleNom="Marie D." />);
    // Fermé, <dialog> n'a pas de rôle dans jsdom : on lit son nom sur l'élément.
    expect(container.querySelector("dialog")?.getAttribute("aria-label")).toBe("Signaler Marie D.");
    for (const nom of ["Fermer", "Annuler", "Envoyer"]) {
      expect(cible44(screen.getByRole("button", { name: nom, ...masque })), nom).toBe(true);
    }
    expect(screen.getByRole("group", { name: "Motif", ...masque })).toBeTruthy();
    const choix = screen.getByRole("radio", { name: "Conduite dangereuse", ...masque });
    expect(choix.closest("label")?.className).toContain("min-h-11");
    expect(screen.getByLabelText(/Description/).tagName).toBe("TEXTAREA");
    expect(container.innerHTML).not.toMatch(/text-xs|text-\[1[01]px\]/);
  });
});
