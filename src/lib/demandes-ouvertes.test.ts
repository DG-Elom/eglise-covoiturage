import { describe, expect, it } from "vitest";
import { trierPourConducteur, type DemandeOuverte } from "./demandes-ouvertes";

const place = { type: "place", trajet_instance_id: "i1", places_restantes: 1, heure_depart: "09:15" } as const;

function demande(d: Partial<DemandeOuverte>): DemandeOuverte {
  return {
    id: "d",
    date: "2027-01-03",
    sens: "aller",
    pickup_adresse: "x",
    notes: null,
    created_at: "2026-12-20T10:00:00Z",
    passager: null,
    culte: null,
    distance: null,
    possibilite: { type: "aucun_trajet" },
    ...d,
  };
}

describe("trierPourConducteur", () => {
  it("met d'abord ceux qu'il peut emmener, puis les dates et distances proches", () => {
    const res = trierPourConducteur([
      demande({ id: "complet", possibilite: { type: "complet" } }),
      demande({ id: "sans-trajet" }),
      demande({ id: "loin", possibilite: place, distance: { km: 8, compatible: true } }),
      demande({ id: "plus-tard", possibilite: place, date: "2027-01-10", distance: { km: 0.1, compatible: true } }),
      demande({ id: "sans-distance", possibilite: place }),
      demande({ id: "pres", possibilite: place, distance: { km: 1, compatible: true } }),
    ]);
    expect(res.map((d) => d.id)).toEqual([
      "pres", "loin", "sans-distance", "plus-tard", "sans-trajet", "complet",
    ]);
  });
});
