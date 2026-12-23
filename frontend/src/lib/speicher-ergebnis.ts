import { inhaltsSchluessel } from "@/lib/eintragen";
import { plusTage } from "@/lib/kalendertag";
import { wochentagVon } from "@/lib/termin-serie";
import { letzteStaende } from "@/lib/training-vorschlag";
import type { TrainingSession } from "@/lib/types";
import { STEIGERN_AB } from "@/lib/uebungs-tipps";

type Uebung = Pick<TrainingSession["exercises"][number], "exerciseName" | "exerciseNameEn">;

/** Was die Kurzmeldung nach dem Speichern zeigt - ein Ergebnis, kein Lob und keine Serie. */
export type SpeicherErgebnis =
  | { art: "erstes" }
  /** Eine Übung lief jetzt oft genug hintereinander gut für die nächste Stufe (steigerungZu) - nur beim Erreichen, nicht jedes Mal. */
  | { art: "stufe"; uebung: Uebung }
  /** Beim letzten Mal lief sie nicht gut, heute schon. */
  | { art: "besser"; uebung: Uebung }
  | { art: "woche"; trainings: number; minuten: number };

/**
 * @param einheiten die Einheiten des Hundes von vor dem Speichern; null = unbekannt, dann kein Ergebnis
 * @param gespeichert die Antwort des Servers - kann eine vorhandene Einheit sein (gleicher Tag wird zusammengeführt)
 * @param heute JJJJ-MM-TT
 */
export function speicherErgebnis(
  einheiten: readonly TrainingSession[] | null | undefined,
  gespeichert: Pick<TrainingSession, "id" | "date" | "durationMinutes" | "exercises">,
  heute: string,
): SpeicherErgebnis | null {
  if (!einheiten) return null;
  if (einheiten.length === 0) return { art: "erstes" };
  const wochentag = wochentagVon(heute);
  if (wochentag === null) return null;
  const montag = plusTage(heute, -((wochentag + 6) % 7));
  if (gespeichert.date < montag) return null;
  const vorher = letzteStaende(einheiten);
  const nachher = letzteStaende([gespeichert, ...einheiten.filter((e) => e.id !== gespeichert.id)]);
  const uebung = gespeichert.exercises.find((u) => {
    const schluessel = inhaltsSchluessel(u.exerciseId, u.exerciseName);
    return (vorher.get(schluessel)?.gutInFolge ?? 0) < STEIGERN_AB && nachher.get(schluessel)!.gutInFolge >= STEIGERN_AB;
  });
  if (uebung) return { art: "stufe", uebung };
  const besser = gespeichert.exercises.find((u) => {
    const schluessel = inhaltsSchluessel(u.exerciseId, u.exerciseName);
    return vorher.get(schluessel)?.sitzt === false && nachher.get(schluessel)!.sitzt;
  });
  if (besser) return { art: "besser", uebung: besser };
  const woche = [gespeichert, ...einheiten.filter((e) => e.id !== gespeichert.id && e.date >= montag)];
  return { art: "woche", trainings: woche.length, minuten: woche.reduce((summe, e) => summe + e.durationMinutes, 0) };
}
