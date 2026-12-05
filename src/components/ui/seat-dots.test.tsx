import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeatDots, computeSeats, seatsLabel } from "./seat-dots";

describe("computeSeats", () => {
  it("répartit prises, en attente et libres", () => {
    expect(computeSeats(4, 1, 2)).toEqual({ prises: 1, enAttente: 2, libres: 1, total: 4 });
  });

  it("borne les valeurs incohérentes", () => {
    expect(computeSeats(3, 5)).toEqual({ prises: 3, enAttente: 0, libres: 0, total: 3 });
    expect(computeSeats(3, -2, -1)).toEqual({ prises: 0, enAttente: 0, libres: 3, total: 3 });
    expect(computeSeats(0, 1)).toEqual({ prises: 0, enAttente: 0, libres: 0, total: 0 });
    expect(computeSeats(3, 2, 4)).toEqual({ prises: 2, enAttente: 1, libres: 0, total: 3 });
  });
});

describe("seatsLabel", () => {
  it("singulier, pluriel et aucune place", () => {
    expect(seatsLabel(computeSeats(3, 2))).toBe("1 place libre sur 3");
    expect(seatsLabel(computeSeats(4, 1))).toBe("3 places libres sur 4");
    expect(seatsLabel(computeSeats(2, 2))).toBe("Aucune place libre sur 2");
  });

  it("mentionne les demandes en attente", () => {
    expect(seatsLabel(computeSeats(4, 1, 1))).toBe("2 places libres sur 4, 1 en attente");
  });
});

describe("SeatDots", () => {
  it("expose un seul nom accessible et une pastille par siège", () => {
    const { container } = render(<SeatDots total={3} prises={2} />);
    expect(screen.getByRole("img", { name: "1 place libre sur 3" })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-seat="prise"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-seat="libre"]')).toHaveLength(1);
  });

  it("affiche les sièges en attente", () => {
    const { container } = render(<SeatDots total={4} prises={1} enAttente={2} />);
    expect(container.querySelectorAll('[data-seat="attente"]')).toHaveLength(2);
    expect(screen.getByRole("img")).toHaveAccessibleName("1 place libre sur 4, 2 en attente");
  });
});
