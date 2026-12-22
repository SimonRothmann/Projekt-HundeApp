import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GpsPoint, GpsPointType, GpsWalkPoint } from "@/lib/types";

// Nur api und Warteschlange ersetzen - ApiError muss die echte Klasse bleiben,
// weil sicherungSpeichern per instanceof zwischen Ablehnung und fehlendem Netz
// unterscheidet.
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { post: vi.fn() },
}));
vi.mock("@/lib/offline-queue", () => ({ enqueueRequest: vi.fn() }));

import { api, ApiError } from "@/lib/api";
import { enqueueRequest } from "@/lib/offline-queue";
import {
  ablaufSchluessel,
  alleSicherungenLoeschen,
  anfrageAusSicherung,
  aufzeichnungsEnde,
  faehrtenSchluessel,
  markerAnzahl,
  markerEntfernen,
  sicherungAnzeigen,
  sicherungenAbonnieren,
  sicherungenAuflisten,
  sicherungLesen,
  sicherungLoeschen,
  sicherungSchreiben,
  sicherungSpeichern,
  wirdAngezeigt,
  type AblaufSicherung,
  type FaehrtenSicherung,
} from "@/lib/aufzeichnung-sicherung";

class Speicher implements Storage {
  private werte = new Map<string, string>();
  get length() {
    return this.werte.size;
  }
  clear() {
    this.werte.clear();
  }
  getItem(k: string) {
    return this.werte.get(k) ?? null;
  }
  key(i: number) {
    return [...this.werte.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.werte.delete(k);
  }
  setItem(k: string, v: string) {
    this.werte.set(k, v);
  }
}

let speicher: Speicher;

beforeEach(() => {
  speicher = new Speicher();
  vi.stubGlobal("window", { localStorage: speicher });
  vi.mocked(api.post).mockReset();
  vi.mocked(enqueueRequest).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function wartendeKopien(): string[] {
  return Array.from({ length: speicher.length }, (_, i) => speicher.key(i)!).filter((k) => k.startsWith("dogity_aufzeichnung_wartend:"));
}

function punkt(zeit: string, pointType: GpsPointType = 0): GpsPoint {
  return { latitude: 48.9, longitude: 8.5, timestamp: zeit, accuracy: 5, pointType, label: null, markerType: 0 };
}

function faehrte(ueber: Partial<FaehrtenSicherung> = {}): FaehrtenSicherung {
  return {
    art: "faehrte",
    userId: "nutzer-a",
    seite: "/dogs/hund-1",
    begonnen: Date.parse("2026-09-20T08:00:00Z"),
    trackId: "fährte-1",
    dogId: "hund-1",
    untergrund: ["Wiese", "Acker"],
    points: [punkt("2026-09-20T08:00:05Z"), punkt("2026-09-20T08:04:00Z", 1), punkt("2026-09-20T08:12:30Z")],
    ...ueber,
  };
}

function ablauf(ueber: Partial<AblaufSicherung> = {}): AblaufSicherung {
  const p: GpsWalkPoint = {
    latitude: 48.9,
    longitude: 8.5,
    timestamp: "2026-09-20T09:00:00Z",
    accuracy: 5,
    deviationMeters: null,
  };
  return {
    art: "ablauf",
    userId: "nutzer-a",
    seite: "/dashboard",
    begonnen: Date.parse("2026-09-20T09:00:00Z"),
    trackId: "fährte-1",
    kommentar: "  bei Wind ",
    points: [p],
    ...ueber,
  };
}

describe("Sicherung auf dem Gerät", () => {
  it("liest zurück, was geschrieben wurde", () => {
    sicherungSchreiben(faehrte());
    expect(sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a")).toEqual(faehrte());
  });

  it("zeigt die Sicherung eines anderen Nutzers nicht - weder einzeln noch in der Liste", () => {
    sicherungSchreiben(faehrte({ userId: "nutzer-b" }));
    expect(sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a")).toBeNull();
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it("hält Legen und Ablaufen derselben Fährte auseinander", () => {
    sicherungSchreiben(faehrte());
    sicherungSchreiben(ablauf());
    expect(sicherungenAuflisten("nutzer-a").map((s) => s.art)).toEqual(["faehrte", "ablauf"]);
    sicherungLoeschen(ablaufSchluessel("fährte-1"));
    expect(sicherungenAuflisten("nutzer-a").map((s) => s.art)).toEqual(["faehrte"]);
  });

  it("übersteht kaputte Einträge, statt die Seite zu sprengen", () => {
    speicher.setItem("dogity_aufzeichnung:faehrte:hund-1", "{kein json");
    speicher.setItem("dogity_aufzeichnung:faehrte:hund-2", JSON.stringify({ art: "faehrte", userId: "nutzer-a" }));
    expect(sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a")).toBeNull();
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it("löscht beim Abmelden alle Sicherungen und sonst nichts", () => {
    sicherungSchreiben(faehrte());
    sicherungSchreiben(ablauf({ userId: "nutzer-b" }));
    speicher.setItem("dogity_kartenebene", "luftbild");
    alleSicherungenLoeschen();
    expect(speicher.length).toBe(1);
    expect(speicher.getItem("dogity_kartenebene")).toBe("luftbild");
  });

  it("arbeitet ohne Speicher einfach nicht, statt zu werfen", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("SecurityError");
      },
    });
    expect(() => sicherungSchreiben(faehrte())).not.toThrow();
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });
});

describe("Anfrage aus einer Sicherung", () => {
  it("Fährte: behält ihre Id, damit ein zweiter Versuch keine zweite Fährte anlegt", () => {
    const body = anfrageAusSicherung(faehrte()).body as Record<string, unknown>;
    expect(anfrageAusSicherung(faehrte()).path).toBe("/api/gps-tracks");
    expect(body.id).toBe("fährte-1");
    expect(body.dogId).toBe("hund-1");
    expect(body.surface).toBe("Wiese, Acker");
  });

  it("Fährte: Tag und Dauer kommen aus der Aufzeichnung, nicht vom Zeitpunkt des Speicherns", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-21T18:00:00Z"));
    try {
      const body = anfrageAusSicherung(faehrte()).body as Record<string, unknown>;
      expect(body.date).toBe("2026-09-20");
      // 08:00:00 bis zum letzten Punkt 08:12:30 - nicht bis zum nächsten Abend.
      expect(body.durationMinutes).toBe(13);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Fährte: gelegt kurz nach Mitternacht Ortszeit gehört zum neuen Tag, nicht zum UTC-Vortag", () => {
    // Lokal konstruiert, damit der Test in jeder Zeitzone dasselbe prüft
    // (in Deutschland liegt UTC um diese Zeit noch beim Vortag).
    const begonnen = new Date(2026, 5, 21, 0, 30).getTime();
    const body = anfrageAusSicherung(faehrte({ begonnen })).body as Record<string, unknown>;
    expect(body.date).toBe("2026-06-21");
  });

  it("Fährte: schickt den Bodenzustand als Text, so wie den Untergrund", () => {
    const body = anfrageAusSicherung(faehrte({ bodenzustand: ["feucht", "Schnee"] })).body as Record<string, unknown>;
    expect(body.groundCondition).toBe("feucht, Schnee");
    expect(body.surface).toBe("Wiese, Acker");
  });

  it("Fährte: ohne Bodenzustand bleibt die Anfrage, wie sie war (auch bei einer Sicherung älterer Stände)", () => {
    expect(anfrageAusSicherung(faehrte()).body).not.toHaveProperty("groundCondition");
    expect(anfrageAusSicherung(faehrte({ bodenzustand: [] })).body).not.toHaveProperty("groundCondition");
  });

  it("Trail: schickt keinen Bodenzustand", () => {
    const trail = faehrte({
      bodenzustand: ["nass"],
      trail: { doubleBlind: false, negativeTrail: false, scentArticle: "" },
    });
    expect(anfrageAusSicherung(trail).body).not.toHaveProperty("groundCondition");
  });

  it("behält den Bodenzustand in der Sicherung auf dem Gerät", () => {
    sicherungSchreiben(faehrte({ bodenzustand: ["gefroren"] }));
    expect((sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a") as FaehrtenSicherung).bodenzustand).toEqual(["gefroren"]);
  });

  it("zählt Marker getrennt und nimmt als Ende den letzten Punkt", () => {
    expect(markerAnzahl(faehrte())).toBe(1);
    expect(markerAnzahl(ablauf())).toBe(0);
    expect(aufzeichnungsEnde(faehrte())).toBe(Date.parse("2026-09-20T08:12:30Z"));
    expect(aufzeichnungsEnde(faehrte({ points: [] }))).toBe(faehrte().begonnen);
  });

  it("Ablauf: geht an die gelegte Fährte, Kommentar ohne Leerraum", () => {
    const { path, body } = anfrageAusSicherung(ablauf());
    expect(path).toBe("/api/gps-tracks/fährte-1/walk-runs");
    expect((body as { comment: string }).comment).toBe("bei Wind");
    expect((anfrageAusSicherung(ablauf({ kommentar: "  " })).body as { comment: null }).comment).toBeNull();
  });

  it("Ablauf: trägt die Kennung vom Gerät mit, damit ein erneutes Senden keinen zweiten anlegt", () => {
    expect((anfrageAusSicherung(ablauf({ ablaufId: "lauf-9" })).body as { id?: string }).id).toBe("lauf-9");
    expect(anfrageAusSicherung(ablauf()).body).not.toHaveProperty("id");
  });
});

describe("Marker zurücknehmen", () => {
  it("entfernt genau den übergebenen Marker, ältere Marker und die Linie bleiben", () => {
    const aelterer = punkt("2026-09-20T08:02:00Z", 1);
    const letzter = punkt("2026-09-20T08:04:00Z", 1);
    const linie = [punkt("2026-09-20T08:00:05Z"), punkt("2026-09-20T08:06:00Z")];
    const punkte = [linie[0], aelterer, letzter, linie[1]];

    const danach = markerEntfernen(punkte, letzter);

    expect(danach).toEqual([linie[0], aelterer, linie[1]]);
    // Der Marker ist an Ort und Zeit identisch zum älteren, aber nur das übergebene Objekt geht.
    expect(markerEntfernen([aelterer, { ...aelterer }], aelterer)).toHaveLength(1);
  });

  it("verändert die Eingabe nicht und lässt alles stehen, wenn der Marker nicht (mehr) da ist", () => {
    const punkte = [punkt("2026-09-20T08:00:05Z"), punkt("2026-09-20T08:04:00Z", 1)];
    expect(markerEntfernen(punkte, punkt("2026-09-20T08:04:00Z", 1))).toEqual(punkte);
    expect(punkte).toHaveLength(2);
  });

  it("verschwindet auch aus der Sicherung auf dem Gerät, sobald der Recorder sie neu schreibt", () => {
    const marker = punkt("2026-09-20T08:08:00Z", 1);
    const sicherung = faehrte();
    sicherungSchreiben({ ...sicherung, points: [...sicherung.points, marker] });
    expect(markerAnzahl(sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a")!)).toBe(2);

    sicherungSchreiben({ ...sicherung, points: markerEntfernen([...sicherung.points, marker], marker) });

    const gelesen = sicherungLesen(faehrtenSchluessel("hund-1"), "nutzer-a")!;
    expect(markerAnzahl(gelesen)).toBe(1);
    expect(gelesen.points).toHaveLength(sicherung.points.length);
  });
});

describe("Speichern einer Sicherung", () => {
  it("löscht sie, sobald der Server sie hat", async () => {
    vi.mocked(api.post).mockResolvedValue({ id: "fährte-1" });
    sicherungSchreiben(faehrte());
    const ergebnis = await sicherungSpeichern(faehrte(), "Fährte");
    expect(ergebnis).toEqual({ ausgang: "gespeichert", faehrte: { id: "fährte-1" } });
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it("gibt bei einem Ablauf die ausgewertete Antwort mit, damit das Ergebnis gezeigt werden kann", async () => {
    const lauf = { id: "lauf-1", points: [], avgDeviationMeters: 2 };
    vi.mocked(api.post).mockResolvedValue(lauf);
    sicherungSchreiben(ablauf());
    const ergebnis = await sicherungSpeichern(ablauf(), "Ablauf-Versuch");
    expect(ergebnis).toEqual({ ausgang: "gespeichert", faehrte: null, ablauf: lauf });
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it("zeigt kein Ergebnis, wenn die Antwort kein brauchbarer Ablauf ist - gespeichert ist er trotzdem", async () => {
    vi.mocked(api.post).mockResolvedValue({});
    sicherungSchreiben(ablauf());
    const ergebnis = await sicherungSpeichern(ablauf(), "Ablauf-Versuch");
    expect(ergebnis).toEqual({ ausgang: "gespeichert", faehrte: null, ablauf: null });
  });

  it("behält sie, wenn der Server ablehnt - vorher waren die Punkte dann weg", async () => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(400, ["Hund nicht gefunden."]));
    sicherungSchreiben(faehrte());
    const ergebnis = await sicherungSpeichern(faehrte(), "Fährte");
    expect(ergebnis).toEqual({ ausgang: "fehler", meldung: "Hund nicht gefunden." });
    expect(sicherungenAuflisten("nutzer-a")).toHaveLength(1);
    expect(enqueueRequest).not.toHaveBeenCalled();
  });

  it("legt sie ohne Netz in die Warteschlange und löscht sie dann", async () => {
    vi.mocked(api.post).mockRejectedValue(new TypeError("Failed to fetch"));
    sicherungSchreiben(ablauf());
    const ergebnis = await sicherungSpeichern(ablauf(), "Ablauf-Versuch");
    expect(ergebnis).toEqual({ ausgang: "offline", grund: "netz" });
    expect(enqueueRequest).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/api/gps-tracks/fährte-1/walk-runs", method: "POST", label: "Ablauf-Versuch", userId: "nutzer-a" }),
    );
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it.each([502, 503, 504])("legt sie bei %i in die Warteschlange - der Server startet nur neu oder antwortet zu langsam", async (status) => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(status, []));
    sicherungSchreiben(faehrte());
    const ergebnis = await sicherungSpeichern(faehrte(), "Fährte");
    expect(ergebnis).toEqual({ ausgang: "offline", grund: "server" });
    expect(enqueueRequest).toHaveBeenCalledWith(expect.objectContaining({ path: "/api/gps-tracks", method: "POST" }));
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
  });

  it("behält sie bei 500 - ein Fehler im Server, den das Nachschicken nicht behebt", async () => {
    vi.mocked(api.post).mockRejectedValue(new ApiError(500, ["Fehler."]));
    sicherungSchreiben(faehrte());
    const ergebnis = await sicherungSpeichern(faehrte(), "Fährte");
    expect(ergebnis).toEqual({ ausgang: "fehler", meldung: "Fehler." });
    expect(enqueueRequest).not.toHaveBeenCalled();
    expect(sicherungenAuflisten("nutzer-a")).toHaveLength(1);
  });

  it("behält sie, wenn nicht einmal die Warteschlange geht", async () => {
    vi.mocked(api.post).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(enqueueRequest).mockRejectedValue(new Error("IndexedDB gesperrt"));
    sicherungSchreiben(faehrte());
    expect(await sicherungSpeichern(faehrte(), "Fährte")).toEqual({ ausgang: "fehler", meldung: null });
    expect(sicherungenAuflisten("nutzer-a")).toHaveLength(1);
    // Und keine Kopie für die Warteschlange zurückgelassen.
    expect(wartendeKopien()).toEqual([]);
  });

  it("lässt eine Kopie unter eigenem Schlüssel stehen, bis der Server den Eintrag bestätigt hat", async () => {
    vi.mocked(api.post).mockRejectedValue(new TypeError("Failed to fetch"));
    sicherungSchreiben(faehrte());
    await sicherungSpeichern(faehrte(), "Fährte");

    const kopien = wartendeKopien();
    expect(kopien).toHaveLength(1);
    // Die Warteschlange kennt den Schlüssel, um die Kopie nach der Bestätigung zu löschen.
    expect(enqueueRequest).toHaveBeenCalledWith(expect.objectContaining({ sicherung: kopien[0] }));
    // Sie ist keine "unterbrochene Aufzeichnung" und wird von einer neuen Fährte desselben Hundes nicht überschrieben.
    expect(sicherungenAuflisten("nutzer-a")).toEqual([]);
    sicherungSchreiben(faehrte({ trackId: "fährte-2" }));
    expect(wartendeKopien()).toEqual(kopien);
  });

  it("nimmt die Kopie beim Abmelden mit", () => {
    speicher.setItem("dogity_aufzeichnung_wartend:faehrte:fährte-1", "{}");
    alleSicherungenLoeschen();
    expect(wartendeKopien()).toEqual([]);
  });
});

describe("Welche Sicherung zeigt gerade ein Recorder?", () => {
  it("zählt mehrfach angezeigte Schlüssel und meldet jede Änderung", () => {
    const gemeldet = vi.fn();
    const abbestellen = sicherungenAbonnieren(gemeldet);
    const ersterWeg = sicherungAnzeigen("faehrte:hund-1");
    const zweiterWeg = sicherungAnzeigen("faehrte:hund-1");
    ersterWeg();
    expect(wirdAngezeigt("faehrte:hund-1")).toBe(true);
    zweiterWeg();
    expect(wirdAngezeigt("faehrte:hund-1")).toBe(false);
    sicherungLoeschen("faehrte:hund-1");
    expect(gemeldet).toHaveBeenCalledTimes(5);
    abbestellen();
  });
});
