import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RateTripModal } from "./rate-trip-modal";

vi.mock("@/components/avatar", () => ({ Avatar: () => null }));

afterEach(cleanup);

function cible44(el: HTMLElement): boolean {
  return /\b(min-h-11|size-11|min-h-12)\b/.test(el.className);
}

describe("RateTripModal", () => {
  it("est une fenêtre nommée, avec des cibles de 44 px et un texte lisible", () => {
    const onClose = vi.fn();
    const { container } = render(
      <RateTripModal
        reservationId="r1"
        otherName="Marie D."
        otherPrenom="Marie"
        otherAvatarUrl={null}
        onClose={onClose}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Note ton trajet avec Marie" })).toBeTruthy();
    for (const nom of ["Fermer", "Plus tard", "Envoyer", "1 étoile", "5 étoiles"]) {
      expect(cible44(screen.getByRole("button", { name: nom })), nom).toBe(true);
    }
    expect(screen.getByRole("textbox", { name: /Un mot pour Marie/ })).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/text-xs|text-\[1[01]px\]/);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("annonce la note choisie et n'active « Envoyer » qu'après un choix", () => {
    render(
      <RateTripModal
        reservationId="r1"
        otherName="Marie D."
        otherPrenom="Marie"
        otherAvatarUrl={null}
        onClose={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    const envoyer = screen.getByRole("button", { name: "Envoyer" }) as HTMLButtonElement;
    expect(envoyer.disabled).toBe(true);
    const trois = screen.getByRole("button", { name: "3 étoiles" });
    expect(trois.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(trois);
    expect(trois.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "4 étoiles" }).getAttribute("aria-pressed")).toBe("false");
    expect(envoyer.disabled).toBe(false);
  });
});
