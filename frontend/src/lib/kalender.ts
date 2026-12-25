import { heuteIso, plusTage, tagesnummer } from "@/lib/kalendertag";
import { istAppleGeraet } from "@/lib/push";
import type { GroupTrainingSession } from "@/lib/types";

/**
 * Ein Termin des Vereins als Kalendereintrag (iCalendar, RFC 5545): Gruppentraining, Vereinstermin,
 * Prüfungstag, Arbeitseinsatz - mit Uhrzeit oder ganztägig.
 *
 * Bewusst von Hand gebaut statt mit einer Bibliothek: Gebraucht wird ein Termin
 * ohne Zeitzonenbeschreibung (Start und Ende in UTC) und ohne Erinnerung, dazu die
 * eigenen Trainingstage als wöchentliche Serie (trainingstageIcs). Das sind wenige
 * Zeilen Format, die hier an einer Stelle stehen und getestet sind. Es gibt auch keinen Abo-Feed: Die Datei ist eine
 * Momentaufnahme; wird der Termin später verschoben, bleibt der Eintrag im
 * Kalender stehen, bis man ihn selbst ändert.
 *
 * Die Datei enthält keine Personendaten - weder Namen der Trainer:innen noch
 * die Zu- und Absagen -, nur Titel, Zeit, Ort und Dauer.
 */

export type KalenderTermin = {
  /**
   * Wird zur Kennung "{id}@dogity": derselbe Termin ersetzt sich beim erneuten Import. Gruppentermine
   * tragen ihre nackte Kennung (so bleiben bereits importierte Einträge dieselben), die übrigen Arten
   * "{art}-{id}" - eine Prüfung und ein Gruppentermin können so nie dieselbe Kennung haben.
   */
  id: string;
  /** "{Gruppe}: Gruppentraining" - bereits übersetzt vom Aufrufer. */
  titel: string;
  ort: string | null;
  beschreibung: string;
  /** Dateiname vor dem Datum ("Vereinstermin-2026-12-05.ics"), nur sichere Zeichen; Vorgabe "Gruppentraining". */
  dateiPraefix?: string;
} & (
  | {
      /** Start als ISO-Zeitpunkt. */
      startsAt: string;
      durationMinutes: number;
      ganztagsTag?: undefined;
    }
  | {
      /** Ganztägig: der Kalendertag "JJJJ-MM-TT" (Vereinszeit); die Datei nennt nur den Tag, keine Uhrzeit. */
      ganztagsTag: string;
      startsAt?: undefined;
      durationMinutes?: undefined;
    }
);

const CRLF = "\r\n";
/** RFC 5545, 3.1: Zeilen sind höchstens 75 Oktette lang (ohne den Zeilenumbruch). */
const MAX_OKTETTE = 75;

const utf8 = new TextEncoder();
const oktette = (text: string) => utf8.encode(text).length;

/**
 * Maskiert einen TEXT-Wert (RFC 5545, 3.3.11): Backslash, Semikolon und Komma
 * bekommen einen Backslash, Zeilenumbrüche werden zu "\n".
 */
export function maskiereIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * Bricht eine Zeile nach 75 Oktetten um (RFC 5545, 3.1): Die Fortsetzung
 * beginnt mit einem Leerzeichen, das selbst zur Länge zählt.
 *
 * Gemessen wird in UTF-8-Oktetten, nicht in Zeichen - ein Umlaut sind zwei,
 * ein Emoji vier. Geschnitten wird nie mitten in einem Zeichen, sonst käme
 * beim Zusammensetzen Unsinn heraus; dafür läuft die Schleife über ganze
 * Codepoints (for…of), nicht über UTF-16-Einheiten.
 */
export function faltIcsZeile(zeile: string): string {
  if (oktette(zeile) <= MAX_OKTETTE) return zeile;

  const teile: string[] = [];
  let aktuell = "";
  let laenge = 0;
  for (const zeichen of zeile) {
    const breite = oktette(zeichen);
    // Fortsetzungszeilen haben ein führendes Leerzeichen, also 74 Oktette Platz.
    const platz = teile.length === 0 ? MAX_OKTETTE : MAX_OKTETTE - 1;
    if (laenge + breite > platz) {
      teile.push(aktuell);
      aktuell = "";
      laenge = 0;
    }
    aktuell += zeichen;
    laenge += breite;
  }
  teile.push(aktuell);
  return teile.join(CRLF + " ");
}

