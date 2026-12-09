import { describe, expect, it } from "vitest";
import type { GpsTrack, GpsWalkRun } from "@/lib/types";
import { leitfadenFortschritt, leitfadenNachId } from "./faehrte-leitfaden";
import { ausarbeitung, sollIst } from "./faehrte-soll-ist";
import { befundSatz, gruppenName } from "./faehrten-bedingungen";

const deutsch = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, n: string) => String(werte?.[n] ?? ""));

const punkt = (markerType: number, minuten = 0) => ({
  id: `p${Math.random()}`,
  latitude: 50,
  longitude: 8,
  timestamp: new Date(Date.UTC(2026, 0, 1, 10, minuten)).toISOString(),
  accuracy: null,
  pointType: 1,
  label: null,
  markerType,
  material: null,
});

const auto = (minuten: number) => ({ ...punkt(0, minuten), pointType: 0 });

function lauf(over: Partial<GpsWalkRun> = {}): GpsWalkRun {
  return {
    id: "r",
    trackId: "t",
    createdAt: "2026-01-01T12:00:00Z",
    lengthMeters: null,
    evaluatedAt: "2026-01-01T12:30:00Z",
    stops: [],
    points: [
      { latitude: 50, longitude: 8, timestamp: "2026-01-01T11:00:00Z", accuracy: null, deviationMeters: 0 },
      { latitude: 50, longitude: 8, timestamp: "2026-01-01T11:20:00Z", accuracy: null, deviationMeters: 0 },
    ],
    ...over,
  } as unknown as GpsWalkRun;
}

function spur(over: Partial<GpsTrack> = {}) {
  return { points: [auto(0), auto(10), punkt(0), punkt(0), punkt(0), punkt(2), punkt(2)], lengthMeters: 300, ageMinutes: null, walkRuns: [], ...over } as Pick<
    GpsTrack,
    "points" | "lengthMeters" | "ageMinutes" | "walkRuns"
  >;
}

const zeileFuer = (zeilen: ReturnType<typeof sollIst>, k: string) => zeilen.find((z) => z.schluessel === k)!;

describe("Leitfaden-Werte aus dem Katalog", () => {
  it("nennt Verleitungen bei IFH 2, IFH 3 und IGP-FH und die Ausarbeitungszeit je Stufe", () => {
    expect(leitfadenNachId("ifh2")).toMatchObject({ verleitungen: 2, ausarbeitungMinuten: 30 });
    expect(leitfadenNachId("igp1")).toMatchObject({ ausarbeitungMinuten: 15 });
    expect(leitfadenNachId("igp3")?.ausarbeitungMinuten).toBe(20);
    // FCI-PO 2025 S. 70: zweite Person kreuzt die Fährte zweimal; IGP-FH = 2 x IFH 3.
    expect(leitfadenNachId("ifh3")?.verleitungen).toBe(2);
    expect(leitfadenNachId("igpfh")?.verleitungen).toBe(2);
    expect(leitfadenNachId("igp3")?.verleitungen).toBeUndefined();
    expect(leitfadenNachId("ifh1")?.verleitungen).toBeUndefined();
    expect(leitfadenNachId("ifh3")?.ausarbeitungMinuten).toBe(45);
  });

  it("zählt Verleitungen im Fortschritt nur, wenn die Stufe welche nennt", () => {
    expect(leitfadenFortschritt(leitfadenNachId("ifh2")!, 100, 75, 1, 1)).toMatchObject({ verleitungenIst: 1, verleitungenErreicht: false });
    expect(leitfadenFortschritt(leitfadenNachId("ifh2")!, 100, 75, 1, 2)).toMatchObject({ verleitungenErreicht: true });
    expect(leitfadenFortschritt(leitfadenNachId("igp1")!, 100, 75, 1, 2).verleitungenIst).toBeUndefined();
  });
});

