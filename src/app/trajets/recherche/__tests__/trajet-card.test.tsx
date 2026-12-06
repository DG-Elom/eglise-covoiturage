import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TrajetCard, type TrajetCompatible } from "../trajet-card";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
    }),
    removeChannel: vi.fn().mockResolvedValue(undefined),
  }),
}));

const base: TrajetCompatible = {
  trajet_id: "t1",
  trajet_instance_id: "i1",
  conducteur_id: "c1",
  conducteur_prenom: "Gracia",
  conducteur_photo_url: null,
  depart_adresse: "12 rue Serpenoise, Metz",
  heure_depart: "09:15:00",
  places_restantes: 2,
  places_total: 3,
  detour_km: 1.5,
  score: 1,
  dans_zone: true,
};

function renderCard(over: Partial<TrajetCompatible> = {}, props: Partial<Parameters<typeof TrajetCard>[0]> = {}) {
  const onReserve = vi.fn();
  render(
    <ul>
      <TrajetCard trajet={{ ...base, ...over }} ownTrip={false} onReserve={onReserve} reserving={null} {...props} />
    </ul>,
  );
  return { onReserve };
}

describe("TrajetCard", () => {
  it("affiche conducteur, heure, départ, détour et sièges", () => {
    renderCard();
    expect(screen.getByText("Gracia")).toBeInTheDocument();
    expect(screen.getByText("09:15")).toBeInTheDocument();
    expect(screen.getByText("12 rue Serpenoise, Metz")).toBeInTheDocument();
    expect(screen.getByText(/Détour : 1\.5 km/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "2 places libres sur 3" })).toBeInTheDocument();
  });

  it("réserve en un tap avec « Demander »", () => {
    const { onReserve } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Demander" }));
    expect(onReserve).toHaveBeenCalledTimes(1);
    expect(onReserve.mock.calls[0][0].trajet_instance_id).toBe("i1");
  });

  it("affiche « Complet » et désactive le bouton sans place", () => {
    const { onReserve } = renderCard({ places_restantes: 0 });
    const btn = screen.getByRole("button", { name: "Complet" });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onReserve).not.toHaveBeenCalled();
    expect(screen.getByRole("img", { name: "Aucune place libre sur 3" })).toBeInTheDocument();
  });

  it("signale un trajet un peu plus loin", () => {
    renderCard({ dans_zone: false }, { outOfZone: true });
    expect(screen.getByText("Un peu plus loin")).toBeInTheDocument();
  });

  it("ne propose pas de réserver son propre trajet", () => {
    renderCard({}, { ownTrip: true });
    expect(screen.getByText("C'est ton trajet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Demander" })).not.toBeInTheDocument();
  });
});
