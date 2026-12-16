import { describe, expect, it } from "vitest";
import {
  abweichungHinweis,
  anteil,
  balkenKlasse,
  pruefeEinzelpunkte,
  punkteAusWerten,
  summeEinzelpunkte,
  type PruefungsUebung,
} from "@/lib/einzelpunkte";

const t = (text: string, werte?: Record<string, string | number>) =>
  Object.entries(werte ?? {}).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);
const u = (id: string, maxPoints: number): PruefungsUebung => ({ regulationExerciseId: id, exerciseId: id, name: id, nameEn: null, maxPoints });
const uebungen = [u("a", 30), u("b", 40)];

describe("Einzelpunkte", () => {
  it("lässt leere Felder aus und prüft Grenzen", () => {
    expect(pruefeEinzelpunkte(t, { a: "30", b: "" }, uebungen)).toBeNull();
    expect(pruefeEinzelpunkte(t, { a: "31" }, uebungen)).not.toBeNull();
    expect(pruefeEinzelpunkte(t, { a: "-1" }, uebungen)).not.toBeNull();
    expect(pruefeEinzelpunkte(t, { a: "1.5" }, uebungen)).not.toBeNull();
    expect(punkteAusWerten({ a: "12", b: "" }, uebungen)).toEqual([{ regulationExerciseId: "a", points: 12 }]);
  });

  it("summiert und meldet Abweichung nur bei vollständigen Punkten", () => {
    expect(summeEinzelpunkte({ a: "20" }, uebungen)).toEqual({ summe: 20, vollstaendig: false });
    const voll = summeEinzelpunkte({ a: "20", b: "30" }, uebungen);
    expect(voll).toEqual({ summe: 50, vollstaendig: true });
    expect(abweichungHinweis(t, voll, 52)).toBe("Summe der Übungen 50, Gesamtergebnis 52");
    expect(abweichungHinweis(t, voll, 50)).toBeNull();
    expect(abweichungHinweis(t, voll, null)).toBeNull();
    expect(abweichungHinweis(t, { summe: 20, vollstaendig: false }, 52)).toBeNull();
  });

  it("färbt nach Anteil", () => {
    expect(anteil(18, 30)).toBeCloseTo(0.6);
    expect(balkenKlasse(0.8)).toContain("gruen");
    expect(balkenKlasse(0.75)).toContain("gelb");
    expect(balkenKlasse(0.6)).toContain("rot");
  });
});
