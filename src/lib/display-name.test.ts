import { describe, expect, it } from "vitest";
import { displayName } from "./display-name";

describe("displayName", () => {
  it("assemble prénom et nom", () => {
    expect(displayName("Camille", "Test")).toBe("Camille Test");
  });

  it("ignore les espaces vides et le null", () => {
    expect(displayName("  Camille  ", "  ")).toBe("Camille");
    expect(displayName(null, "Test")).toBe("Test");
    expect(displayName(undefined, undefined)).toBe("Membre");
    expect(displayName("", "")).toBe("Membre");
  });
});
