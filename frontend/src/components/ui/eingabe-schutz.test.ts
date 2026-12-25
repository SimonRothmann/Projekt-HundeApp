import { describe, expect, it } from "vitest";
import { schliessenBlockiert } from "./eingabe-schutz";

describe("schliessenBlockiert", () => {
  it("hält mit Entwurf Tipp daneben und Escape auf", () => {
    expect(schliessenBlockiert(false, true, "outside-press")).toBe(true);
    expect(schliessenBlockiert(false, true, "escape-key")).toBe(true);
  });
  it("lässt das X, ein Fenster ohne Eingabe und das Öffnen durch", () => {
    expect(schliessenBlockiert(false, true, "close-press")).toBe(false);
    expect(schliessenBlockiert(false, false, "outside-press")).toBe(false);
    expect(schliessenBlockiert(true, true, "outside-press")).toBe(false);
  });
});
