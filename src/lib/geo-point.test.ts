import { describe, expect, it } from "vitest";
import { lirePoint } from "./geo-point";

describe("lirePoint", () => {
  it("lit l'EWKB hexadécimal rendu par PostgREST pour une geography", () => {
    // select st_geogfromtext('SRID=4326;POINT(6.176 49.118)')::text
    const p = lirePoint("0101000020E61000004E62105839B41840C976BE9F1A8F4840");
    expect(p?.lng).toBeCloseTo(6.176, 6);
    expect(p?.lat).toBeCloseTo(49.118, 6);
  });

  it("lit un WKB sans SRID et le gros-boutiste", () => {
    expect(lirePoint("01010000004E62105839B41840C976BE9F1A8F4840")?.lng).toBeCloseTo(6.176, 6);
    expect(lirePoint("00000000014018B4395810624E40488F1A9FBE76C9")?.lat).toBeCloseTo(49.118, 6);
  });

  it("lit le GeoJSON", () => {
    expect(lirePoint({ type: "Point", coordinates: [6.17, 49.11] })).toEqual({ lat: 49.11, lng: 6.17 });
  });

  it("rend null pour toute autre valeur", () => {
    for (const v of [
      null,
      undefined,
      "",
      "POINT(6 49)",
      "0101",
      "0102000020E61000004E62105839B41840C976BE9F1A8F4840", // LineString
      { type: "Point" },
      { type: "Point", coordinates: ["6", "49"] },
      { type: "Point", coordinates: [6, 120] },
    ]) {
      expect(lirePoint(v)).toBeNull();
    }
  });
});
