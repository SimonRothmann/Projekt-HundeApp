import { describe, expect, it } from "vitest";
import { SERIE_STANDARD_WOCHEN, serieStandardEnde, serienAenderung, vereinszeitUhr, wochentagVon } from "./termin-serie";

describe("serieStandardEnde", () => {
  it("liegt zwölf Wochen nach dem Beginn", () => {
    expect(SERIE_STANDARD_WOCHEN).toBe(12);
    expect(serieStandardEnde("2026-10-06")).toBe("2026-12-29");
  });

  it("rechnet über Monats- und Jahreswechsel", () => {
    expect(serieStandardEnde("2026-11-10")).toBe("2027-02-02");
  });

  it("rechnet über die Zeitumstellung, ohne einen Tag zu verschieben", () => {
    expect(serieStandardEnde("2026-10-20")).toBe("2027-01-12");
    expect(serieStandardEnde("2027-03-01")).toBe("2027-05-24");
  });

  it("lässt ungültige Eingaben unverändert", () => {
    expect(serieStandardEnde("")).toBe("");
    expect(serieStandardEnde("morgen")).toBe("morgen");
  });
});

describe("wochentagVon", () => {
  it("zählt wie Date.getDay (0 = Sonntag)", () => {
    expect(wochentagVon("2026-10-04")).toBe(0);
    expect(wochentagVon("2026-10-05")).toBe(1);
    expect(wochentagVon("2026-10-06")).toBe(2);
    expect(wochentagVon("2026-10-10")).toBe(6);
  });

  it("liefert null, wenn es kein Datum ist", () => {
    expect(wochentagVon("")).toBeNull();
    expect(wochentagVon("06.10.2026")).toBeNull();
  });
});

describe("serienAenderung", () => {
  const alt = { time: "18:00", durationMinutes: 60, location: "Platz" };

  it("liefert nur, was sich geändert hat", () => {
    expect(serienAenderung(alt, { ...alt, time: "18:30" })).toEqual({ startTime: "18:30" });
    expect(serienAenderung(alt, { ...alt, durationMinutes: 90 })).toEqual({ durationMinutes: 90 });
    expect(serienAenderung(alt, { ...alt, time: "19:00", location: " Wald " })).toEqual({ startTime: "19:00", location: "Wald" });
  });

  it("meldet einen geleerten Ort als leeren Text (= Ort entfernen)", () => {
    expect(serienAenderung(alt, { ...alt, location: "  " })).toEqual({ location: "" });
  });

  it("ist null, wenn nichts geändert ist - auch bei Leerzeichen um den Ort", () => {
    expect(serienAenderung(alt, { ...alt, location: " Platz " })).toBeNull();
    expect(serienAenderung(alt, alt)).toBeNull();
  });
});

describe("vereinszeitUhr", () => {
  it("liefert eine Uhrzeit HH:mm und lässt ungültige Eingaben unverändert", () => {
    expect(vereinszeitUhr("2027-01-15", "18:30")).toMatch(/^\d{2}:\d{2}$/);
    expect(vereinszeitUhr("", "")).toBe("");
  });
});