/** "20261005T163000Z" - der Zeitpunkt in UTC, wie ihn DTSTART/DTEND verlangen. */
export function icsZeitpunkt(zeit: Date): string {
  return zeit.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Baut die Datei. `jetzt` ist nur für DTSTAMP (Zeitpunkt der Erzeugung) da und
 * macht den Aufruf in Tests reproduzierbar.
 */
export function erzeugeIcs(termin: KalenderTermin, jetzt: Date = new Date()): string {
  // Ganztägig: DATE-Werte, das Ende ist exklusiv, also der Folgetag (RFC 5545, 3.6.1).
  const zeit = termin.ganztagsTag !== undefined
    ? [
        `DTSTART;VALUE=DATE:${termin.ganztagsTag.replace(/-/g, "")}`,
        `DTEND;VALUE=DATE:${plusTage(termin.ganztagsTag, 1).replace(/-/g, "")}`,
      ]
    : (() => {
        const start = new Date(termin.startsAt);
        const ende = new Date(start.getTime() + Math.max(1, termin.durationMinutes) * 60_000);
        return [`DTSTART:${icsZeitpunkt(start)}`, `DTEND:${icsZeitpunkt(ende)}`];
      })();

  return kalenderDatei([
    `UID:${termin.id}@dogity`,
    `DTSTAMP:${icsZeitpunkt(jetzt)}`,
    ...zeit,
    `SUMMARY:${maskiereIcsText(termin.titel)}`,
    ...(termin.ort ? [`LOCATION:${maskiereIcsText(termin.ort)}`] : []),
    `DESCRIPTION:${maskiereIcsText(termin.beschreibung)}`,
  ]);
}

function kalenderDatei(ereignis: string[]): string {
  const zeilen = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dogity//Gruppentraining//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    ...ereignis,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  // Auch die letzte Zeile endet mit CRLF: Das Format kennt keine Zeile ohne.
  return zeilen.map(faltIcsZeile).join(CRLF) + CRLF;
}

/** So lange läuft die Serie der Trainingstage: lang genug für eine Gewohnheit, ohne den Kalender auf Dauer zu füllen. */
export const TRAININGSTAGE_WOCHEN = 12;
const WOCHENTAGE = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/**
 * Die Trainingstage eines Hundes als wöchentliche Serie ab morgen, mit Erinnerung wie bei Dogity selbst: zwei Stunden
 * vorher, ohne Uhrzeit um 9 Uhr. Die Zeiten stehen ohne Zeitzone, damit 18 Uhr auch nach der Zeitumstellung 18 Uhr
 * bleibt. `tage` ist die Maske des Trainingsrhythmus (Mo = 1 ... So = 64) und nicht leer.
 */
export function trainingstageIcs(
  serie: { hundId: string; titel: string; beschreibung: string; tage: number; stunde: number | null },
  jetzt: Date = new Date(),
): string {
  const gewaehlt = (index: number) => (serie.tage & (1 << index)) !== 0;
  // Der 1.1.1970 (Tagesnummer 0) war ein Donnerstag.
  const wochentag = (tag: string) => (tagesnummer(tag) + 3) % 7;
  let start = plusTage(heuteIso(jetzt.getTime()), 1);
  for (let i = 0; i < 6 && !gewaehlt(wochentag(start)); i++) start = plusTage(start, 1);

  const { stunde } = serie;
  const art = stunde === null ? ";VALUE=DATE" : "";
  const wert = (tag: string, minute = "00") => tag.replace(/-/g, "") + (stunde === null ? "" : `T${String(stunde).padStart(2, "0")}${minute}00`);
  return kalenderDatei([
    `UID:trainingstage-${serie.hundId}@dogity`,
    `DTSTAMP:${icsZeitpunkt(jetzt)}`,
    `DTSTART${art}:${wert(start)}`,
    `DTEND${art}:${stunde === null ? wert(plusTage(start, 1)) : wert(start, "30")}`,
    `RRULE:FREQ=WEEKLY;UNTIL=${wert(plusTage(start, TRAININGSTAGE_WOCHEN * 7 - 1))};BYDAY=${WOCHENTAGE.filter((_, i) => gewaehlt(i)).join(",")}`,
    `SUMMARY:${maskiereIcsText(serie.titel)}`,
    `DESCRIPTION:${maskiereIcsText(serie.beschreibung)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${maskiereIcsText(serie.titel)}`,
    `TRIGGER:${stunde === null ? "PT9H" : "-PT2H"}`,
    "END:VALARM",
  ]);
}

/** Nur geplante Termine, die noch nicht begonnen haben, gehören in den Kalender. */
export function kannInKalender(termin: Pick<GroupTrainingSession, "status" | "startsAt">, jetzt: number = Date.now()): boolean {
  return termin.status === 0 && new Date(termin.startsAt).getTime() > jetzt;
}

/**
 * Dateiname mit Datum, nur aus sicheren Zeichen ("Gruppentraining-2026-10-05.ics").
 * Der Tag in Ortszeit - so steht der Termin auch im Kalender.
 */
export function icsDateiname(startsAt: string, praefix = "Gruppentraining"): string {
  const tag = heuteIso(new Date(startsAt).getTime());
  return `${praefix}-${tag}.ics`;
}

/** "geoeffnet": Das Gerät zeigt den Eintrag selbst an. "geladen": Die Datei liegt bei den Downloads und will geöffnet werden. */
export type KalenderErgebnis = "geoeffnet" | "geladen";

/** Übergibt den Termin dem Kalender des Geräts. */
export function inKalenderUebergeben(termin: KalenderTermin): KalenderErgebnis {
  const praefix = termin.dateiPraefix ?? "Gruppentraining";
  const name = termin.ganztagsTag !== undefined ? `${praefix}-${termin.ganztagsTag}.ics` : icsDateiname(termin.startsAt, praefix);
  return kalenderdateiUebergeben(erzeugeIcs(termin), name);
}

/**
 * Safari am iPhone und iPad zeigt eine Kalenderdatei hinter einem einfachen Link sofort als Eintrag mit "Zum Kalender
 * hinzufügen" - aber nur ohne `download`. Das Teilen-Blatt hilft dort nicht, es bietet den Kalender gar nicht an.
 * Alle anderen laden die Datei herunter und öffnen sie von dort.
 */
export function oeffnetKalenderSelbst(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return istAppleGeraet(userAgent, platform, maxTouchPoints) && !/CriOS|FxiOS|EdgiOS/.test(userAgent);
}

export function kalenderdateiUebergeben(inhalt: string, name: string): KalenderErgebnis {
  const selbst = oeffnetKalenderSelbst(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  const adresse = URL.createObjectURL(new File([inhalt], name, { type: "text/calendar" }));
  try {
    const anker = document.createElement("a");
    anker.href = adresse;
    if (!selbst) anker.download = name;
    document.body.appendChild(anker);
    anker.click();
    anker.remove();
  } finally {
    // Nicht sofort freigeben: Manche Browser lesen die Adresse erst nach dem Klick.
    setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
  }
  return selbst ? "geoeffnet" : "geladen";
}
