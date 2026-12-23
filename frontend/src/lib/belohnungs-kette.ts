import { inhaltsSchluessel } from "@/lib/eintragen";
import { gehtZwischendurch, letzteStaende, type KettenUebung } from "@/lib/training-vorschlag";
import type { Exercise, RegulationExerciseInfo, TrainingSession } from "@/lib/types";

/**
 * "Hintereinander ohne Belohnung": In der Prüfung kommt minutenlang keine, also wird die Strecke bis zur Belohnung
 * langsam länger. Die Belohnung kommt immer, nur später.
 */

const ANFANG = 2;

/** Wie viele am jüngsten Tag mit Kette geklappt haben; null, wenn noch nie festgehalten. */
function zuletztGeschafft(sessions: readonly TrainingSession[]): number | null {
  const mit = sessions.filter((s) => s.rewardFreeExercises);
  if (mit.length === 0) return null;
  const tag = mit.map((s) => s.date).sort().at(-1);
  return Math.max(...mit.filter((s) => s.date === tag).map((s) => s.rewardFreeExercises!));
}

/**
 * Die Übungen für heute, in Prüfungsreihenfolge: nur, was beim letzten Mal gut lief und ohne Gerät, Fährte und
 * Schutzdienst geht. Beim ersten Mal zwei, sonst eine mehr als zuletzt geschafft. Unter zwei passenden: null.
 */
export function kettenVorschlag(
  pruefung: readonly RegulationExerciseInfo[],
  sessions: readonly TrainingSession[] | null,
  katalog: (exerciseId: string) => Pick<Exercise, "category"> | undefined,
): KettenUebung[] | null {
  const staende = letzteStaende(sessions);
  const passend = pruefung.filter((u) => {
    const uebung = katalog(u.exerciseId);
    return uebung && gehtZwischendurch(u.exerciseName, uebung.category) && staende.get(inhaltsSchluessel(u.exerciseId, u.exerciseName))?.sitzt;
  });
  if (passend.length < ANFANG) return null;
  const zuletzt = zuletztGeschafft(sessions ?? []);
  const laenge = zuletzt === null ? ANFANG : Math.max(ANFANG, zuletzt + 1);
  return passend.slice(0, laenge).map((u) => ({ exerciseId: u.exerciseId, name: u.exerciseName, nameEn: u.exerciseNameEn ?? null }));
}
