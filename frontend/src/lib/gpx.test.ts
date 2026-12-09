import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { GpsTrack } from "@/lib/types";
import {
  ablaufAnfrage,
  baueGpx,
  gpxDateiname,
  kannAblaufImportieren,
  leseGpx,
  schneideZu,
  spurInfo,
  type GpxPunkt,
} from "@/lib/gpx";
import { FakeDOMParser, FakeDocument, FakeXMLSerializer } from "@/lib/gpx-testdom";

beforeAll(() => {
  vi.stubGlobal("document", new FakeDocument(null));
  vi.stubGlobal("DOMParser", FakeDOMParser);
  vi.stubGlobal("XMLSerializer", FakeXMLSerializer);
});
afterAll(() => vi.unstubAllGlobals());

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(werte?.[k] ?? ""));

// ~11 m je 0,0001 Grad Breite
const punkt = (i: number, lat = 48.9 + i * 0.0001, lon = 8.5, min = i): GpxPunkt => ({
  latitude: lat,
  longitude: lon,
  zeit: new Date(Date.UTC(2026, 10, 10, 12, 0, 0) + min * 60_000),
});

function track(extra: Partial<GpsTrack> = {}): GpsTrack {
  return {
    id: "t1",
    points: [
      { latitude: 48.9, longitude: 8.5, timestamp: "2026-11-10T12:00:00Z", accuracy: 5, pointType: 0, label: null, markerType: 0 },
      { latitude: 48.9005, longitude: 8.5, timestamp: "2026-11-10T12:05:00Z", accuracy: 5, pointType: 0, label: null, markerType: 0 },
      { latitude: 48.9002, longitude: 8.5, timestamp: "2026-11-10T12:02:00Z", accuracy: 5, pointType: 1, label: null, markerType: 0 },
      { latitude: 48.9003, longitude: 8.5, timestamp: "2026-11-10T12:03:00Z", accuracy: 5, pointType: 1, label: "Socke & <Co>", markerType: 0 },
      { latitude: 48.9004, longitude: 8.5, timestamp: "2026-11-10T12:04:00Z", accuracy: 5, pointType: 1, label: null, markerType: 2 },
    ],
    walkRuns: [
      { points: [{ latitude: 48.9, longitude: 8.5, timestamp: "2026-11-10T13:00:00Z" }] },
      { points: [{ latitude: 48.9001, longitude: 8.5, timestamp: "2026-11-10T14:00:00Z" }] },
    ],
    ...extra,
  } as unknown as GpsTrack;
}

describe("baueGpx", () => {
  let xml = "";
  beforeAll(() => {
    xml = baueGpx(track(), t);
  });

  it("liefert GPX 1.1 mit Ersteller und lässt sich wieder lesen", () => {
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('version="1.1"');
    expect(xml).toContain('creator="Dogity"');
    const doc = new FakeDOMParser().parseFromString(xml);
    expect(doc.documentElement?.localName).toBe("gpx");
  });

  it("schreibt Marker als Wegpunkte, durchgezählt, und Sonderzeichen maskiert", () => {
    expect(xml).toContain("<name>Gegenstand 1</name>");
    expect(xml).toContain("<name>Socke &amp; &lt;Co&gt;</name>");
    expect(xml).toContain("<name>Verleitung 1</name>");
    expect(xml.indexOf("<wpt")).toBeLessThan(xml.indexOf("<trk>"));
  });

  it("schreibt die Legung und jeden Ablauf als eigenen Track mit Zeit je Punkt", () => {
    const doc = new FakeDOMParser().parseFromString(xml);
    const tracks = doc.documentElement!.children.filter((c) => c.localName === "trk");
    expect(tracks.map((x) => x.children[0].text)).toEqual(["Fährte 2026-11-10", "Ablauf 1", "Ablauf 2"]);
    expect(tracks[0].getElementsByTagNameNS("*", "trkpt")).toHaveLength(2);
    expect(xml).toContain("<time>2026-11-10T13:00:00.000Z</time>");
  });

  it("benennt die Datei nach Spurart und Datum", () => {
    expect(gpxDateiname(track())).toBe("dogity-faehrte-2026-11-10.gpx");
    expect(gpxDateiname(track({ kind: 1 }))).toBe("dogity-trail-2026-11-10.gpx");
  });
});

const trkpt = (lat: number, lon: number, zeit?: string, extra = "") =>
  `<trkpt lat="${lat}" lon="${lon}">${zeit ? `<time>${zeit}</time>` : ""}${extra}</trkpt>`;

