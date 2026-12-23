import { describe, expect, it } from "vitest";
import { ABSTAND_SCHENKEL_M, ABSTAND_WINKEL, EINSTIEG, faehrtenForm, MIN_SCHENKEL } from "./faehrten-form";
import { FAEHRTE_LEITFAEDEN } from "./faehrte-leitfaden";
import { abstand, laenge } from "./schema-karte";

const SCHRITT = 0.75;
const PROBEN = Array.from({ length: 40 }, (_, i) => i + 1);

describe("faehrtenForm", () => {
  it.each(FAEHRTE_LEITFAEDEN.map((l) => [l.id, l] as const))("%s: jede Form hält die Vorgaben der Stufe ein", (id, l) => {
    for (const samen of PROBEN) {
      const form = faehrtenForm(id, samen, SCHRITT);
      const schritte = laenge(form.weg) / SCHRITT;
      expect(schritte).toBeGreaterThanOrEqual(l.schritte - 1);
      expect(schritte).toBeLessThan(l.schritte * 1.2);
      expect(form.winkel).toBe(l.winkel);
      if (l.schenkel) expect(form.schenkel).toHaveLength(l.schenkel);
      for (const s of form.schenkel) expect(laenge(s) / SCHRITT).toBeGreaterThanOrEqual(MIN_SCHENKEL - 0.01);

      const winkel = form.ereignisse.filter((e) => e.art === "winkel");
      const gegenstaende = form.ereignisse.filter((e) => e.art === "gegenstand");
      expect(gegenstaende).toHaveLength(l.gegenstaende);
      expect(form.ereignisse.at(-1)).toMatchObject({ art: "gegenstand" });
      expect(gegenstaende.at(-1)!.ab).toBeCloseTo(laenge(form.weg), 0);
      for (const g of gegenstaende) for (const w of winkel) expect(Math.abs(g.ab - w.ab) / SCHRITT).toBeGreaterThanOrEqual(ABSTAND_WINKEL - 1);
    }
  });

  it("IGP 1 und 2: ein Gegenstand auf dem ersten, einer auf dem zweiten Schenkel, einer am Ende", () => {
    for (const samen of PROBEN) {
      expect(faehrtenForm("igp1", samen, SCHRITT).ereignisse.map((e) => e.art)).toEqual(["gegenstand", "winkel", "gegenstand", "winkel", "gegenstand"]);
    }
  });

  it("IGP 3 und IFH: der erste Gegenstand kommt frühestens nach 100 Schritten, bei IGP 3 spätestens auf dem zweiten Schenkel", () => {
    for (const stufe of ["igp3", "ifh1", "ifh2", "ifh3"])
      for (const samen of PROBEN) {
        const { ereignisse } = faehrtenForm(stufe, samen, SCHRITT);
        const erster = ereignisse.findIndex((e) => e.art === "gegenstand");
        expect(ereignisse[erster].ab / SCHRITT).toBeGreaterThanOrEqual(99.9);
        if (stufe === "igp3") expect(erster).toBeLessThanOrEqual(1);
      }
  });

  it("IFH 2 endet mit dem spitzen Winkel; IFH 3 hat zwei spitze und einen Halbkreis mit 30 m Radius", () => {
    for (const samen of PROBEN) {
      const texte = (stufe: string) => faehrtenForm(stufe, samen, SCHRITT).ereignisse.filter((e) => e.art === "winkel").map((e) => e.text);
      expect(texte("ifh2").map((t) => t.startsWith("Spitzer"))).toEqual([false, false, false, false, false, true]);
      expect(texte("ifh3").filter((t) => t.startsWith("Spitzer"))).toHaveLength(2);
      expect(texte("ifh3").filter((t) => t.includes("Halbkreis"))).toHaveLength(1);
      const bogen = faehrtenForm("ifh3", samen, SCHRITT).schenkel.find((s) => s.length > 2)!;
      expect(abstand(bogen[0], bogen.at(-1)!)).toBeCloseTo(60, 0);
    }
  });

  it("kein Schenkel kommt einem anderen zu nah", () => {
    for (const { id } of FAEHRTE_LEITFAEDEN)
      for (const samen of PROBEN.slice(0, 40)) {
        const { schenkel } = faehrtenForm(id, samen, SCHRITT);
        for (let i = 0; i < schenkel.length; i++)
          for (let j = i + 2; j < schenkel.length; j++) for (const a of schenkel[i]) for (const b of schenkel[j]) expect(abstand(a, b)).toBeGreaterThanOrEqual(ABSTAND_SCHENKEL_M - 0.01);
      }
  });

  it("gleicher Startwert, gleiche Form; anderer Startwert, andere Form", () => {
    expect(faehrtenForm("igp3", 5, SCHRITT)).toEqual(faehrtenForm("igp3", 5, SCHRITT));
    expect(faehrtenForm("igp3", 5, SCHRITT).weg).not.toEqual(faehrtenForm("igp3", 6, SCHRITT).weg);
  });

  it("ohne Stufe: kurz, ein Winkel, zwei Gegenstände", () => {
    const form = faehrtenForm(EINSTIEG, 3, SCHRITT);
    expect(form.winkel).toBe(1);
    expect(form.schritte).toBeLessThanOrEqual(170);
    expect(form.ereignisse.filter((e) => e.art === "gegenstand")).toHaveLength(2);
  });
});
