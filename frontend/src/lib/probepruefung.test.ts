import { describe, expect, it } from "vitest";
import { entwurfAusProbe, istGueltigePunktzahl, werteAusPunkten, zwischenstand, type ProbeUebung } from "./probepruefung";

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(werte?.[name] ?? ""));

const uebungen: ProbeUebung[] = [
  { exerciseId: "leine", exerciseName: "Leinenführigkeit", exerciseNameEn: null, maxPoints: 15 },
  { exerciseId: "sitz", exerciseName: "Sitz", exerciseNameEn: null, maxPoints: 10 },
  { exerciseId: "verkehr", exerciseName: "Verkehrsteil", exerciseNameEn: null, maxPoints: 0 },
];

describe("istGueltigePunktzahl", () => {
  it("nimmt ganze und halbe Punkte bis zum Höchstwert, auch mit Komma", () => {
    for (const gut of ["", "0", "7,5", "7.5", "15"]) expect(istGueltigePunktzahl(gut, 15), gut).toBe(true);
    for (const schlecht of ["-1", "15,5", "7,3", "abc"]) expect(istGueltigePunktzahl(schlecht, 15), schlecht).toBe(false);
  });
});

describe("werteAusPunkten", () => {
  it("folgt den Prädikaten: ab 70 % bestanden", () => {
    expect(werteAusPunkten(90, 100)).toEqual({ rating: 5, success: true });
    expect(werteAusPunkten(80, 100)).toEqual({ rating: 4, success: true });
    expect(werteAusPunkten(70, 100)).toEqual({ rating: 3, success: true });
    expect(werteAusPunkten(69.5, 100)).toEqual({ rating: 2, success: false });
    expect(werteAusPunkten(0, 100)).toEqual({ rating: 1, success: false });
  });
});

describe("zwischenstand", () => {
  it("zählt nur, was eingetragen ist - ohne Punkte zählt eine Übung als gezeigt, nicht in die Summe", () => {
    expect(zwischenstand(uebungen, { leine: "13,5", verkehr: "ja" })).toEqual({ punkte: 13.5, hoechstens: 15, gezeigt: 2, gueltig: true });
    expect(zwischenstand(uebungen, { sitz: "11" }).gueltig).toBe(false);
    expect(zwischenstand(uebungen, {})).toEqual({ punkte: 0, hoechstens: 0, gezeigt: 0, gueltig: true });
  });
});

describe("entwurfAusProbe", () => {
  it("macht aus einer halben Probe Zeilen mit eigenen Werten und sagt, was fehlt", () => {
    const entwurf = entwurfAusProbe(t, "de", "BH", uebungen, { leine: "13,5", verkehr: "nein" });
    expect(entwurf.notiz).toBe("Probeprüfung BH: 13,5 von 15 Punkten, 2 von 3 Übungen");
    expect(entwurf.zeilen.map((z) => [z.exerciseId, z.eigeneWerte, z.notes])).toEqual([
      ["leine", { rating: 5, success: true }, "13,5 von 15 Punkten"],
      ["verkehr", { rating: 2, success: false }, ""],
    ]);
  });

  it("nennt bei einer vollständigen Probe nur die Punkte", () => {
    expect(entwurfAusProbe(t, "en", "BH", uebungen, { leine: "15", sitz: "0", verkehr: "ja" }).notiz).toBe("Probeprüfung BH: 15 von 25 Punkten");
  });
});