describe("leseGpx", () => {
  const punkte = (n: number) => Array.from({ length: n }, (_, i) => trkpt(48.9 + i * 0.0001, 8.5, `2026-11-10T12:0${i}:00Z`)).join("");

  it("liest GPX 1.1 und 1.0 (andere Namensräume)", () => {
    for (const ns of ["http://www.topografix.com/GPX/1/1", "http://www.topografix.com/GPX/1/0"]) {
      const r = leseGpx(`<?xml version="1.0"?><gpx xmlns="${ns}"><trk><name>Rex &amp; Co</name><trkseg>${punkte(3)}</trkseg></trk></gpx>`);
      expect(r).toMatchObject({ spuren: [{ name: "Rex & Co" }] });
      expect("spuren" in r && r.spuren[0].punkte).toHaveLength(3);
    }
  });

  it("liest mehrere Spuren und mehrere Segmente", () => {
    const r = leseGpx(`<gpx><trk><name>Führer</name><trkseg>${punkte(2)}</trkseg><trkseg>${punkte(2)}</trkseg></trk><trk><trkseg>${punkte(3)}</trkseg></trk></gpx>`);
    expect("spuren" in r && r.spuren.map((s) => [s.name, s.punkte.length])).toEqual([["Führer", 4], [null, 3]]);
  });

  it("ignoriert Garmin-Erweiterungen und ihre Zeiten", () => {
    const erw = "<extensions><ns3:TrackPointExtension><ns3:hr>90</ns3:hr><time>1999-01-01T00:00:00Z</time></ns3:TrackPointExtension></extensions>";
    const r = leseGpx(`<gpx><trk><trkseg>${trkpt(48.9, 8.5, "2026-11-10T12:00:00Z", erw)}${trkpt(48.9001, 8.5, "2026-11-10T12:01:00Z", erw)}</trkseg><extensions><x/></extensions></trk></gpx>`);
    expect("spuren" in r && r.spuren[0].punkte.map((p) => p.zeit.toISOString())).toEqual(["2026-11-10T12:00:00.000Z", "2026-11-10T12:01:00.000Z"]);
  });

  it("meldet kaputte Datei, fehlende Spur und fehlende Zeiten", () => {
    expect(leseGpx("<gpx><trk>")).toEqual({ fehler: "kaputt" });
    expect(leseGpx("kein xml")).toEqual({ fehler: "kaputt" });
    expect(leseGpx("<html><body/></html>")).toEqual({ fehler: "kaputt" });
    expect(leseGpx('<gpx><wpt lat="1" lon="2"/></gpx>')).toEqual({ fehler: "keineSpur" });
    expect(leseGpx(`<gpx><trk><trkseg>${trkpt(48.9, 8.5)}${trkpt(48.91, 8.5)}</trkseg></trk></gpx>`)).toEqual({ fehler: "keineZeiten" });
  });

  it("verwirft Punkte mit ungültiger Koordinate und sortiert nach Zeit", () => {
    const r = leseGpx(`<gpx><trk><trkseg>${trkpt(48.9002, 8.5, "2026-11-10T12:02:00Z")}${trkpt(95, 8.5, "2026-11-10T12:03:00Z")}${trkpt(48.9, 8.5, "2026-11-10T12:00:00Z")}</trkseg></trk></gpx>`);
    expect("spuren" in r && r.spuren[0].punkte.map((p) => p.latitude)).toEqual([48.9, 48.9002]);
  });
});

