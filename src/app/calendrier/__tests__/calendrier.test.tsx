import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CalendrierView, libelleJour, type CalendrierPassagerReservation } from "../calendrier-view";
import { DayDetail, STATUT_RESA, type DayEvent } from "../day-detail";

describe("libelleJour", () => {
  it("nomme le jour sans trajet", () => {
    expect(libelleJour(new Date(2026, 11, 13), 0)).toBe("dimanche 13 décembre");
  });

  it("ajoute le nombre de trajets, accordé", () => {
    expect(libelleJour(new Date(2026, 11, 13), 1)).toBe("dimanche 13 décembre, 1 trajet");
    expect(libelleJour(new Date(2026, 11, 13), 2)).toBe("dimanche 13 décembre, 2 trajets");
  });
});

describe("STATUT_RESA", () => {
  it("couvre tous les statuts de réservation, y compris effectuée et absent", () => {
    expect(Object.keys(STATUT_RESA).sort()).toEqual(
      ["accepted", "cancelled", "completed", "no_show", "pending", "refused"],
    );
    expect(STATUT_RESA.pending.tone).toBe("attente");
    expect(STATUT_RESA.completed.label).toBe("Effectuée");
  });
});

describe("DayDetail", () => {
  it("affiche un état vide chaleureux quand rien n'est prévu", () => {
    render(<DayDetail dateStr="2026-12-13" events={[]} />);
    expect(screen.getByText("Rien de prévu ce jour-là")).toBeInTheDocument();
  });

  it("dit le rôle en texte, pas seulement en couleur, et montre le statut", () => {
    const events: DayEvent[] = [
      {
        kind: "conducteur",
        id: "t1",
        date: "2026-12-13",
        libelle: "Culte du dimanche",
        heure: "10:00",
        depart_adresse: "Metz",
        nb_reservations: 0,
      },
      {
        kind: "passager",
        id: "r1",
        date: "2026-12-13",
        libelle: "Culte du soir",
        heure: "18:00",
        conducteur_prenom: "Paul",
        statut: "pending",
      },
    ];
    render(<DayDetail dateStr="2026-12-13" events={events} />);
    expect(screen.getByText(/Je conduis/)).toBeInTheDocument();
    expect(screen.getByText(/Passager/)).toBeInTheDocument();
    expect(screen.getByText("Pas encore de réservation")).toBeInTheDocument();
    expect(screen.getByText("Avec Paul")).toBeInTheDocument();
    expect(screen.getByText("En attente").className).toContain("bg-attente");
  });
});

describe("CalendrierView", () => {
  const resa: CalendrierPassagerReservation = {
    id: "r1",
    statut: "accepted",
    sens: "aller",
    pickup_adresse: "Metz",
    trajets_instances: {
      id: "i1",
      date: "2026-12-13",
      trajets: {
        depart_adresse: "Metz",
        heure_depart: "09:30:00",
        cultes: { libelle: "Culte du dimanche", heure: "10:00:00" },
        conducteur: { prenom: "Paul" },
      },
    },
  };

  it("a des boutons de mois nommés et des cases de jour nommées", () => {
    render(<CalendrierView trajets={[]} reservations={[resa]} initialYear={2026} initialMonth={11} />);
    expect(screen.getByRole("button", { name: "Mois précédent" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mois suivant" })).toBeInTheDocument();
    const jour = screen.getByRole("button", { name: "dimanche 13 décembre, 1 trajet" });
    expect(jour).toHaveAttribute("aria-pressed", "false");
  });

  it("ouvre le détail du jour touché", () => {
    render(<CalendrierView trajets={[]} reservations={[resa]} initialYear={2026} initialMonth={11} />);
    const jour = screen.getByRole("button", { name: "dimanche 13 décembre, 1 trajet" });
    fireEvent.click(jour);
    expect(jour).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Avec Paul")).toBeInTheDocument();
    expect(screen.getByText("Acceptée")).toBeInTheDocument();
  });
});
