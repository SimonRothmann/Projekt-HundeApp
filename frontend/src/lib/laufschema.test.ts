import { describe, expect, it, vi } from "vitest";
import sprite from "./ansagen.json";
import { baueTonspur, clipLaenge, RATE } from "./ansagen";
import {
  ABLAGE_STUFEN, ablageAufZeit, ablageNeu, istVerdeckt, leseStufe, naechsteStufe, uebungImLaufschema, baueAblauf, LAUFPROGRAMME, laufschemaZu, markeBei, passendeUebung, punktAuf, TAKT, ueberraschung, wegVon, zufallAus,
  type Laufprogramm,
} from "./laufschema";

const programm = (slug: string) => LAUFPROGRAMME.find((p) => p.slug === slug) as Laufprogramm;
const jede = LAUFPROGRAMME.flatMap((p) => p.uebungen.map((u) => [`${p.slug}/${u.id}`, u] as const));

describe("Ansagen", () => {
  it("die Stimme sagt nie ein Hörzeichen", () => {
    for (const [clip, { text }] of Object.entries(sprite.clips)) {
      expect(text, clip).not.toMatch(/\b(sitz|platz|fuß|hier|steh|voraus|bring|hopp|komm|bleib)\b/i);
      expect(text, clip).not.toMatch(/^aus\b/i);
    }
  });

  it("die Clips liegen hintereinander in der Datei, mit Luft dazwischen", () => {
    const clips = Object.values(sprite.clips).sort((a, b) => a.ab - b.ab);
    clips.slice(1).forEach((c, i) => expect(c.ab).toBeGreaterThan(clips[i].ab + clips[i].laenge + 0.1));
  });
});

describe("Laufschemata nach der FCI-PO 2025", () => {
  it.each(jede)("%s beginnt und endet in der Grundstellung bzw. mit dem Ableinen", (_, u) => {
    expect(u.schritte[0].sekunden).toBeGreaterThan(0);
    expect(u.schritte[u.schritte.length - 1].sekunden).toBeGreaterThan(0);
  });

  it("jede Fußarbeit: mindestens 50 Schritte, dann Kehrtwendung und je 10 bis 15 Schritte normal, Lauf, langsam, normal", () => {
    for (const [name, u] of jede.filter(([, u]) => u.id === "leine" || u.id === "frei")) {
      const kehrt = u.schritte.findIndex((s) => s.wende === "kehrt");
      const gerade = u.schritte.slice(0, kehrt).reduce((n, s) => n + (s.schritte ?? 0), 0);
      expect(gerade, name).toBeGreaterThanOrEqual(50);
      const folge = u.schritte.slice(kehrt, kehrt + 4);
      expect(folge.map((s) => s.gang), name).toEqual(["normal", "lauf", "langsam", "normal"]);
      for (const s of folge) expect(s.schritte! >= 10 && s.schritte! <= 15, name).toBe(true);
    }
  });

  it("beim Entfernen vom Hund mindestens 15 Schritte, beim Abrufen aus der Entfernung mindestens 30", () => {
    for (const [name, u] of jede.filter(([, u]) => ["sitz", "ablegen", "steh"].includes(u.id))) {
      const weg = u.schritte.find((s) => s.hundBleibt)!;
      const abrufen = u.schritte.some((s) => s.richter?.includes("rufen"));
      expect(weg.schritte, name).toBeGreaterThanOrEqual(abrufen ? 30 : 15);
      const davor = u.schritte[u.schritte.indexOf(weg) - 1];
      expect(davor.schritte! >= 10 && davor.schritte! <= 15, name).toBe(true);
    }
  });

  it("IGP 3 zeigt Ablegen und Steh aus dem Laufschritt, IGP 1 kein Steh", () => {
    const [p1, p3] = [programm("igp-1"), programm("igp-3")];
    expect(p1.uebungen.some((u) => u.id === "steh")).toBe(false);
    for (const id of ["ablegen", "steh"]) expect(p3.uebungen.find((u) => u.id === id)!.schritte.find((s) => s.hundBleibt)!.gang).toBe("lauf");
  });

  it("nach dem Rufen und Bringen sitzt der Hund bei BH und IGP vor, in der IBGH darf er gleich in die Grundstellung", () => {
    for (const [name, u] of jede.filter(([, u]) => u.schritte.some((s) => s.richter?.includes("rufen") || s.ansage?.includes("abnehmen")))) {
      const letzter = u.schritte[u.schritte.length - 1].text;
      expect(letzter.startsWith("Sitzt er vor dir"), name).toBe(name.startsWith("ibgh"));
      expect(letzter, name).toContain("mit einem Hörzeichen in die Grundstellung");
    }
  });

  it("die zwei Hürdensprünge der IGP 1 sind eine Übung: ein Beginn, gelobt wird erst am Ende", () => {
    const { schritte } = programm("igp-1").uebungen.find((u) => u.id === "huerde")!;
    expect(schritte.filter((s) => s.richter?.includes("beginn"))).toHaveLength(1);
    expect(schritte.filter((s) => s.richter?.includes("rufen"))).toHaveLength(2);
    expect(schritte.filter((s) => s.text.includes("dann kurz loben")).map((s) => schritte.indexOf(s))).toEqual([schritte.length - 1]);
  });

  it("nur die IGP-Freifolge hat zwei Schüsse, etwa 5 Sekunden auseinander", () => {
    for (const p of LAUFPROGRAMME) {
      const ablauf = baueAblauf(p.uebungen, "pruefung", "normal", clipLaenge);
      const schuesse = ablauf.clips.filter((c) => c.clip === "schuss1" || c.clip === "schuss2");
      expect(schuesse, p.slug).toHaveLength(p.slug.startsWith("igp") ? 2 : 0);
      if (schuesse.length) expect(Math.abs(schuesse[1].ab - schuesse[0].ab - 5)).toBeLessThan(1);
    }
  });
});

