import { describe, expect, it } from "vitest";
import { grouper, offresAdmin, ongletDe, type DemandeAdmin } from "./_logic";

const auj = "2026-12-27";

function demande(d: Partial<DemandeAdmin>): DemandeAdmin {
  return {
    id: "d1",
    date: "2027-01-03",
    sens: "aller",
    pickup_adresse: "x",
    notes: null,
    statut: "active",
    created_at: "2026-12-20T10:00:00Z",
    passager: null,
    culte: { id: "c1", libelle: "Culte", heure: "10:00:00" },
    conducteur: null,
    enAttenteDe: [],
    offres: [],
    alertes: { conducteurs: 0, dernier: null },
    ...d,
  };
}

describe("ongletDe", () => {
  it("sépare les demandes à placer des dates passées", () => {
    expect(ongletDe({ statut: "active", date: auj }, auj)).toBe("a_placer");
    expect(ongletDe({ statut: "active", date: "2026-12-20" }, auj)).toBe("passee");
    expect(ongletDe({ statut: "matched", date: "2026-12-20" }, auj)).toBe("placee");
    expect(ongletDe({ statut: "annulee", date: "2027-01-03" }, auj)).toBe("annulee");
  });
});

describe("grouper", () => {
  it("regroupe par date et programme, et compte chaque voiture une seule fois", () => {
    const offre = { trajet_instance_id: "i1", conducteur: "Paul", places_restantes: 3, distance_km: 1 };
    const res = grouper([
      demande({ id: "b", date: "2027-01-10" }),
      demande({ id: "r", sens: "retour", offres: [{ ...offre, trajet_instance_id: "i2", places_restantes: 1 }] }),
      demande({ id: "a", offres: [offre] }),
      demande({ id: "a2", created_at: "2026-12-19T10:00:00Z", offres: [offre] }),
    ]);
    expect(res.map((g) => g.date)).toEqual(["2027-01-03", "2027-01-10"]);
    expect(res[0].demandes.map((d) => d.id)).toEqual(["a2", "a", "r"]);
    expect(res[0].placesLibres).toBe(4);
    expect(grouper([demande({}), demande({ date: "2027-01-10" })], true)[0].date).toBe("2027-01-10");
  });
});

describe("offresAdmin", () => {
  it("nomme les conducteurs qui ont une place", () => {
    const res = offresAdmin(
      { passager_id: "p1", culte_id: "c1", date: "2027-01-03", sens: "aller", position: null },
      [
        {
          trajet_instance_id: "i1",
          conducteur_id: "d1",
          culte_id: "c1",
          date: "2027-01-03",
          sens: "aller_retour",
          heure_depart: "09:15",
          places_restantes: 2,
          position: null,
          conducteur: "Paul M.",
        },
      ],
    );
    expect(res).toEqual([
      { trajet_instance_id: "i1", conducteur: "Paul M.", places_restantes: 2, distance_km: null },
    ]);
  });
});
