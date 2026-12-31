import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const confettisSobres = vi.fn().mockResolvedValue(undefined);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/confettis", () => ({ confettisSobres: () => confettisSobres() }));

import { PublicationConfirmee } from "../confirmation";

describe("PublicationConfirmee", () => {
  beforeEach(() => confettisSobres.mockClear());
  afterEach(() => vi.unstubAllGlobals());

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

  it("montre qui attend déjà une place sur ces dates", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        demandes: [
          {
            id: "d1",
            date: "2027-01-03",
            sens: "aller",
            pickup_adresse: "12 rue des Lilas",
            notes: null,
            created_at: "2026-12-20T09:00:00Z",
            passager: { id: "u1", prenom: "Marie", nom: "D.", photo_url: null },
            culte: { id: "c1", libelle: "Culte du dimanche", heure: "10:00:00" },
            distance: { km: 2, compatible: true },
            possibilite: { type: "place", trajet_instance_id: "i1", places_restantes: 3, heure_depart: "09:15" },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PublicationConfirmee nbDates={1} premierTrajet={false} trajetId="t1" onAutreTrajet={() => {}} />);
    expect(await screen.findByRole("button", { name: "Emmener Marie" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/trajets/t1/demandes");
  });
});