describe("schneideZu", () => {
  // Gelegt: 10 Punkte nach Norden (~100 m), Ende des Legens 12:09.
  const gelegt = Array.from({ length: 10 }, (_, i) => ({ latitude: 48.9 + i * 0.0001, longitude: 8.5 }));
  const legeEnde = new Date(Date.UTC(2026, 10, 10, 12, 9));

  it("beginnt am Ansatz und endet an der letzten Stelle nahe der Linie", () => {
    const spur = [
      punkt(-1, 48.8, 8.4, 20), // weit weg vor dem Ansatz
      ...Array.from({ length: 10 }, (_, i) => punkt(i, 48.9 + i * 0.0001, 8.5, 20 + i)),
      punkt(10, 48.9, 8.52, 31), // Rückweg weit abseits
      punkt(11, 48.9, 8.53, 32),
    ];
    const r = schneideZu(spur, gelegt, legeEnde);
    expect("punkte" in r && r.punkte).toHaveLength(10);
    expect("punkte" in r && r.punkte[0].latitude).toBeCloseTo(48.9, 6);
  });

  it("lässt Weg zum Ansatz und Weg nach dem Ende weg, auch innerhalb der 30 m", () => {
    const spur = [
      punkt(0, 48.9, 8.49975, 20), // ~18 m westlich vom Ansatz
      punkt(1, 48.9, 8.49988, 21), // ~9 m
      ...Array.from({ length: 10 }, (_, i) => punkt(i, 48.9 + i * 0.0001, 8.5, 22 + i)),
      punkt(12, 48.9009, 8.50012, 32), // ~9 m östlich vom Ende
      punkt(13, 48.9009, 8.50025, 33), // ~18 m
    ];
    const r = schneideZu(spur, gelegt, legeEnde);
    expect("punkte" in r && r.punkte.map((p) => p.zeit.getUTCMinutes())).toEqual(Array.from({ length: 10 }, (_, i) => 22 + i));
  });

  it("endet am Ende der Linie, wenn der Rückweg an der Linie entlang führt", () => {
    const hin = Array.from({ length: 10 }, (_, i) => punkt(i, 48.9 + i * 0.0001, 8.5, 20 + i));
    const zurueck = Array.from({ length: 9 }, (_, i) => punkt(i, 48.9008 - i * 0.0001, 8.50005, 30 + i));
    const r = schneideZu([...hin, ...zurueck], gelegt, legeEnde);
    expect("punkte" in r && r.punkte.map((p) => p.zeit.getUTCMinutes())).toEqual(Array.from({ length: 10 }, (_, i) => 20 + i));
  });

  it("endet an der letzten Stelle nahe der Linie, wenn der Hund das Ende nicht erreicht", () => {
    const spur = [...Array.from({ length: 5 }, (_, i) => punkt(i, 48.9 + i * 0.0001, 8.5, 20 + i)), punkt(5, 48.9004, 8.52, 25)];
    const r = schneideZu(spur, gelegt, legeEnde);
    expect("punkte" in r && r.punkte).toHaveLength(5);
  });

  it("meldet, wenn die Spur dem Ansatz nie nah kommt", () => {
    expect(schneideZu([punkt(0, 48.95, 8.5, 20), punkt(1, 48.951, 8.5, 21)], gelegt, legeEnde)).toEqual({ fehler: "nieNah" });
  });

  it("meldet vorLegeEnde nur, wenn die Datei keinen Punkt nach dem Legen hat", () => {
    expect(schneideZu([punkt(0, 48.9, 8.5, 0), punkt(1, 48.9005, 8.5, 1)], gelegt, legeEnde)).toEqual({ fehler: "vorLegeEnde" });
  });

  it("sucht den Beginn erst ab dem Ende des Legens (Hund war beim Legen am Ansatz)", () => {
    const spur = [
      punkt(0, 48.9, 8.5, 0), // am Ansatz, aber vor dem Ende des Legens
      punkt(1, 48.9005, 8.5, 5),
      punkt(2, 48.9, 8.5, 20), // der eigentliche Beginn
      punkt(3, 48.9004, 8.5, 21),
    ];
    const r = schneideZu(spur, gelegt, legeEnde);
    expect("punkte" in r && r.punkte.map((p) => p.zeit.getUTCMinutes())).toEqual([20, 21]);
  });

  it("meldet nieNah, wenn nach dem Legen nichts mehr am Ansatz liegt", () => {
    const spur = [punkt(0, 48.9, 8.5, 0), punkt(1, 48.95, 8.5, 20), punkt(2, 48.951, 8.5, 21)];
    expect(schneideZu(spur, gelegt, legeEnde)).toEqual({ fehler: "nieNah" });
  });

  it("meldet eine Spur ohne Linie nach dem Zuschnitt", () => {
    expect(schneideZu([punkt(0, 48.9, 8.5, 20), punkt(1, 48.9, 8.52, 21)], gelegt, legeEnde)).toEqual({ fehler: "zuKurz" });
  });
});

describe("Übernehmen", () => {
  it("dünnt auf eine Sekunde Abstand aus und setzt Quelle und Länge", () => {
    const eng = Array.from({ length: 10 }, (_, i) => ({ latitude: 48.9 + i * 0.00001, longitude: 8.5, zeit: new Date(Date.UTC(2026, 10, 10, 12, 0, 0, i * 400)) }));
    const a = ablaufAnfrage(eng);
    expect(a.points.length).toBeLessThan(eng.length);
    expect(a.points.every((p) => p.accuracy === null)).toBe(true);
    expect(a.source).toBe(1);
    expect(a.lengthMeters).toBeGreaterThan(0);
  });

  it("spurInfo und Frist der Schaltfläche", () => {
    const info = spurInfo([punkt(0), punkt(1)]);
    expect(info.dauerSekunden).toBe(60);
    expect(info.laengeMeter).toBeGreaterThan(5);
    const ende = new Date("2026-11-10T12:00:00Z");
    expect(kannAblaufImportieren(ende, ende.getTime() + 6 * 86_400_000)).toBe(true);
    expect(kannAblaufImportieren(ende, ende.getTime() + 8 * 86_400_000)).toBe(false);
    expect(kannAblaufImportieren(null)).toBe(false);
  });
});
