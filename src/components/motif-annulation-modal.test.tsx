import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotifAnnulationModal } from "./motif-annulation-modal";

function setup(role: "conducteur" | "passager") {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <MotifAnnulationModal
      open
      role={role}
      titre="Annuler ?"
      confirmLabel="Confirmer"
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );
  return { onConfirm, onClose };
}

describe("MotifAnnulationModal", () => {
  it("fermée : ne rend rien", () => {
    const { container } = render(
      <MotifAnnulationModal
        open={false}
        role="passager"
        titre="x"
        confirmLabel="ok"
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("conducteur : confirmer désactivé tant qu'aucun motif n'est choisi", async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup("conducteur");
    const confirmer = screen.getByRole("button", { name: "Confirmer" });
    expect(confirmer).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Véhicule indisponible" }));
    expect(confirmer).toBeEnabled();
    await user.type(screen.getByLabelText(/Précision/), "  panne  ");
    await user.click(confirmer);
    expect(onConfirm).toHaveBeenCalledWith({ motif: "vehicule_indisponible", detail: "panne" });
  });

  it("passager : confirmation possible sans motif", async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup("passager");
    expect(screen.queryByRole("button", { name: "Véhicule indisponible" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(onConfirm).toHaveBeenCalledWith({ motif: null, detail: null });
  });

  it("passager : un second clic sur le motif le désélectionne", async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup("passager");
    const malade = screen.getByRole("button", { name: "Malade" });
    await user.click(malade);
    expect(malade).toHaveAttribute("aria-pressed", "true");
    await user.click(malade);
    expect(malade).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: "Confirmer" }));
    expect(onConfirm).toHaveBeenCalledWith({ motif: null, detail: null });
  });

  it("Retour ferme sans confirmer", async () => {
    const user = userEvent.setup();
    const { onConfirm, onClose } = setup("passager");
    await user.click(screen.getByRole("button", { name: "Retour" }));
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
