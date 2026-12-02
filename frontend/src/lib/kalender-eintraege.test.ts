import { describe, expect, it } from "vitest";
import {
  eintragTitel,
  kalenderTerminAusEintrag,
  kannAntwortenAufEintrag,
  kannEintragInKalender,
  nachMonaten,
  uhrzeitInVereinszeit,
  vereinszeitZuIso,
} from "./kalender-eintraege";
import { erzeugeIcs } from "./kalender";
import type { KalenderEintrag } from "./types";

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k) => String(werte?.[k] ?? ""));

const eintrag = (teil: Partial<KalenderEintrag>): KalenderEintrag => ({
  art: "vereinstermin", id: "e1", titel: "Fest", date: "2026-12-05", startsAt: "2026-12-05T13:00:00.000Z", durationMinutes: 120,
  ganztags: false, ort: null, notiz: null, abgesagt: false, groupId: null, groupName: null, myResponse: null,
  zusagen: null, absagen: null, kannVerwalten: false, kannAntworten: true, ordnungen: null, meldeschluss: null, ...teil,
});

describe("nachMonaten", () => {
  it("gliedert in der Reihenfolge des Servers nach Monat", () => {
    const liste = [eintrag({ id: "a", date: "2026-12-05" }), eintrag({ id: "b", date: "2026-12-20" }), eintrag({ id: "c", date: "2027-01-02" })];
    const gruppen = nachMonaten(liste);
    expect(gruppen.map((g) => g.monat)).toEqual(["2026-12", "2027-01"]);
    expect(gruppen[0].eintraege.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("liefert für eine leere Liste nichts", () => {
    expect(nachMonaten([])).toEqual([]);
  });
});

describe("vereinszeitZuIso", () => {
  it("rechnet die Winterzeit (UTC+1)", () => {
    expect(vereinszeitZuIso("2026-12-05", "19:00")).toBe("2026-12-05T18:00:00.000Z");
  });

  it("rechnet die Sommerzeit (UTC+2)", () => {
    expect(vereinszeitZuIso("2026-07-04", "19:00")).toBe("2026-07-04T17:00:00.000Z");
  });

  it("trifft Stunden kurz nach der Umstellung", () => {
    // Sommerzeit beginnt am 28.3.2027 um 2 Uhr; 3:30 ist schon UTC+2.
    expect(vereinszeitZuIso("2027-03-28", "03:30")).toBe("2027-03-28T01:30:00.000Z");
    expect(vereinszeitZuIso("2027-03-27", "23:30")).toBe("2027-03-27T22:30:00.000Z");
  });

  it("ist die Umkehr von uhrzeitInVereinszeit", () => {
    expect(uhrzeitInVereinszeit(vereinszeitZuIso("2026-12-05", "19:15"))).toBe("19:15");
    expect(uhrzeitInVereinszeit(vereinszeitZuIso("2026-07-04", "00:05"))).toBe("00:05");
  });
});

describe("kannAntwortenAufEintrag / kannEintragInKalender", () => {
  const jetzt = new Date("2026-12-01T12:00:00Z").getTime();

  it("Antworten: nur Gruppen- und Vereinstermine, geplant und künftig", () => {
    expect(kannAntwortenAufEintrag(eintrag({}), jetzt)).toBe(true);
    expect(kannAntwortenAufEintrag(eintrag({ art: "gruppentermin" }), jetzt)).toBe(true);
    expect(kannAntwortenAufEintrag(eintrag({ art: "gruppentermin", kannAntworten: false }), jetzt)).toBe(false);
    expect(kannAntwortenAufEintrag(eintrag({ abgesagt: true }), jetzt)).toBe(false);
    expect(kannAntwortenAufEintrag(eintrag({ startsAt: "2026-11-30T10:00:00Z" }), jetzt)).toBe(false);
    expect(kannAntwortenAufEintrag(eintrag({ art: "pruefung" }), jetzt)).toBe(false);
    // Arbeitseinsatz: ohne Vorschau sagt der Server kannAntworten=false; mit ihr bis zum Ende seines Tages.
    const einsatz = eintrag({ art: "arbeitseinsatz", startsAt: null, ganztags: true, date: "2026-12-01" });
    expect(kannAntwortenAufEintrag({ ...einsatz, kannAntworten: false }, jetzt)).toBe(false);
    expect(kannAntwortenAufEintrag(einsatz, jetzt)).toBe(true);
    expect(kannAntwortenAufEintrag({ ...einsatz, date: "2026-11-30" }, jetzt)).toBe(false);
    expect(kannAntwortenAufEintrag({ ...einsatz, abgesagt: true }, jetzt)).toBe(false);
  });

  it("Kalender: ganztägige Einträge bis zum Ende ihres Tages, abgesagte nie", () => {
    const ganz = eintrag({ art: "arbeitseinsatz", startsAt: null, ganztags: true, date: "2026-12-01" });
    expect(kannEintragInKalender(ganz, jetzt)).toBe(true);
    expect(kannEintragInKalender({ ...ganz, date: "2026-11-30" }, jetzt)).toBe(false);
    expect(kannEintragInKalender({ ...ganz, abgesagt: true }, jetzt)).toBe(false);
    expect(kannEintragInKalender(eintrag({ startsAt: "2026-11-30T10:00:00Z" }), jetzt)).toBe(false);
  });
});

describe("eintragTitel", () => {
  it("benennt den Prüfungstag mit seinen Ordnungen", () => {
    const p = eintrag({ art: "pruefung", titel: null, ordnungen: [{ id: "1", name: "BH" }, { id: "2", name: "IBGH 1" }] });
    expect(eintragTitel(t, p, "de")).toBe("Prüfungstag: BH, IBGH 1");
    expect(eintragTitel(t, { ...p, ordnungen: [] }, "de")).toBe("Prüfungstag");
  });

  it("nimmt sonst den Titel", () => {
    expect(eintragTitel(t, eintrag({ titel: "Sommerfest" }), "de")).toBe("Sommerfest");
  });
});

describe("kalenderTerminAusEintrag", () => {
  it("hält die Kennung des Gruppentermins und macht die übrigen eindeutig je Art", () => {
    expect(kalenderTerminAusEintrag(t, eintrag({ art: "gruppentermin", id: "g1", groupName: "Welpen" }), "de").id).toBe("g1");
    expect(kalenderTerminAusEintrag(t, eintrag({ art: "vereinstermin", id: "x" }), "de").id).toBe("vereinstermin-x");
    expect(kalenderTerminAusEintrag(t, eintrag({ art: "pruefung", id: "x" }), "de").id).toBe("pruefung-x");
  });

  it("macht aus einem Eintrag ohne Uhrzeit einen ganztägigen Termin", () => {
    const e = eintrag({ art: "arbeitseinsatz", id: "w", titel: "Zaun", startsAt: null, ganztags: true, date: "2026-12-05" });
    const ics = erzeugeIcs(kalenderTerminAusEintrag(t, e, "de"), new Date("2026-12-01T00:00:00Z"));
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205");
    expect(ics).toContain("UID:arbeitseinsatz-w@dogity");
  });

  it("enthält keine Personendaten, nur Titel, Ort und Notiz", () => {
    const e = eintrag({ ort: "Vereinsheim", notiz: "Bitte pünktlich", zusagen: 12, absagen: 3 });
    const termin = kalenderTerminAusEintrag(t, e, "de");
    expect(Object.keys(termin)).not.toContain("zusagen");
    expect(termin.ort).toBe("Vereinsheim");
    expect(termin.beschreibung).toContain("Bitte pünktlich");
  });
});
