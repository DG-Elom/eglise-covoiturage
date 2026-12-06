import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const confettisSobres = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/confettis", () => ({ confettisSobres: () => confettisSobres() }));

import { PublicationConfirmee } from "../confirmation";

describe("PublicationConfirmee", () => {
  beforeEach(() => confettisSobres.mockClear());

  it("remercie chaleureusement et mène aux trajets", () => {
    render(<PublicationConfirmee nbDates={4} premierTrajet={false} onAutreTrajet={() => {}} />);
    expect(screen.getByRole("heading", { name: "Merci ! Ton trajet est publié" })).toBeInTheDocument();
    expect(screen.getByText(/Tes 4 dates sont ouvertes à tous/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir mes trajets" })).toHaveAttribute("href", "/dashboard");
    expect(confettisSobres).not.toHaveBeenCalled();
  });

  it("lance des confettis sobres au premier trajet", () => {
    render(<PublicationConfirmee nbDates={1} premierTrajet onAutreTrajet={() => {}} />);
    expect(confettisSobres).toHaveBeenCalledOnce();
    expect(screen.getByText(/Ton premier trajet/)).toBeInTheDocument();
  });

  it("permet de proposer un autre trajet", () => {
    const onAutre = vi.fn();
    render(<PublicationConfirmee nbDates={1} premierTrajet={false} onAutreTrajet={onAutre} />);
    fireEvent.click(screen.getByRole("button", { name: "Proposer un autre trajet" }));
    expect(onAutre).toHaveBeenCalledOnce();
  });
});