describe("sollIst", () => {
  it("vergleicht Schritte, Gegenstände und Verleitungen mit der Stufe", () => {
    const zeilen = sollIst(spur(), leitfadenNachId("ifh2")!, 75);
    // 300 m / 0,75 m = 400 Schritte, Soll mind. 1200.
    expect(zeileFuer(zeilen, "schritte")).toMatchObject({ ist: 400, soll: 1200, status: "hinweis" });
    expect(zeileFuer(zeilen, "gegenstaende")).toMatchObject({ ist: 3, soll: 4, status: "hinweis" });
    expect(zeileFuer(zeilen, "verleitungen")).toMatchObject({ ist: 2, soll: 2, status: "erfuellt" });
  });

  it("lässt Verleitungen weg, wenn die Stufe keine nennt, und Schenkel, wenn der Katalog keine Zahl hat", () => {
    const zeilen = sollIst(spur(), leitfadenNachId("skgbh1")!, 75);
    expect(zeilen.map((z) => z.schluessel)).toEqual(["schritte", "winkel", "gegenstaende", "liegezeit"]);
  });

  it("nimmt bei SKG 'ca.' einen Spielraum von 20 Prozent", () => {
    const zeilen = sollIst(spur({ lengthMeters: 100 }), leitfadenNachId("skgbh1")!, 75);
    // 130 Schritte gegen ca. 150: im Spielraum.
    expect(zeileFuer(zeilen, "schritte")).toMatchObject({ ist: 130, status: "erfuellt" });
    expect(zeileFuer(sollIst(spur({ lengthMeters: 70 }), leitfadenNachId("skgbh1")!, 75), "schritte").status).toBe("hinweis");
  });

  it("kennt Schenkel, Winkel und Liegezeit erst mit einem ausgewerteten Ablauf", () => {
    const ohne = sollIst(spur(), leitfadenNachId("igp1")!, 75);
    expect(zeileFuer(ohne, "schenkel")).toMatchObject({ ist: null, status: "offen" });
    expect(zeileFuer(ohne, "winkel").ist).toBeNull();
    expect(zeileFuer(ohne, "liegezeit").ist).toBeNull();

    const run = lauf({ legs: [{}, {}, {}] as never, corners: [{}, {}] as never });
    const mit = sollIst(spur({ walkRuns: [run] }), leitfadenNachId("igp1")!, 75);
    expect(zeileFuer(mit, "schenkel")).toMatchObject({ ist: 3, status: "erfuellt" });
    expect(zeileFuer(mit, "winkel")).toMatchObject({ ist: 2, status: "erfuellt" });
    // Legen endet bei Minute 10, der Ablauf beginnt um 11:00 (60 Minuten nach 10:00 + 10 = 50): mind. 20.
    expect(zeileFuer(mit, "liegezeit")).toMatchObject({ ist: 50, soll: 20, status: "erfuellt" });
  });

  it("bewertet die Ausarbeitungszeit je Ablauf gegen das Maximum, nur wenn die Stufe eins nennt", () => {
    expect(ausarbeitung(lauf(), leitfadenNachId("igp1")!)).toEqual({ istMinuten: 20, sollMinuten: 15, status: "hinweis" });
    expect(ausarbeitung(lauf(), leitfadenNachId("ifh1")!)?.status).toBe("erfuellt");
    expect(ausarbeitung(lauf({ points: [] }), leitfadenNachId("ifh1")!)).toBeNull();
    expect(ausarbeitung(lauf(), { ...leitfadenNachId("ifh1")!, ausarbeitungMinuten: undefined })).toBeNull();
  });
});

describe("Bedingungen: Beschriftungen und Sätze", () => {
  it("benennt Bereiche und lässt Begriffe stehen", () => {
    expect(gruppenName(2, "lt5", deutsch)).toBe("unter 5 °C");
    expect(gruppenName(4, "ge180", deutsch)).toBe("ab 180 min");
    expect(gruppenName(0, "Wiese", deutsch)).toBe("Wiese");
  });

  it("setzt Befunde beschreibend zusammen", () => {
    const zahl = (w: number) => String(w).replace(".", ",");
    expect(befundSatz({ feature: 0, metric: 0, bestKey: "Wiese", bestValue: 2.1, worstKey: "Acker", worstValue: 3.8 }, deutsch, zahl)).toBe(
      "Untergrund: Wiese Ø 2,1 m gegen Acker Ø 3,8 m (je mind. 3 Abläufe)",
    );
    expect(befundSatz({ feature: 3, metric: 1, bestKey: "lt10", bestValue: 90, worstKey: "gt20", worstValue: 60 }, deutsch, zahl)).toBe(
      "Wind: unter 10 km/h Fundquote 90 % gegen über 20 km/h 60 % (je mind. 3 Abläufe)",
    );
  });
});
