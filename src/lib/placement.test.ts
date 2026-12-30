import { describe, expect, it } from "vitest";
import { offresPour, placesRestantes, possibilitePour, type Besoin, type Offre } from "./placement";

const besoin: Besoin = {
  passager_id: "p1",
  culte_id: "c1",
  date: "2027-01-03",
  sens: "aller",
  position: { lat: 49.11, lng: 6.17 },
};

function offre(o: Partial<Offre>): Offre {
  return {
    trajet_instance_id: "i1",
    conducteur_id: "d1",
    culte_id: "c1",
    date: "2027-01-03",
    sens: "aller",
    heure_depart: "09:15:00",
    places_restantes: 2,
    position: { lat: 49.12, lng: 6.18 },
    ...o,
  };
}

describe("placesRestantes", () => {
  it("compte les demandes en attente comme occupées, pas les autres statuts", () => {
    const resas = ["accepted", "pending", "refused", "cancelled"].map((statut) => ({ statut }));
    expect(placesRestantes(3, resas)).toBe(1);
    expect(placesRestantes(1, resas)).toBe(0);
  });
});

describe("offresPour", () => {
  it("garde même culte, même date, sens couvert, avec une place", () => {
    const ids = offresPour(besoin, [
      offre({ trajet_instance_id: "ok" }),
      offre({ trajet_instance_id: "ar", sens: "aller_retour" }),
      offre({ trajet_instance_id: "retour", sens: "retour" }),
      offre({ trajet_instance_id: "autre-date", date: "2027-01-10" }),
      offre({ trajet_instance_id: "autre-culte", culte_id: "c2" }),
      offre({ trajet_instance_id: "complet", places_restantes: 0 }),
      offre({ trajet_instance_id: "le-sien", conducteur_id: "p1" }),
    ]).map((o) => o.trajet_instance_id);
    expect(ids).toEqual(["ok", "ar"]);
  });

  it("trie du plus proche au plus loin, distance inconnue en dernier mais présente", () => {
    const res = offresPour(besoin, [
      offre({ trajet_instance_id: "inconnue", position: null }),
      offre({ trajet_instance_id: "inconnue2", position: null }),
      offre({ trajet_instance_id: "loin", position: { lat: 49.4, lng: 6.17 } }),
      offre({ trajet_instance_id: "pres" }),
    ]);
    expect(res.map((o) => o.trajet_instance_id)).toEqual(["pres", "loin", "inconnue", "inconnue2"]);
    expect(res[0].distance_km).toBeGreaterThan(1);
    expect(res[2].distance_km).toBeNull();
  });
});

describe("possibilitePour", () => {
  it("rend la place libre, sinon distingue trajet complet et absence de trajet", () => {
    expect(possibilitePour(besoin, [offre({})])).toEqual({
      type: "place",
      trajet_instance_id: "i1",
      places_restantes: 2,
      heure_depart: "09:15:00",
    });
    expect(possibilitePour(besoin, [offre({ places_restantes: 0 })])).toEqual({ type: "complet" });
    expect(possibilitePour(besoin, [offre({ date: "2027-01-10" })])).toEqual({ type: "aucun_trajet" });
  });
});
