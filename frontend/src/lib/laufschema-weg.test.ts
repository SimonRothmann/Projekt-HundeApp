import { describe, expect, it } from "vitest";
import { LAUFPROGRAMME, ueberraschung, zufallAus, type LaufUebung, type Punkt } from "./laufschema";
import { ANFANG, laufe, laufweg, lohntKarte, springeZu, type LaufStand } from "./laufschema-weg";
import { abstand, aufKarte, folgeWeg, laenge, platzbedarf, stelleAuf, stelleVon, vomPlatz, type Spur } from "./schema-karte";
import { haversineMeters } from "./geo";

const uebung = (slug: string, id: string) => LAUFPROGRAMME.find((p) => p.slug === slug)!.uebungen.find((u) => u.id === id)!;

/** Läuft den Weg mit 1,2 m/s ab, einmal je Sekunde eine Messung mit wanderndem Fehler von einigen Metern. */
function simuliere(u: LaufUebung, samen: number, streuung: number) {
  const l = laufweg(u, 0.75);
  const zufall = zufallAus(samen);
  const normal = () => Math.sqrt(-2 * Math.log(1 - zufall())) * Math.cos(2 * Math.PI * zufall());
  let stand: LaufStand = ANFANG;
  let fehler: Punkt = [normal() * streuung, normal() * streuung];
  const abweichung: number[] = [];
  l.etappen.forEach((e, i) => {
    if (!e.gang) {
      // Gestanden: Die Haltezeit läuft ab. Am letzten Schritt ist Schluss.
      if (stand.schritt === i && i < l.etappen.length - 1) stand = springeZu(stand, i + 1, l);
      return;
    }
    for (let m = e.ab; m < e.bis; m += 1.2) {
      fehler = [fehler[0] * 0.9 + normal() * streuung * 0.43, fehler[1] * 0.9 + normal() * streuung * 0.43];
      const p = stelleAuf(l.weg, m);
      stand = laufe(stand, [p[0] + fehler[0], p[1] + fehler[1]], l);
      abweichung.push(Math.abs(stand.stelle - m));
    }
  });
  return { stand, l, abweichung: abweichung.sort((a, b) => a - b) };
}

describe("aufKarte und vomPlatz", () => {
  it("legt das Schema an seinen Platz und findet zurück", () => {
    const platz = { latitude: 48.5, longitude: 9.1, winkel: 90 };
    const [start, vorn, rechts] = ([[0, 0], [100, 0], [0, 50]] as Punkt[]).map((p) => aufKarte(p, platz));
    expect(start).toMatchObject({ latitude: 48.5, longitude: 9.1 });
    // 90 Grad = nach Osten; rechts davon ist Süden.
    expect(vorn.longitude).toBeGreaterThan(9.1);
    expect(vorn.latitude).toBeCloseTo(48.5, 6);
    expect(rechts.latitude).toBeLessThan(48.5);
    expect(haversineMeters(start, vorn)).toBeCloseTo(100, 0);
    expect(haversineMeters(start, rechts)).toBeCloseTo(50, 0);
    for (const winkel of [0, 37, 200]) {
      const [x, y] = vomPlatz(aufKarte([12, -7], { ...platz, winkel }), { ...platz, winkel });
      expect(x).toBeCloseTo(12, 5);
      expect(y).toBeCloseTo(-7, 5);
    }
  });
});

describe("folgeWeg", () => {
  const fortschritt = (weg: Punkt[], orte: Punkt[]) =>
    stelleVon(orte.reduce<Spur | null>((spur, ort, i) => folgeWeg(weg, spur, 0, i ? abstand(orte[i - 1], ort) : 0, ort), null)!);
  const hinUndZurueck: Punkt[] = [[0, 0], [40, 0], [40, 3], [0, 3]];
  it("verwechselt Hin- und Rückweg nicht, auch wenn sie 3 m nebeneinander liegen", () => {
    const orte = Array.from({ length: 34 }, (_, i): Punkt => {
      const p = stelleAuf(hinUndZurueck, i * 2);
      return [p[0], p[1] + (i % 2 ? 2 : -2)];
    });
    expect(Math.abs(fortschritt(hinUndZurueck, orte) - 66)).toBeLessThan(6);
    expect(Math.abs(fortschritt(hinUndZurueck, orte.slice(0, 11)) - 20)).toBeLessThan(6);
  });
  it("bleibt beim Stehen stehen und endet am Ziel", () => {
    // Das GPS zappelt auf der Stelle: höchstens sein eigener Fehler (5 m), und es wird mit der Zeit nicht mehr.
    const zappeln = (n: number) => fortschritt(hinUndZurueck, Array.from({ length: n }, (_, i): Punkt => [i % 2, i % 3]));
    expect(zappeln(30)).toBeLessThanOrEqual(5);
    expect(zappeln(120)).toBeLessThanOrEqual(5);
    expect(fortschritt([[0, 0], [10, 0]], Array.from({ length: 20 }, (_, i): Punkt => [i, 0]))).toBe(10);
  });
});

describe("laufweg", () => {
  it("rechnet Schritte in Meter um, Laufschritt länger und langsamen Schritt kürzer", () => {
    const { etappen, weg } = laufweg(uebung("bh", "leine"), 0.75);
    const stueck = (gang: string) => etappen.find((e) => e.gang === gang)!;
    expect(laenge(etappen[1].punkte)).toBeCloseTo(37.5, 5);
    expect(laenge(stueck("lauf").punkte)).toBeCloseTo(12.15, 2);
    expect(laenge(stueck("langsam").punkte)).toBeCloseTo(6.3, 2);
    expect(etappen[etappen.length - 1].bis).toBeCloseTo(laenge(weg), 5);
    expect(platzbedarf(weg)[0]).toBeLessThanOrEqual(50);
  });
  it("bietet die Karte nur an, wo wirklich gelaufen wird", () => {
    const ids = (slug: string) => LAUFPROGRAMME.find((p) => p.slug === slug)!.uebungen.filter(lohntKarte).map((u) => u.id);
    expect(ids("bh")).toEqual(["leine", "sitz", "ablegen"]);
    expect(ids("igp-1")).not.toContain("huerde");
    expect(lohntKarte(ueberraschung(1, zufallAus(3)))).toBe(true);
  });
});

describe("laufe", () => {
  it("weiß auch bei ungenauem GPS auf ein paar Meter, wo man ist, und kommt am Ende an", () => {
    const neunzigProzent: number[] = [];
    for (const programm of LAUFPROGRAMME)
      for (const u of programm.uebungen.filter(lohntKarte))
        for (let samen = 1; samen <= 15; samen++) {
          const { stand, l, abweichung } = simuliere(u, samen, 2.5);
          expect(l.etappen[l.etappen.length - 1].bis - stand.stelle, `${programm.slug} ${u.id} ${samen}`).toBeLessThan(12);
          neunzigProzent.push(abweichung[Math.floor(abweichung.length * 0.9)]);
        }
    // Je Lauf der Fehler, unter dem neun von zehn Messungen bleiben: im Mittel keine 5 m.
    expect(neunzigProzent.reduce((a, b) => a + b, 0) / neunzigProzent.length).toBeLessThan(5);
  });
  it("wartet am Halt und geht erst mit einem deutlichen Schritt weiter", () => {
    const l = laufweg(uebung("bh", "leine"), 0.75);
    const steht = laufe(ANFANG, [0, 0], l);
    expect(laufe(steht, [2, 1], l).schritt).toBe(0);
    expect(laufe(steht, [6, 0], l).schritt).toBe(1);
  });
});
