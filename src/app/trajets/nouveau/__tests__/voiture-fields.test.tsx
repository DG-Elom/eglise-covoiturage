import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoitureFields, sauverVoiture } from "../voiture-fields";

function clientQui(resultat: { error: { message: string } | null }) {
  const eq = vi.fn().mockResolvedValue(resultat);
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  return { client: { from } as never, from, update, eq };
}

describe("sauverVoiture", () => {
  it("met la voiture sur le profil du conducteur", async () => {
    const { client, from, update, eq } = clientQui({ error: null });
    const erreur = await sauverVoiture(client, "u1", { modele: "Clio", couleur: "Bleue", plaque: "aa-123-bb" });
    expect(erreur).toBeNull();
    expect(from).toHaveBeenCalledWith("profiles");
    expect(update).toHaveBeenCalledWith({
      voiture_modele: "Clio",
      voiture_couleur: "Bleue",
      voiture_plaque: "AA-123-BB",
    });
    expect(eq).toHaveBeenCalledWith("id", "u1");
  });

  it("renvoie une erreur si l'enregistrement échoue (le trajet ne doit pas être créé)", async () => {
    const { client } = clientQui({ error: { message: "boom" } });
    const erreur = await sauverVoiture(client, "u1", { modele: "Clio", couleur: "", plaque: "" });
    expect(erreur).toMatch(/pas pu être enregistrée/);
  });

  it("n'appelle pas la base sans modèle", async () => {
    const { client, from } = clientQui({ error: null });
    const erreur = await sauverVoiture(client, "u1", { modele: " ", couleur: "", plaque: "" });
    expect(erreur).toMatch(/modèle/);
    expect(from).not.toHaveBeenCalled();
  });
});

describe("VoitureFields", () => {
  it("affiche des champs étiquetés et l'erreur du modèle", () => {
    render(
      <VoitureFields
        value={{ modele: "", couleur: "", plaque: "" }}
        onChange={() => {}}
        error="Indique au moins le modèle de ta voiture."
      />,
    );
    expect(screen.getByLabelText("Modèle")).toBeInTheDocument();
    expect(screen.getByLabelText(/Couleur/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Plaque/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("modèle");
  });
});
