import { describe, expect, it } from "vitest";
import { aufstieg, ausSpeicher, entwurfAusVierkampf, gelaendeSekunden, laufzeit, leereEingaben, rechne, streckenlaenge, stufeZu, type Eingaben } from "./vierkampf";

function eingaben(teil: Partial<Eingaben> = {}, zeiten: [string, string, string] = ["14,20", "13.05", "15,4"]): Eingaben {
  const [huerden, slalom, hindernis] = zeiten;
  return { ...leereEingaben(), gehorsam: "52,5", zeiten: { huerden, slalom, hindernis }, ...teil };
}

describe("Eingaben lesen", () => {
  it("liest Laufzeiten mit Komma und Punkt auf Hundertstel", () => {
    expect(laufzeit("14,25")).toBe(14.25);
    expect(laufzeit("14.2")).toBe(14.2);
    expect(laufzeit(" ")).toBeNull();
    for (const falsch of ["0", "14,255", "abc", "-3", "1.2.3"]) expect(laufzeit(falsch)).toBeNaN();
  });

  it("liest die Geländezeit in ganzen Sekunden und die Länge", () => {
    expect(gelaendeSekunden("4:30")).toBe(270);
    expect(gelaendeSekunden("270")).toBe(270);
    expect(gelaendeSekunden("4:75")).toBeNaN();
    expect(gelaendeSekunden("4,5")).toBeNaN();
    expect(streckenlaenge("")).toBe(1000);
    expect(streckenlaenge("900")).toBe(900);
    expect(streckenlaenge("9")).toBeNaN();
  });
});

describe("rechne", () => {
  it("rechnet Gehorsam plus Ausgangspunkte minus Zeiten und Fehler", () => {
    const e = eingaben({ fehler: { huerden: { abgeworfen: 1, unterlaufen: 1 }, slalom: { tor: 1 }, hindernis: { abgeworfen: 1 } } });
    // 250 + 52,5 - 42,65 - (6 + 4 + 1)
    expect(rechne("vk1", e)).toMatchObject({ punkte: 248.85, fehlerSumme: 11, fehlt: [], ohneBewertung: false });
    expect(rechne("vk2", e).punkte).toBe(253.85);
    expect(rechne("vk3", e).punkte).toBe(263.85);
  });

  it("zieht beim S-VK den auf 1000 m umgerechneten Lauf ab und rundet kaufmännisch", () => {
    const e = eingaben({ gelaende: "4:30" });
    // 340 - 42,65 - 27
    expect(rechne("s-vk", e)).toMatchObject({ punkte: 270.35, gehorsam: null, fehlt: [] });
    // 270 s auf 900 m sind 300 s auf 1000 m
    expect(rechne("s-vk", { ...e, laenge: "900" }).punkte).toBe(267.35);
    // 100 s auf 1100 m: 9,0909...
    expect(rechne("s-vk", { ...e, gelaende: "100", laenge: "1100" }).punkte).toBe(288.26);
  });

  it("sagt, was noch fehlt, und lässt Unlesbares weg", () => {
    const e = eingaben({ gehorsam: "61" }, ["14", "x", ""]);
    expect(rechne("vk1", e)).toMatchObject({ punkte: 236, gehorsam: null, fehlt: ["Gehorsam", "Slalomlauf", "Hindernislauf"], begonnen: true });
    expect(rechne("vk1", leereEingaben()).begonnen).toBe(false);
  });

  it("vergibt Ohne Bewertung nur, wenn beides zutrifft", () => {
    const fehler = (tore: number) => ({ huerden: { wende: 1 }, slalom: { tor: tore }, hindernis: {} });
    expect(rechne("vk1", eingaben({ gehorsam: "41,5", fehler: fehler(3) })).ohneBewertung).toBe(true);
    expect(rechne("vk1", eingaben({ gehorsam: "42", fehler: fehler(3) })).ohneBewertung).toBe(false);
    expect(rechne("vk1", eingaben({ gehorsam: "41,5", fehler: fehler(2) })).ohneBewertung).toBe(false);
  });
});