describe("baueAblauf", () => {
  it.each(LAUFPROGRAMME.map((p) => [p.slug, p] as const))("%s: Schritte lückenlos, Ansagen überlappen nicht", (_, p) => {
    for (const modus of ["ansage", "pruefung"] as const) {
      const { marken, clips, dauer } = baueAblauf(p.uebungen, modus, "normal", clipLaenge);
      marken.slice(1).forEach((m, i) => expect(m.ab).toBeCloseTo(marken[i].bis, 6));
      clips.slice(1).forEach((c, i) => expect(c.ab).toBeGreaterThanOrEqual(clips[i].ab + clipLaenge(clips[i].clip)));
      expect(dauer).toBeGreaterThan(marken[marken.length - 1].bis);
    }
  });

  it("im Gehen endet die Ansage vor dem Schritt, den sie ankündigt", () => {
    const { marken, clips } = baueAblauf([programm("bh").uebungen[0]], "ansage", "normal", clipLaenge);
    const lauf = programm("bh").uebungen[0].schritte.findIndex((s) => s.gang === "lauf");
    const ansage = clips.find((c) => c.clip === "lauf")!;
    expect(ansage.ab + clipLaenge("lauf")).toBeLessThanOrEqual(marken[lauf].ab);
    expect(ansage.ab).toBeGreaterThan(marken[lauf].ab - 3);
  });

  it("wie in der Prüfung: keine Ansage von Wendung, Tempo und Halt", () => {
    const { clips } = baueAblauf(programm("igp-2").uebungen, "pruefung", "normal", clipLaenge);
    const gesagt = new Set(clips.map((c) => c.clip));
    for (const c of ["kehrt", "lauf", "langsam", "normal", "halt", "rechts", "links", "u-hinsetzen"] as const) expect(gesagt.has(c)).toBe(false);
    expect(gesagt.has("beginn") && gesagt.has("zum-hund") && gesagt.has("rufen")).toBe(true);
  });

  it("das Tempo verkürzt nur das Gehen", () => {
    const u = [programm("bh").uebungen[0]];
    const [ruhig, zuegig] = (["ruhig", "zuegig"] as const).map((t) => baueAblauf(u, "ansage", t, clipLaenge));
    expect(ruhig.dauer).toBeGreaterThan(zuegig.dauer);
    expect(ruhig.takte).toHaveLength(zuegig.takte.length);
  });

  it("markeBei findet den laufenden Schritt und bleibt am Ende auf dem letzten", () => {
    const ablauf = baueAblauf(programm("bh").uebungen, "ansage", "normal", clipLaenge);
    expect(markeBei(ablauf, 0)).toBe(ablauf.marken[0]);
    expect(markeBei(ablauf, ablauf.marken[3].ab + 0.1)).toBe(ablauf.marken[3]);
    expect(markeBei(ablauf, 9999)).toBe(ablauf.marken[ablauf.marken.length - 1]);
  });
});

