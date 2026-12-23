import { describe, expect, it } from "vitest";
import { quadratAusMitte } from "./pruefungs-bild";

describe("quadratAusMitte", () => {
  it("nimmt bei Hoch- und Querformat die Mitte, ohne zu verzerren", () => {
    expect(quadratAusMitte(400, 300)).toEqual({ x: 50, y: 0, seite: 300 });
    expect(quadratAusMitte(300, 500)).toEqual({ x: 0, y: 100, seite: 300 });
    expect(quadratAusMitte(256, 256)).toEqual({ x: 0, y: 0, seite: 256 });
  });
});
