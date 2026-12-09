import { automatischePunkte, estimateLengthMeters, haversineMeters, markerPunkte } from "@/lib/geo";
import { legedatumFuerDatei } from "@/lib/faehrten-bild";
import { MARKER_LABELS } from "@/lib/karte/spur-daten";
import { spurArt } from "@/lib/spurart";
import type { GpsTrack } from "@/lib/types";

/**
 * GPX (Paket F6): die eigene Spur mitnehmen und den Ablauf vom Hunde-GPS (Garmin Alpha, Tractive ...)
 * übernehmen. Gelesen und geschrieben wird mit der DOM-API des Browsers (DOMParser, XMLSerializer),
 * nie durch Zusammenkleben von Text - Namen können Sonderzeichen enthalten. Die Datei verlässt das
 * Gerät nicht; zum Server geht nur der zugeschnittene Ablauf.
 */

const GPX_NAMENSRAUM = "http://www.topografix.com/GPX/1/1";

/** Zahl der Punkte, die der Server je Aufzeichnung annimmt (GpsTrackService.MaxPunkteJeAufzeichnung). */
export const MAX_PUNKTE_JE_ABLAUF = 50_000;

/** Größte Datei, die gelesen wird: Eine Jagdspur über Stunden bleibt weit darunter, größere sind keine GPX-Spur. */
export const MAX_GPX_DATEI_BYTES = 10 * 1024 * 1024;

/**
 * Wie nah der Anfang der Hundespur am Ansatz (erster gelegter Punkt) liegen muss. Hunde-GPS und Handy
 * weichen im Wald um etliche Meter ab; 30 m fängt das ab, ohne einen anderen Weg in der Nähe als Start zu nehmen.
 */
export const ZUSCHNITT_ANSATZ_METER = 30;

/**
 * Wie nah der letzte Punkt an der gelegten Linie liegen muss. Danach entfernt sich die Spur nur noch
 * (Rückweg, Heimfahrt, Tracker läuft weiter) und gehört nicht zum Ablauf.
 */
export const ZUSCHNITT_LINIE_METER = 30;

/** Der Server nimmt keine Punkte im Abstand unter einer Sekunde mehr als nötig; ein Hunde-GPS meldet teils öfter. */
const MIN_ABSTAND_SEKUNDEN = 1;

/** Wie lange nach dem Ende des Legens die Schaltfläche "Ablauf aus GPX-Datei" bleibt (die Frist prüft der Server am Beginn). */
export const IMPORT_FRIST_TAGE = 7;

type Koordinate = { latitude: number; longitude: number };
type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

export type GpxPunkt = Koordinate & { zeit: Date };
export type GpxSpur = { name: string | null; punkte: GpxPunkt[] };

// ---------------------------------------------------------------------------
// Schreiben
// ---------------------------------------------------------------------------

/** Dateiname "dogity-faehrte-2026-11-10.gpx". */
export function gpxDateiname(track: GpsTrack): string {
  return `dogity-${spurArt(track)}-${legedatumFuerDatei(track)}.gpx`;
}

const SPUR_NAME = { faehrte: "Fährte", trail: "Trail", schweiss: "Schweißfährte" } as const;

/**
 * Die Spur als GPX 1.1: die gelegte Linie als eigener Track, die Marker als Wegpunkte (Name wie auf der
 * Karte, bei gleicher Art durchgezählt: "Gegenstand 2"), jeder Ablauf als eigener Track mit Zeit je Punkt.
 */
