import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ReportButton } from "./report-button";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

afterEach(cleanup);

describe("ReportButton", () => {
  it("offre une cible de 44 px et un texte lisible pour « Signaler »", () => {
    render(<ReportButton reservationId="r1" cibleId="u1" cibleNom="Marie D." />);
    const bouton = screen.getByRole("button", { name: "Signaler" });
    expect(bouton.className).toContain("min-h-11");
    expect(bouton.className).not.toContain("text-[11px]");
  });
});
