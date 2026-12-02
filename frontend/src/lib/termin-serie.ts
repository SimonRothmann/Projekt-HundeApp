/**
 * Vorbelegung der "Wöchentlichen Serie" im Termin-Formular.
 *
 * Reine Kalenderrechnung auf ISO-Daten ("2026-10-06"), gerechnet in
 * lib/kalendertag.ts: Ein Datum ohne Uhrzeit hat keine Zeitzone.
 */

import { plusTage } from "@/lib/kalendertag";

/** So viele Wochen läuft eine neue Serie vorbelegt - ein Quartal, das übliche Kursende. */
export const SERIE_STANDARD_WOCHEN = 12;

function tag(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Das Datum "von" plus die Standard-Laufzeit, als ISO-Datum; bei ungültiger Eingabe unverändert. */
export function serieStandardEnde(von: string): string {
  return tag(von) ? plusTage(von, SERIE_STANDARD_WOCHEN * 7) : von;
}

/** Wochentag eines ISO-Datums wie Date.getDay() (0 = Sonntag); null bei ungültiger Eingabe. */
export function wochentagVon(iso: string): number | null {
  return tag(iso)?.getUTCDay() ?? null;
}

/** Die Werte eines Serientermins, die sich für die ganze Serie ändern lassen (Uhrzeit "HH:mm", Dauer, Ort). */
export type SerienWerte = { time: string; durationMinutes: number; location: string };

/** Was an der Serie geändert werden soll; location "" = Ort entfernen. Ein nicht gesetztes Feld bleibt, wie es ist. */
export type SerienAenderung = { startTime?: string; durationMinutes?: number; location?: string };

/** Nur das, was sich gegenüber dem Termin geändert hat; null, wenn nichts. */
export function serienAenderung(alt: SerienWerte, neu: SerienWerte): SerienAenderung | null {
  const aenderung: SerienAenderung = {};
  if (neu.time !== alt.time) aenderung.startTime = neu.time;
  if (neu.durationMinutes !== alt.durationMinutes) aenderung.durationMinutes = neu.durationMinutes;
  if (neu.location.trim() !== alt.location.trim()) aenderung.location = neu.location.trim();
  return Object.keys(aenderung).length > 0 ? aenderung : null;
}

/**
 * Die Uhrzeit "HH:mm" in Vereinszeit zu einer Eingabe in der Zeit des Geräts: Der Server legt die Serie nach der
 * Wanduhr in Deutschland fest, das Eingabefeld zeigt die Uhr des Geräts.
 */
export function vereinszeitUhr(datum: string, uhr: string): string {
  const d = new Date(`${datum}T${uhr}`);
  if (Number.isNaN(d.getTime())) return uhr;
  return new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}
