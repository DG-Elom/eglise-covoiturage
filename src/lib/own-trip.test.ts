import { describe, it, expect } from "vitest";
import { excludeOwnTrips, isOwnTrip, isOwnTripError } from "./own-trip";

describe("isOwnTrip", () => {
  it("vrai quand le conducteur est l'utilisateur", () => {
    expect(isOwnTrip("u1", "u1")).toBe(true);
  });

  it("faux pour le trajet d'un autre conducteur", () => {
    expect(isOwnTrip("u2", "u1")).toBe(false);
  });

  it("faux si l'un des identifiants manque", () => {
    expect(isOwnTrip(null, "u1")).toBe(false);
    expect(isOwnTrip("u1", undefined)).toBe(false);
    expect(isOwnTrip("", "")).toBe(false);
  });
});

describe("excludeOwnTrips", () => {
  const trajets = [
    { trajet_instance_id: "i1", conducteur_id: "u1" },
    { trajet_instance_id: "i2", conducteur_id: "u2" },
    { trajet_instance_id: "i3", conducteur_id: "u1" },
  ];

  it("retire les trajets de l'utilisateur", () => {
    expect(excludeOwnTrips(trajets, "u1").map((t) => t.trajet_instance_id)).toEqual(["i2"]);
  });

  it("garde tout sans utilisateur connu", () => {
    expect(excludeOwnTrips(trajets, null)).toHaveLength(3);
  });
});

describe("isOwnTripError", () => {
  it("reconnaît le code", () => {
    expect(isOwnTripError({ code: "own_trip" })).toBe(true);
  });

  it("reconnaît le message Postgres brut", () => {
    expect(isOwnTripError({ code: "P0001", message: "own_trip" })).toBe(true);
  });

  it("ignore les autres erreurs", () => {
    expect(isOwnTripError({ code: "P0001", message: "instance_full" })).toBe(false);
    expect(isOwnTripError(null)).toBe(false);
  });
});