describe("aufstieg", () => {
  const stand = (e: Eingaben) => rechne("vk1", e);

  it("nennt den Abstand in Gehorsam und Gesamtpunkten", () => {
    // 250 + 46 - 55,3 = 240,7; Aktive weiblich 245
    expect(aufstieg("vk1", stand(eingaben({ gehorsam: "46" }, ["20", "20", "15,3"])), "aktive", "w")).toEqual({
      ziel: "VK2",
      schwelle: 245,
      gehorsamFehlt: 2,
      punkteFehlen: 4.3,
      rest: null,
    });
    expect(aufstieg("vk1", stand(eingaben()), "senioren", "m")).toMatchObject({ gehorsamFehlt: 0, punkteFehlen: 0 });
  });

  it("nennt vor dem letzten Lauf, was noch drin ist", () => {
    // 250 + 52,5 - 30 = 272,5; Aktive männlich 250
    expect(aufstieg("vk1", stand(eingaben({}, ["15", "15", ""])), "aktive", "m")).toMatchObject({ punkteFehlen: null, rest: 22.5 });
  });

  it("rechnet ohne Gehorsam keinen Abstand", () => {
    expect(aufstieg("vk1", stand(eingaben({ gehorsam: "" })), "jugend", "w")).toMatchObject({ gehorsamFehlt: null, punkteFehlen: null, rest: null });
  });

  it("kennt die Werte für den VK3 und behauptet bei VK3 und S-VK nichts", () => {
    expect(aufstieg("vk2", rechne("vk2", eingaben()), "senioren", "w")?.schwelle).toBe(245);
    expect(aufstieg("vk3", rechne("vk3", eingaben()), "aktive", "w")).toBeNull();
    expect(aufstieg("s-vk", rechne("s-vk", eingaben()), "aktive", "w")).toBeNull();
    expect(aufstieg("vk1", stand(eingaben()), "", "w")).toBeNull();
  });
});

describe("Entwurf und Speicher", () => {
  const t = (s: string, werte: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(werte[k]));

  it("füllt das Eintragen-Fenster mit den Läufen", () => {
    const katalog = [{ id: "h", name: "Hürdenlauf", nameEn: null }] as never;
    const entwurf = entwurfAusVierkampf(t, "de", "vk1", eingaben({}, ["14,2", "", "15"]), katalog);
    expect(entwurf.zeilen.map((z) => [z.exerciseId, z.name, z.notes])).toEqual([
      ["h", "Hürdenlauf", "14,20 s, Fehlerpunkte: 0"],
      [null, "Hindernislauf", "15,00 s, Fehlerpunkte: 0"],
    ]);
    expect(entwurf.notiz).toBe("Vierkampf-Rechner VK1: Zwischenstand 273,30 Punkte, Gehorsam 52,5 von 60");
  });

  it("behält den Stand nur am selben Tag und verträgt Unsinn", () => {
    const e = eingaben({ altersklasse: "aktive", wertung: "m", fehler: { huerden: { fehlstart: 5 }, slalom: {}, hindernis: {} } });
    const text = JSON.stringify({ tag: "2026-12-23", stufe: "vk2", eingaben: e });
    const heute = ausSpeicher(text, "2026-12-23");
    expect(heute.stufe).toBe("vk2");
    expect(heute.eingaben.zeiten.huerden).toBe("14,20");
    expect(heute.eingaben.fehler.huerden.fehlstart).toBe(1);
    expect(ausSpeicher(text, "2026-12-24").eingaben).toEqual({ ...leereEingaben(), altersklasse: "aktive", wertung: "m" });
    for (const unsinn of [null, "", "{", "[]", '{"eingaben":5}']) expect(ausSpeicher(unsinn, "2026-12-23").eingaben).toEqual(leereEingaben());
  });

  it("erkennt die Ordnungen", () => {
    expect(stufeZu("VDH-S-VK")).toBe("s-vk");
    expect(stufeZu("BH")).toBeUndefined();
  });
});
