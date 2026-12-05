import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DemanderButton } from "../demander-button";

describe("DemanderButton", () => {
  it("affiche « Demander » actif quand il reste des places", () => {
    const onClick = vi.fn();
    render(<DemanderButton placesRestantes={2} loading={false} busy={false} onClick={onClick} />);
    const btn = screen.getByRole("button", { name: "Demander" });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("affiche « Complet » désactivé quand il ne reste aucune place", () => {
    const onClick = vi.fn();
    render(<DemanderButton placesRestantes={0} loading={false} busy={false} onClick={onClick} />);
    const btn = screen.getByRole("button", { name: "Complet" });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByText("Demander")).not.toBeInTheDocument();
  });

  it("traite une valeur négative comme complet", () => {
    render(<DemanderButton placesRestantes={-1} loading={false} busy={false} onClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Complet" })).toBeDisabled();
  });

  it("est désactivé pendant une autre demande en cours", () => {
    render(<DemanderButton placesRestantes={1} loading={false} busy onClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Demander" })).toBeDisabled();
  });

  it("n'affiche aucun bouton sur le trajet du conducteur connecté", () => {
    render(
      <DemanderButton placesRestantes={3} loading={false} busy={false} ownTrip onClick={() => {}} />,
    );
    expect(screen.getByText("C'est ton trajet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
