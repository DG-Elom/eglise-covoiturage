import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = vi.fn();
const insert = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: () => ({ insert }) }),
}));

import { OnboardingForm } from "../form";

function remplirIdentite(telephone: string) {
  fireEvent.change(screen.getByLabelText("Prénom"), { target: { value: "Marie" } });
  fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Kouassi" } });
  fireEvent.change(screen.getByLabelText("Téléphone"), { target: { value: telephone } });
  fireEvent.click(screen.getByRole("button", { name: /Continuer/ }));
}

describe("OnboardingForm", () => {
  beforeEach(() => {
    push.mockReset();
    insert.mockReset().mockResolvedValue({ error: null });
  });

  it("explique le format du téléphone et reste sur l'écran 2 si le numéro est faux", () => {
    render(<OnboardingForm userId="u1" />);
    expect(screen.getByRole("heading", { name: "Qui es-tu ?" })).toBeInTheDocument();
    remplirIdentite("123");
    expect(screen.getByRole("alert")).toHaveTextContent("06 12 34 56 78");
    expect(screen.getByRole("heading", { name: "Qui es-tu ?" })).toBeInTheDocument();
  });

  it("ne grise pas le bouton final : il dit ce qui manque", () => {
    render(<OnboardingForm userId="u1" />);
    remplirIdentite("06 12 34 56 78");
    const bouton = screen.getByRole("button", { name: "Terminer mon inscription" });
    expect(bouton).toBeEnabled();
    fireEvent.click(screen.getByLabelText(/J'ai de la place/));
    fireEvent.click(bouton);
    expect(screen.getByRole("alert")).toHaveTextContent("Coche la case de la charte");
    expect(insert).not.toHaveBeenCalled();
  });

  it("crée le profil sans voiture puis envoie vers la page d'attente", async () => {
    render(<OnboardingForm userId="u1" defaultPhotoUrl="https://photo" />);
    remplirIdentite("06 12 34 56 78");
    fireEvent.click(screen.getByLabelText(/J'ai de la place/));
    fireEvent.click(screen.getByLabelText(/J'accepte la charte/));
    fireEvent.click(screen.getByRole("button", { name: "Terminer mon inscription" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/compte-en-attente"));
    expect(insert).toHaveBeenCalledTimes(1);
    const ligne = insert.mock.calls[0][0];
    expect(ligne).toMatchObject({
      id: "u1",
      prenom: "Marie",
      nom: "Kouassi",
      telephone: "06 12 34 56 78",
      role: "conducteur",
      photo_url: "https://photo",
    });
    expect(typeof ligne.charte_acceptee_at).toBe("string");
    expect(Object.keys(ligne).some((k: string) => k.startsWith("voiture_"))).toBe(false);
  });

  it("garde les réponses de l'écran 2 quand on revient en arrière", () => {
    render(<OnboardingForm userId="u1" />);
    remplirIdentite("0612345678");
    fireEvent.click(screen.getByRole("button", { name: "Revenir à l'écran précédent" }));
    expect(screen.getByLabelText("Prénom")).toHaveValue("Marie");
    expect(screen.getByLabelText("Téléphone")).toHaveValue("0612345678");
  });
});
