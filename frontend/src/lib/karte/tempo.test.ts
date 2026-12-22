import { describe, expect, it } from "vitest";
import { segmentTempi, tempoDaten, tempoStufe, ueblichesTempo, TEMPO_STUFEN } from "./tempo";

/** Punkt nach `meter` Metern auf dem Meridian. */
const p = (sekunde: number, meter: number, afterGap?: boolean) => ({
  latitude: 50 + meter / 111_195,
  longitude: 8,
  timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, sekunde)).toISOString(),
  afterGap,
});
const t = (text: string, werte?: Record<string, string | number>) => text.replace("{n}", String(werte?.n));

describe("segmentTempi", () => {
  it("glättet Rauschen über das Zeitfenster", () => {
    // Abwechselnd 1 und 3 m je 2 s: roh 0,5 und 1,5 m/s.
    const meter = [0, 1, 4, 5, 8, 9, 12, 13, 16, 17, 20];
    const tempi = segmentTempi(meter.map((m, i) => p(i * 2, m)));
    for (const v of tempi.slice(2, -2)) expect(tempoStufe(v!, 1)).toBe("gleich");
  });

  it("lässt Lücken aus und mischt nicht darüber hinweg", () => {
    const tempi = segmentTempi([p(0, 0), p(2, 2), p(4, 500, true), p(6, 501)]);
    expect(tempi[0]).toBeCloseTo(1);
    expect(tempi[1]).toBeNull();
    expect(tempi[2]).toBeCloseTo(0.5);
  });

  it("kommt mit gleichen Zeitstempeln und einem Punkt zurecht", () => {
    expect(segmentTempi([p(0, 0), p(0, 2)])).toStrictEqual([null]);
    expect(segmentTempi([p(0, 0)])).toStrictEqual([]);
  });
});

describe("Einstufung", () => {
  it("nimmt den Median ohne Halte", () => {
    expect(ueblichesTempo([0.05, 0.05, 0.05, 0.8, 1, 1.2, null])).toBe(1);
    expect(ueblichesTempo([0.05, null])).toBeNull();
  });

  it("trennt bei 70 und 130 %", () => {
    expect([0.69, 0.7, 1.3, 1.31].map((v) => tempoStufe(v, 1))).toStrictEqual(["langsamer", "gleich", "gleich", "schneller"]);
  });

  it("färbt einen Halt als langsamer und schreibt km/h dazu", () => {
    const daten = tempoDaten([p(0, 0), p(20, 20), p(80, 22), p(100, 42)], t, "de-DE");
    expect(daten.features.map((f) => f.properties.farbe)).toStrictEqual([
      TEMPO_STUFEN.gleich.farbe,
      TEMPO_STUFEN.langsamer.farbe,
      TEMPO_STUFEN.gleich.farbe,
    ]);
    expect(daten.features[0].properties.text).toBe("3,6 km/h · gleichmäßig");
  });
});