describe("freie Übungen", () => {
  it("die Überraschung dauert etwa so lange wie gewünscht, wechselt ab und bleibt auf dem Feld", () => {
    for (let samen = 1; samen <= 40; samen++) {
      const u = ueberraschung(3, zufallAus(samen));
      const { dauer } = baueAblauf([u], "ansage", "normal", clipLaenge);
      expect(dauer).toBeGreaterThan(170);
      expect(dauer).toBeLessThan(230);
      for (const [x, y] of wegVon(u).flatMap((w) => w.punkte)) {
        // Der Bogen der Kehrtwendung verschiebt den gezeichneten Weg ein wenig gegenüber der Rechnung.
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(45);
      }
      u.schritte.slice(1).forEach((s, i) => expect(s.text === u.schritte[i].text && s.wende === undefined).toBe(false));
    }
  });

  it("die Ablage sagt die Minuten auf die Sekunde an", () => {
    const { clips, marken } = baueAblauf([ablageAufZeit(5, true, zufallAus(7))], "ansage", "normal", clipLaenge);
    const start = marken[1].ab;
    expect(clips.find((c) => c.clip === "m1")!.ab - start).toBeCloseTo(60, 6);
    expect(clips.find((c) => c.clip === "m4")!.ab - start).toBeCloseTo(240, 6);
    expect(clips.find((c) => c.clip === "noch30")!.ab - start).toBeCloseTo(270, 6);
    expect(clips.find((c) => c.clip === "zum-hund")!.ab - start).toBeCloseTo(300, 6);
    expect(clips.some((c) => c.clip.startsWith("abl-"))).toBe(true);
    expect(baueAblauf([ablageAufZeit(5, false, zufallAus(7))], "ansage", "normal", clipLaenge).clips.some((c) => c.clip.startsWith("abl-"))).toBe(false);
  });
});

describe("Weg", () => {
  it("nach Hin- und Rückweg liegt der Halt der BH neben dem Start", () => {
    const weg = wegVon(programm("bh").uebungen[0]);
    const halt = programm("bh").uebungen[0].schritte.findIndex((s) => s.text.startsWith("Halt"));
    const [x, y] = weg[halt].punkte[0];
    expect(Math.abs(x)).toBeLessThan(6);
    expect(Math.abs(y)).toBeLessThan(6);
  });

  it("punktAuf liefert Anfang, Mitte und Ende", () => {
    const punkte = [[0, 0], [10, 0], [10, 10]] as [number, number][];
    expect(punktAuf(punkte, 0)).toEqual([0, 0]);
    expect(punktAuf(punkte, 0.5)).toEqual([10, 0]);
    expect(punktAuf(punkte, 1)).toEqual([10, 10]);
    expect(punktAuf([[3, 4]], 0.3)).toEqual([3, 4]);
  });
});

describe("Zuordnung", () => {
  it("findet das Laufschema zur Prüfungsordnung des Katalogs", () => {
    expect(laufschemaZu("BH")?.slug).toBe("bh");
    expect(laufschemaZu("IBGH2")?.slug).toBe("ibgh-2");
    expect(laufschemaZu("FCI-IGP 3")?.slug).toBe("igp-3");
    expect(laufschemaZu("FCI-UPr 1")?.slug).toBe("igp-1");
    for (const ohne of ["IGP 1 - Fährte", "FCI-FPr 1", "FCI-IGP FH", "Agility 1 (A1)", null, undefined]) expect(laufschemaZu(ohne)).toBeUndefined();
  });

  it("nimmt den Namen, den der Katalog des Hundes führt", () => {
    const sitz = programm("bh").uebungen.find((u) => u.id === "sitz")!;
    expect(passendeUebung(sitz, [{ name: "Freifolge" }, { name: "Sitzübung" }])?.name).toBe("Sitzübung");
    expect(passendeUebung(sitz, [{ name: "Slalom" }])).toBeUndefined();
  });

  it("findet zur Katalog-Übung die Ansage aus der eigenen Prüfung, das Ziel vor der Sportart", () => {
    expect(uebungImLaufschema("Freifolge", ["IGP 3", "BH"])).toBe(programm("igp-3").uebungen[0]);
    expect(uebungImLaufschema("Sitzübung", ["BH"])?.id).toBe("sitz");
    // THS hat auch eine Freifolge, aber ein anderes Schema: lieber keine Ansage als eine falsche.
    expect(uebungImLaufschema("Freifolge", ["THS", null])).toBeUndefined();
  });
});

