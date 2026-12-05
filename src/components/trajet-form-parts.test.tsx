import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OptionsRayon, PlacesStepper, SensChoix } from "./trajet-form-parts";

describe("PlacesStepper", () => {
  it("ajoute et retire une place avec des boutons étiquetés", () => {
    const onChange = vi.fn();
    render(<PlacesStepper value={3} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Une place de plus" }));
    expect(onChange).toHaveBeenLastCalledWith(4);
    fireEvent.click(screen.getByRole("button", { name: "Une place de moins" }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it("bloque sous le minimum (B9 : passagers déjà acceptés)", () => {
    render(<PlacesStepper value={2} onChange={() => {}} min={2} hint="2 passagers sont déjà acceptés" />);
    expect(screen.getByRole("button", { name: "Une place de moins" })).toBeDisabled();
    expect(screen.getByText(/déjà acceptés/)).toBeInTheDocument();
  });

  it("bloque au maximum de 8", () => {
    render(<PlacesStepper value={8} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Une place de plus" })).toBeDisabled();
  });
});

describe("SensChoix", () => {
  it("propose les trois sens comme boutons radio", () => {
    const onChange = vi.fn();
    render(<SensChoix value="aller_retour" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Aller-retour" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Aller seulement" }));
    expect(onChange).toHaveBeenCalledWith("aller");
  });
});

describe("OptionsRayon", () => {
  it("replie le rayon dans « Options » avec sa valeur visible", () => {
    const { container } = render(<OptionsRayon rayon={5} onChange={() => {}} />);
    const details = container.querySelector("details");
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByText(/Détour jusqu'à 5 km/)).toBeInTheDocument();
  });
});
