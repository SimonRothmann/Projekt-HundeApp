import { describe, expect, it } from "vitest";
import { aktivesZiel, aktuellerReiter, istEinfacherKlick, istReiterStartseite, kannScrollen, reiterAngetippt } from "@/lib/reiter-scroll";

const klick = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe("reiter-scroll", () => {
  it("istEinfacherKlick: nur Linksklick ohne Zusatztaste", () => {
    expect(istEinfacherKlick(klick)).toBe(true);
    expect(istEinfacherKlick({ ...klick, button: 1 })).toBe(false);
    expect(istEinfacherKlick({ ...klick, metaKey: true })).toBe(false);
    expect(istEinfacherKlick({ ...klick, ctrlKey: true })).toBe(false);
    expect(istEinfacherKlick({ ...klick, shiftKey: true })).toBe(false);
    expect(istEinfacherKlick({ ...klick, altKey: true })).toBe(false);
  });

  it("aktivesZiel: ohne Tipp gilt der Pfad", () => {
    expect(aktivesZiel("/dogs/1", "/dogs", null)).toBe(true);
    expect(aktivesZiel("/dogs/1", "/stats", null)).toBe(false);
  });

  it("aktivesZiel: nach dem Tipp zählt allein der angetippte Reiter, solange der Pfad gleich bleibt", () => {
    const tipp = { href: "/stats", ausPfad: "/dogs/1" };
    expect(aktivesZiel("/dogs/1", "/stats", tipp)).toBe(true);
    expect(aktivesZiel("/dogs/1", "/dogs", tipp)).toBe(false);
  });

  it("aktivesZiel: ändert sich der Pfad, wird der Tipp ignoriert", () => {
    const tipp = { href: "/stats", ausPfad: "/dogs/1" };
    expect(aktivesZiel("/dashboard", "/stats", tipp)).toBe(false);
    expect(aktivesZiel("/dashboard", "/dashboard", tipp)).toBe(true);
  });

  it("kannScrollen: erst wenn die Seite hoch genug ist", () => {
    expect(kannScrollen(1000, 800, 200)).toBe(true);
    expect(kannScrollen(1000, 800, 201)).toBe(false);
  });

  it("aktuellerReiter: Eintrag, dessen href den Pfad einleitet, sonst der Pfad", () => {
    expect(aktuellerReiter("/dogs/1", ["/dashboard", "/dogs"])).toBe("/dogs");
    expect(aktuellerReiter("/clubs/x", ["/dashboard", "/dogs"])).toBe("/clubs/x");
  });

  it("reiterAngetippt: gleicher Reiter auf seiner Startseite -> oben; auf einer Unterseite oder anderer Reiter -> Wechsel", () => {
    expect(reiterAngetippt("/dogs", "/dogs", 300, "/dogs")).toBe("oben");
    expect(reiterAngetippt("/dogs", "/dogs", 300, "/dogs/1")).toBe("wechsel");
    expect(reiterAngetippt("/dogs", "/stats", 300, "/dogs/1")).toBe("wechsel");
  });

  it("istReiterStartseite: nur die Startseite eines Reiters behält ihre Lage, Unterseiten nicht", () => {
    expect(istReiterStartseite("/dashboard", "/dashboard", "")).toBe(true);
    expect(istReiterStartseite("/verein/mitteilungen", "/verein", "")).toBe(false);
    expect(istReiterStartseite("/dogs/1", "/dogs", "?from=%2Fdogs")).toBe(true);
    expect(istReiterStartseite("/dogs/1", "/dogs", "?from=%2Fdashboard")).toBe(false);
    expect(istReiterStartseite("/dogs/1/training", "/dogs", "?from=%2Fdogs")).toBe(false);
    expect(istReiterStartseite("/dogs", "/dogs", "?liste=1")).toBe(false);
  });
});
