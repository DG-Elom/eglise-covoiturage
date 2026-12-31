import { describe, expect, it } from "vitest";
import {
  emailAutorise,
  identitePublique,
  planifierAlertes,
  texteAlerte,
  type AlerteConducteur,
  type DemandeAAlerter,
} from "./demandes-notify-logic";
import type { Offre } from "./placement";

function demande(d: Partial<DemandeAAlerter> = {}): DemandeAAlerter {
  return {
    id: "dem1",
    passager_id: "p1",
    passager: "Marie D.",
    culte_id: "c1",
    culte: "Culte du dimanche",
    heure: "10:00",
    date: "2027-01-03",
    sens: "aller",
    pickup_adresse: "12 rue des Lilas",
    position: { lat: 49.11, lng: 6.17 },
    ...d,
  };
}

function offre(o: Partial<Offre> = {}): Offre {
  return {
    trajet_instance_id: "i1",
    conducteur_id: "d1",
    culte_id: "c1",
    date: "2027-01-03",
    sens: "aller",
    heure_depart: "09:15",
    places_restantes: 1,
    position: { lat: 49.12, lng: 6.18 },
    ...o,
  };
}

const conducteurs = new Set(["d1", "d2", "d3"]);
const ids = (a: AlerteConducteur[]) => a.map((x) => x.conducteur_id).sort();

describe("planifierAlertes", () => {
  it("ne prévient que les conducteurs qui ont une place ce jour-là", () => {
    const res = planifierAlertes(
      [demande()],
      [offre(), offre({ conducteur_id: "d2", places_restantes: 0 })],
      conducteurs,
    );
    expect(ids(res)).toEqual(["d1"]);
    expect(res[0].lignes[0].place_libre).toBe(true);
    expect(res[0].lignes[0].distance_km).toBeGreaterThan(0);
  });

  it("prévient tous les conducteurs quand personne n'a de place, sauf le demandeur", () => {
    const res = planifierAlertes([demande({ passager_id: "d3" })], [], conducteurs);
    expect(ids(res)).toEqual(["d1", "d2"]);
    expect(res.every((a) => !a.lignes[0].place_libre)).toBe(true);
  });

  it("ignore un conducteur suspendu ou non validé (absent de la liste)", () => {
    const res = planifierAlertes([demande()], [offre({ conducteur_id: "suspendu" })], conducteurs);
    expect(ids(res)).toEqual(["d1", "d2", "d3"]);
  });

  it("regroupe plusieurs demandes en une alerte par conducteur, triées par date", () => {
    const res = planifierAlertes(
      [demande({ id: "b", date: "2027-01-10" }), demande({ id: "a", passager_id: "p2" })],
      [offre(), offre({ trajet_instance_id: "i2", date: "2027-01-10" })],
      conducteurs,
    );
    expect(res).toHaveLength(1);
    expect(res[0].lignes.map((l) => l.demande.id)).toEqual(["a", "b"]);
  });

  it("exclut celui qui vient d'annuler et retombe sur les autres", () => {
    const res = planifierAlertes([demande()], [offre()], conducteurs, { exclure: ["d1"] });
    expect(ids(res)).toEqual(["d2", "d3"]);
  });

  it("peut se limiter à un conducteur sans élargir aux autres", () => {
    const res = planifierAlertes([demande()], [offre(), offre({ conducteur_id: "d2" })], conducteurs, {
      seulement: ["d2"],
    });
    expect(ids(res)).toEqual(["d2"]);
  });

  it("ne dit rien au conducteur visé s'il n'a finalement pas de place", () => {
    const res = planifierAlertes([demande()], [offre({ places_restantes: 0 })], conducteurs, {
      seulement: ["d1"],
    });
    expect(res).toEqual([]);
  });
});

describe("emailAutorise", () => {
  const maintenant = new Date("2026-12-27T12:00:00Z");
  const alerte = (place_libre: boolean): AlerteConducteur => ({
    conducteur_id: "d1",
    lignes: [{ demande: demande(), place_libre, distance_km: null }],
  });

  it("écrit toujours à un conducteur qui a une place", () => {
    expect(emailAutorise(alerte(true), "2026-12-27T11:59:00Z", maintenant)).toBe(true);
  });

  it("limite les autres à un e-mail par 24 h", () => {
    expect(emailAutorise(alerte(false), null, maintenant)).toBe(true);
    expect(emailAutorise(alerte(false), "2026-12-26T13:00:00Z", maintenant)).toBe(false);
    expect(emailAutorise(alerte(false), "2026-12-26T11:00:00Z", maintenant)).toBe(true);
  });
});

describe("textes", () => {
  it("montre le prénom et l'initiale seulement", () => {
    expect(identitePublique("Marie", "Dupont")).toBe("Marie D.");
    expect(identitePublique("Marie", null)).toBe("Marie");
    expect(identitePublique(null, null)).toBe("Un membre");
  });

  it("dit au conducteur s'il a de la place", () => {
    const l = { demande: demande(), distance_km: 1 };
    const seul = texteAlerte({ conducteur_id: "d1", lignes: [{ ...l, place_libre: true }] });
    expect(seul.title).toBe("Marie D. cherche une place");
    expect(seul.body).toContain("dimanche 3 janvier");
    expect(seul.body).toContain("Tu as de la place");
    const sans = texteAlerte({ conducteur_id: "d1", lignes: [{ ...l, place_libre: false }] });
    expect(sans.body).toContain("Peux-tu aider ?");
    const plusieurs = texteAlerte({
      conducteur_id: "d1",
      lignes: [
        { ...l, place_libre: true },
        { ...l, place_libre: false },
      ],
    });
    expect(plusieurs.title).toBe("2 personnes cherchent une place");
    expect(plusieurs.body).toContain("1 d'entre elles");
  });
});
