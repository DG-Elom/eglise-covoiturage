import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DemandeActions } from "../demande-actions";

describe("DemandeActions (B13)", () => {
  it("affiche Accepter et Refuser en texte, avec le prénom dans le nom accessible", () => {
    const onAccept = vi.fn();
    const onRefuse = vi.fn();
    render(
      <DemandeActions prenom="Marie" loading={null} disabled={false} onAccept={onAccept} onRefuse={onRefuse} />,
    );
    const accepter = screen.getByRole("button", { name: "Accepter la demande de Marie" });
    const refuser = screen.getByRole("button", { name: "Refuser la demande de Marie" });
    expect(accepter).toHaveTextContent("Accepter");
    expect(refuser).toHaveTextContent("Refuser");
    fireEvent.click(accepter);
    fireEvent.click(refuser);
    expect(onAccept).toHaveBeenCalledOnce();
    expect(onRefuse).toHaveBeenCalledOnce();
  });

  it("désactive les deux boutons pendant un traitement", () => {
    render(
      <DemandeActions prenom="Paul" loading="accept" disabled onAccept={() => {}} onRefuse={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /Accepter/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Refuser/ })).toBeDisabled();
  });
});
