import { describe, expect, it } from "vitest";
import { PRUEFUNGSTAGE, pruefungstagZu } from "./pruefungstag";

describe("pruefungstagZu", () => {
  it("findet den Prüfungstag zu den Prüfungen mit Laufschema", () => {
    expect(["BH", "FCI-IBGH 2", "FCI-IGP 3", "FCI-UPr 1"].map((p) => pruefungstagZu(p)?.art)).toEqual(["bh", "ibgh", "igp", "igp"]);
  });

  it("bleibt still, wo wir die Regeln nicht gelesen haben", () => {
    for (const p of ["ÖKV BH/VT", "FCI-IFH 1", "", null]) expect(pruefungstagZu(p)).toBeUndefined();
  });

  it("wiederholt je Prüfung keinen Satz", () => {
    for (const p of PRUEFUNGSTAGE) {
      const saetze = [...p.einpacken, ...p.ablauf, ...p.gutZuWissen, ...p.fehler.map((f) => f.was)];
      expect(new Set(saetze).size, p.art).toBe(saetze.length);
    }
  });
});