export function baueGpx(track: GpsTrack, t: Uebersetzer): string {
  const doc = document.implementation.createDocument(GPX_NAMENSRAUM, "gpx", null);
  const wurzel = doc.documentElement;
  wurzel.setAttribute("version", "1.1");
  wurzel.setAttribute("creator", "Dogity");

  const element = (eltern: Element, name: string, text?: string): Element => {
    const neu = doc.createElementNS(GPX_NAMENSRAUM, name);
    if (text !== undefined) neu.textContent = text;
    eltern.appendChild(neu);
    return neu;
  };
  const zeit = (iso: string) => new Date(iso).toISOString();
  const punkt = (eltern: Element, name: string, p: Koordinate, z: string) => {
    const el = element(eltern, name);
    el.setAttribute("lat", String(p.latitude));
    el.setAttribute("lon", String(p.longitude));
    element(el, "time", zeit(z));
    return el;
  };

  // Reihenfolge nach GPX-Schema: erst alle Wegpunkte, dann die Tracks.
  const zaehler = new Map<number, number>();
  const marker = markerPunkte(track.points)
    .slice()
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  for (const m of marker) {
    const art = m.markerType >= 0 && m.markerType < MARKER_LABELS.length ? m.markerType : 3;
    const nummer = (zaehler.get(art) ?? 0) + 1;
    zaehler.set(art, nummer);
    const wpt = punkt(wurzel, "wpt", m, m.timestamp);
    element(wpt, "name", m.label || `${t(MARKER_LABELS[art])} ${nummer}`);
  }

  const gelegt = automatischePunkte(track.points);
  if (gelegt.length > 0) {
    const trk = element(wurzel, "trk");
    element(trk, "name", `${t(SPUR_NAME[spurArt(track)])} ${legedatumFuerDatei(track)}`);
    const seg = element(trk, "trkseg");
    for (const p of gelegt) punkt(seg, "trkpt", p, p.timestamp);
  }

  track.walkRuns.forEach((lauf, i) => {
    if (lauf.points.length === 0) return;
    const trk = element(wurzel, "trk");
    element(trk, "name", t("Ablauf {nummer}", { nummer: i + 1 }));
    const seg = element(trk, "trkseg");
    for (const p of lauf.points) punkt(seg, "trkpt", p, p.timestamp);
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(doc)}\n`;
}

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

/** kaputt: kein lesbares GPX; keineSpur: kein Track darin (nur Wegpunkte oder Routen); keineZeiten: Track ohne Zeit je Punkt. */
export type GpxLeseFehler = "kaputt" | "keineSpur" | "keineZeiten";

function kinder(eltern: Element, name: string): Element[] {
  return Array.from(eltern.children).filter((k) => k.localName === name);
}

/**
 * Liest die Tracks einer GPX-Datei (1.0 und 1.1): nur trk/trkseg/trkpt mit lat, lon und time. Namensräume
 * und Erweiterungen (Garmin: TrackPointExtension u. a.) bleiben unbeachtet, weil nur direkte Kinder mit
 * den GPX-Namen gelesen werden. Punkte ohne gültige Koordinate oder Zeit entfallen; die Punkte einer Spur
 * kommen zeitlich sortiert, Spuren unter zwei Punkten entfallen.
 */
export function leseGpx(text: string): { spuren: GpxSpur[] } | { fehler: GpxLeseFehler } {
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(text, "application/xml");
  } catch {
    return { fehler: "kaputt" };
  }
  const wurzel = doc.documentElement;
  if (!wurzel || doc.getElementsByTagName("parsererror").length > 0 || wurzel.localName !== "gpx") {
    return { fehler: "kaputt" };
  }

  const tracks = Array.from(wurzel.getElementsByTagNameNS("*", "trk"));
  const alle = tracks.map((trk) => ({ trk, punkte: kinder(trk, "trkseg").flatMap((seg) => kinder(seg, "trkpt")) }));
  if (alle.every((a) => a.punkte.length === 0)) return { fehler: "keineSpur" };

  const spuren: GpxSpur[] = [];
  for (const { trk, punkte } of alle) {
    const gelesen: GpxPunkt[] = [];
    for (const pt of punkte) {
      const latitude = Number(pt.getAttribute("lat"));
      const longitude = Number(pt.getAttribute("lon"));
      const zeitText = kinder(pt, "time")[0]?.textContent?.trim();
      const zeit = zeitText ? new Date(zeitText) : null;
      if (!zeit || Number.isNaN(zeit.getTime())) continue;
      if (!pt.getAttribute("lat") || !pt.getAttribute("lon")) continue;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
      gelesen.push({ latitude, longitude, zeit });
    }
    gelesen.sort((a, b) => a.zeit.getTime() - b.zeit.getTime());
    if (gelesen.length >= 2) {
      spuren.push({ name: kinder(trk, "name")[0]?.textContent?.trim() || null, punkte: gelesen });
    }
  }
  return spuren.length > 0 ? { spuren } : { fehler: "keineZeiten" };
}

/** Beginn, Ende, Länge und Dauer einer Spur für Auswahl und Vorschau. */
export function spurInfo(punkte: readonly GpxPunkt[]): { beginn: Date; ende: Date; laengeMeter: number; dauerSekunden: number } {
  const beginn = punkte[0].zeit;
  const ende = punkte[punkte.length - 1].zeit;
  return {
    beginn,
    ende,
    laengeMeter: estimateLengthMeters([...punkte]),
    dauerSekunden: Math.round((ende.getTime() - beginn.getTime()) / 1000),
  };
}

// ---------------------------------------------------------------------------
// Zuschnitt
// ---------------------------------------------------------------------------

/** nieNah: kein Punkt nahe am Ansatz (nach dem Legen); vorLegeEnde: die Datei hat keinen Punkt nach dem Ende des Legens; zuKurz: nach dem Zuschnitt keine Linie. */
export type ZuschnittFehler = "nieNah" | "vorLegeEnde" | "zuKurz";

/** Kleinster Abstand eines Punkts zur Linie (Meter), gerechnet in einer flachen Projektion um den Punkt - auf Fährtenlänge genau genug. */
function abstandZurLinie(p: Koordinate, linie: readonly Koordinate[]): number {
  if (linie.length === 1) return haversineMeters(p, linie[0]);
  const breite = Math.cos((p.latitude * Math.PI) / 180);
  const meterJeGrad = 111_320;
  const xy = (q: Koordinate) => [(q.longitude - p.longitude) * breite * meterJeGrad, (q.latitude - p.latitude) * meterJeGrad];
  let kleinster = Infinity;
  for (let i = 1; i < linie.length; i++) {
    const [ax, ay] = xy(linie[i - 1]);
    const [bx, by] = xy(linie[i]);
    const dx = bx - ax;
    const dy = by - ay;
    const laenge2 = dx * dx + dy * dy;
    const s = laenge2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / laenge2));
    kleinster = Math.min(kleinster, Math.hypot(ax + s * dx, ay + s * dy));
  }
  return kleinster;
}

/**
 * Schneidet eine Hundespur auf den Ablauf zu: Beginn ist der Punkt, an dem der Hund dem Ansatz (erster gelegter
 * Punkt) am nächsten kommt, sobald er höchstens {@link ZUSCHNITT_ANSATZ_METER} davon entfernt ist. Ende ist beim
 * letzten Besuch am Ende der Linie der Punkt, der ihm am nächsten liegt; kam der Hund nie dorthin, der letzte Punkt
 * höchstens {@link ZUSCHNITT_LINIE_METER} von der gelegten Linie. So zählen der Weg zum Ansatz und der Rückweg
 * nicht als Abweichung. `legeEnde` ist das Ende des Legens: Punkte davor zählen nicht als Beginn.
 */
export function schneideZu(
  spur: readonly GpxPunkt[],
  gelegt: readonly Koordinate[],
  legeEnde: Date | null,
): { punkte: GpxPunkt[] } | { fehler: ZuschnittFehler } {
  if (gelegt.length === 0) return { fehler: "nieNah" };
  // Erst ab dem Ende des Legens suchen: Der Hund kann vorher in Ansatznähe gewesen sein (beim Legen dabei).
  const ab = legeEnde ? spur.findIndex((p) => p.zeit.getTime() >= legeEnde.getTime()) : 0;
  if (ab < 0) return { fehler: "vorLegeEnde" };
  const gefunden = spur.slice(ab).findIndex((p) => haversineMeters(p, gelegt[0]) <= ZUSCHNITT_ANSATZ_METER);
  if (gefunden < 0) return { fehler: "nieNah" };
  const ansatz = gelegt[0];
  const ziel = gelegt[gelegt.length - 1];
  let beginn = ab + gefunden;
  for (let i = beginn + 1; i < spur.length && haversineMeters(spur[i], ansatz) <= ZUSCHNITT_ANSATZ_METER; i++) {
    if (haversineMeters(spur[i], ansatz) < haversineMeters(spur[beginn], ansatz)) beginn = i;
  }

  let ende = spur.length - 1;
  while (ende > beginn && haversineMeters(spur[ende], ziel) > ZUSCHNITT_LINIE_METER) ende--;
  if (ende > beginn) {
    for (let i = ende - 1; i > beginn && haversineMeters(spur[i], ziel) <= ZUSCHNITT_LINIE_METER; i--) {
      if (haversineMeters(spur[i], ziel) < haversineMeters(spur[ende], ziel)) ende = i;
    }
  } else {
    ende = spur.length - 1;
    while (ende > beginn && abstandZurLinie(spur[ende], gelegt) > ZUSCHNITT_LINIE_METER) ende--;
  }
  if (ende <= beginn) return { fehler: "zuKurz" };
  return { punkte: spur.slice(beginn, ende + 1) };
}

// ---------------------------------------------------------------------------
// Übernehmen
// ---------------------------------------------------------------------------

/** Quelle "aus GPX-Datei" im Ablauf (WalkRunSource.GpxImport im Backend). */
export const ABLAUF_QUELLE_GPX = 1;

/** Erst nach dem Legen und nur kurz danach: Die Frist am Beginn prüft der Server, hier nur die Anzeige der Schaltfläche. */
export function kannAblaufImportieren(ende: Date | null, jetzt: number = Date.now()): boolean {
  return ende !== null && jetzt - ende.getTime() <= IMPORT_FRIST_TAGE * 24 * 60 * 60 * 1000;
}

/**
 * Der Körper für POST /api/gps-tracks/{id}/walk-runs: Punkte mindestens eine Sekunde auseinander (und
 * höchstens {@link MAX_PUNKTE_JE_ABLAUF}, gleichmäßig ausgedünnt), ohne Genauigkeit - ein GPX-Punkt hat keine.
 */
export function ablaufAnfrage(punkte: readonly GpxPunkt[]) {
  let dicht: GpxPunkt[] = [];
  for (const p of punkte) {
    const letzter = dicht[dicht.length - 1];
    if (!letzter || p.zeit.getTime() - letzter.zeit.getTime() >= MIN_ABSTAND_SEKUNDEN * 1000) dicht.push(p);
  }
  if (dicht.length > MAX_PUNKTE_JE_ABLAUF) {
    const schritt = dicht.length / MAX_PUNKTE_JE_ABLAUF;
    dicht = Array.from({ length: MAX_PUNKTE_JE_ABLAUF }, (_, i) => dicht[Math.floor(i * schritt)]);
  }
  return {
    lengthMeters: estimateLengthMeters(dicht),
    comment: null,
    points: dicht.map((p) => ({ latitude: p.latitude, longitude: p.longitude, timestamp: p.zeit.toISOString(), accuracy: null })),
    source: ABLAUF_QUELLE_GPX,
  };
}
