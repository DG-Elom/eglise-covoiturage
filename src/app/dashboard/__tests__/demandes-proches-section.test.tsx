import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const confirmToast = vi.fn();
vi.mock("@/lib/confirm", () => ({ confirmToast: (...a: unknown[]) => confirmToast(...a) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { DemandesProchesSection, type DemandeProcheRow } from "../demandes-proches-section";

const demande: DemandeProcheRow = {
  id: "d1",
  date: "2026-12-13",
  sens: "aller",
  pickup_adresse: "12 rue des Lilas, Metz",
  notes: "Je suis avec un enfant",
  created_at: "2026-12-08T09:00:00Z",
  passager: { id: "u1", prenom: "Marie", nom: "D.", photo_url: null },
  culte: { id: "c1", libelle: "Culte du dimanche", heure: "10:00:00" },
  distance: { km: 2.4, compatible: true },
  possibilite: { type: "aucun_trajet" },
};

const avecPlace: DemandeProcheRow = {
  ...demande,
  possibilite: {
    type: "place",
    trajet_instance_id: "i1",
    places_restantes: 2,
    heure_depart: "09:15:00",
  },
};

describe("DemandesProchesSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("offre un bouton de 44 px au moins, nommé d'après la personne", () => {
    render(<DemandesProchesSection demandes={[demande]} />);
    const bouton = screen.getByRole("link", { name: "Proposer un trajet à Marie" });
    expect(bouton.className).toContain("min-h-11");
    expect(bouton.className).toContain("bg-emeraude-700");
    expect(bouton.getAttribute("href")).toBe("/trajets/nouveau?culte=c1&date=2026-12-13&sens=aller");
  });

  it("n'écrit aucune information en 12 px ni en gris sans variante sombre", () => {
    const { container } = render(<DemandesProchesSection demandes={[demande]} />);
    const carte = container.querySelector("li");
    // Le bloc d'informations, sans l'avatar (ses initiales ont leur propre taille).
    const infos = carte?.querySelector(".min-w-0");
    expect(infos?.innerHTML).not.toContain("text-xs");
    expect(infos?.innerHTML).not.toContain("text-slate-500");
    expect(carte?.className).toContain("bg-corail-50");
    expect(carte?.className).not.toContain("amber");
  });

  it("garde un libellé simple quand le prénom manque", () => {
    render(<DemandesProchesSection demandes={[{ ...demande, passager: null }]} />);
    expect(screen.getByRole("link", { name: "Proposer un trajet" })).toBeTruthy();
  });

  it("propose d'emmener la personne quand il reste une place", async () => {
    confirmToast.mockResolvedValue(true);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<DemandesProchesSection demandes={[avecPlace]} />);
    expect(screen.getByText(/Il te reste 2 places, départ à 09:15/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Proposer un trajet/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Emmener Marie" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/demandes/d1/placer", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ trajet_instance_id: "i1" });
    expect(refresh).toHaveBeenCalled();
  });

  it("n'envoie rien sans confirmation et explique une demande déjà prise", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: "demande_indisponible" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<DemandesProchesSection demandes={[avecPlace]} />);
    const bouton = screen.getByRole("button", { name: "Emmener Marie" });

    confirmToast.mockResolvedValue(false);
    fireEvent.click(bouton);
    await waitFor(() => expect(confirmToast).toHaveBeenCalled());
    expect(fetchMock).not.toHaveBeenCalled();

    confirmToast.mockResolvedValue(true);
    fireEvent.click(bouton);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("a déjà trouvé une place")),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("ne propose rien quand la voiture est complète", () => {
    render(<DemandesProchesSection demandes={[{ ...demande, possibilite: { type: "complet" } }]} />);
    expect(screen.getByText("Ta voiture est déjà complète ce jour-là")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Proposer/ })).not.toBeInTheDocument();
  });

  it("replie la liste au-delà de trois demandes", () => {
    const cinq = [1, 2, 3, 4, 5].map((n) => ({ ...demande, id: `d${n}` }));
    render(<DemandesProchesSection demandes={cinq} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Voir les 2 autres demandes" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });
});
