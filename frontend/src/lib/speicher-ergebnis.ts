import { plusTage } from "@/lib/kalendertag";
import { wochentagVon } from "@/lib/termin-serie";
import type { TrainingSession } from "@/lib/types";

/** Was die Kurzmeldung nach dem Speichern zeigt - ein Ergebnis, kein Lob und keine Serie. */
export type SpeicherErgebnis = { art: "erstes" } | { art: "woche"; trainings: number; minuten: number };

/**
 * @param einheiten die Einheiten des Hundes von vor dem Speichern; null = unbekannt, dann kein Ergebnis
 * @param gespeichert die Antwort des Servers - kann eine vorhandene Einheit sein (gleicher Tag wird zusammengeführt)
 * @param heute JJJJ-MM-TT
 */
export function speicherErgebnis(
  einheiten: readonly TrainingSession[] | null | undefined,
  gespeichert: Pick<TrainingSession, "id" | "date" | "durationMinutes">,
  heute: string,
): SpeicherErgebnis | null {
  if (!einheiten) return null;
  if (einheiten.length === 0) return { art: "erstes" };
  const wochentag = wochentagVon(heute);
  if (wochentag === null) return null;
  const montag = plusTage(heute, -((wochentag + 6) % 7));
  if (gespeichert.date < montag) return null;
  const woche = [gespeichert, ...einheiten.filter((e) => e.id !== gespeichert.id && e.date >= montag)];
  return { art: "woche", trainings: woche.length, minuten: woche.reduce((summe, e) => summe + e.durationMinutes, 0) };
}
