import { describe, it, expect } from "vitest";
import { dateCharte } from "../date-charte";

describe("dateCharte", () => {
  it("formate la date d'acceptation en français, sans décalage de fuseau", () => {
    expect(dateCharte("2026-03-12T23:30:00+00:00")).toBe("12 mars 2026");
  });

  it("renvoie null si la date manque ou est illisible", () => {
    expect(dateCharte(null)).toBeNull();
    expect(dateCharte("pas une date")).toBeNull();
  });
});