describe("baueTonspur", () => {
  it("setzt Clip und Takt an die richtige Stelle einer gültigen WAV-Datei", () => {
    const ansagen = new Float32Array(Math.ceil(RATE * 120)).fill(0.5);
    const puffer = baueTonspur({ marken: [], clips: [{ clip: "halt", ab: 1 }], takte: [0.2], dauer: 3 }, ansagen, true);
    const werte = new Int16Array(puffer, 44);
    expect(new TextDecoder().decode(puffer.slice(0, 4))).toBe("RIFF");
    expect(new DataView(puffer).getUint32(24, true)).toBe(RATE);
    expect(werte).toHaveLength(3 * RATE);
    expect(werte.slice(0, RATE * 0.2).every((w) => w === 0)).toBe(true);
    expect(werte.slice(RATE * 0.2, RATE * 0.23).some((w) => w !== 0)).toBe(true);
    expect(werte[RATE]).toBeCloseTo(0.5 * 32767, -1);
    expect(werte[Math.round(RATE * (1 + clipLaenge("halt"))) + 2]).toBe(0);
  });

  it("ohne Takt bleibt nur die Stimme", () => {
    const puffer = baueTonspur({ marken: [], clips: [], takte: [0.2], dauer: 1 }, new Float32Array(1), false);
    expect(new Int16Array(puffer, 44).every((w) => w === 0)).toBe(true);
    expect(TAKT.lauf).toBeGreaterThan(TAKT.normal);
  });
});

describe("Ablage in Stufen", () => {
  it("ändert je Stufe genau eine Sache", () => {
    ABLAGE_STUFEN.slice(1).forEach((s, i) => {
      const anders = (Object.keys(s) as (keyof typeof s)[]).filter((k) => s[k] !== ABLAGE_STUFEN[i][k]);
      expect(anders).toEqual([ablageNeu(i + 2)]);
    });
    expect(ablageNeu(1)).toBeNull();
  });

  it("erreicht die Abstände der Prüfungen und nennt sie im Ablauf", () => {
    for (const p of LAUFPROGRAMME) {
      const meter = Number(/(\d+) Meter/.exec(p.ablage)![1]);
      expect(ABLAGE_STUFEN.some((s) => s.abstand === meter && (s.sicht || p.ablage.includes("außer Sicht")))).toBe(true);
    }
    for (const s of ABLAGE_STUFEN) {
      const [los] = ablageAufZeit(s.minuten, false, zufallAus(1), s).schritte;
      expect(los.text).toContain(`${s.abstand} Meter`);
      expect(los.text.includes("außer Sicht")).toBe(!s.sicht);
    }
  });

  it("geht nach der Antwort eine Stufe weiter oder zurück und bleibt in den Grenzen", () => {
    expect(naechsteStufe(3, true)).toBe(4);
    expect(naechsteStufe(3, false)).toBe(2);
    expect(naechsteStufe(1, false)).toBe(1);
    expect(naechsteStufe(ABLAGE_STUFEN.length, true)).toBe(ABLAGE_STUFEN.length);
  });

  it("fängt fehlenden und kaputten Gerätespeicher ab", () => {
    expect(leseStufe()).toBe(1);
    for (const [wert, erwartet] of [["4", 4], ["0", 1], ["11", 1], ["2.5", 1], ["x", 1]] as const) {
      vi.stubGlobal("window", { localStorage: { getItem: () => wert } });
      expect(leseStufe()).toBe(erwartet);
    }
    vi.unstubAllGlobals();
  });
});

describe("Aus dem Kopf", () => {
  it("verdeckt nur, was noch kommt und nicht aufgedeckt ist", () => {
    const auf = new Set([4]);
    expect([1, 2, 3, 4, 5].map((i) => istVerdeckt(i, 2, auf))).toEqual([false, false, true, false, true]);
  });
});
