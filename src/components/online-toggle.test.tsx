import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { OnlineToggle } from "./online-toggle";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

afterEach(cleanup);

describe("OnlineToggle", () => {
  it("annonce son état aux lecteurs d'écran et garde un texte lisible", () => {
    const { container } = render(<OnlineToggle initialAvailable initialUntil={null} />);
    expect(screen.getByRole("button", { name: /Disponible cette semaine/ }).getAttribute("aria-pressed")).toBe("true");
    expect(container.innerHTML).not.toContain("text-xs");
  });

  it("annonce « non activé » quand la disponibilité est retirée", () => {
    render(<OnlineToggle initialAvailable={false} initialUntil={null} />);
    expect(screen.getByRole("button", { name: /Pas disponible/ }).getAttribute("aria-pressed")).toBe("false");
  });
});
