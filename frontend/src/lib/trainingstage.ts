import { plusTage } from "@/lib/kalendertag";
import { wochentagVon } from "@/lib/termin-serie";
import { aktuellePause } from "@/lib/pausen";
import type { DashboardHund, Dog, LetztesTraining } from "@/lib/types";

/**
 * Welchen Hund die Startseite nach dem Training anspricht - reine Regeln zu den Karten "Wann trainiert ihr
 * wieder?" und "Weitermachen" und zum Schnellzugriff am App-Symbol (docs/ERSTSTART.md).
 */

/** So lange nach dem letzten Training fragt die Startseite noch nach den Trainingstagen. */
export const TRAININGSTAGE_BIS_TAGE = 14;
/** So lange steht "Weitermachen". */
export const WEITERMACHEN_BIS_TAGE = 30;

export type HundStand = {
  dog: Dog;
  /** Fehlt, wenn die Antwort aus dem Lesecache von vor diesen Feldern stammt. */
  lastTraining?: LetztesTraining | null;
  hasTrainingRhythm?: boolean;
  /** Gewählte Trainingstage als Bitmaske (Mo = 1 ... So = 64). */
  trainingDays?: number;
};

export function hundStaende(hunde: readonly DashboardHund[]): HundStand[] {
  return hunde.map(({ dog, lastTraining, hasTrainingRhythm, trainingDays }) => ({ dog, lastTraining, hasTrainingRhythm, trainingDays }));
}

/** Der nächste gewählte Trainingstag: heute, solange heute noch nichts eingetragen ist; null ohne Tage und in einer Pause. */
export function naechsterTrainingstag({ dog, lastTraining, trainingDays }: HundStand, heute: string): string | null {
  if (!trainingDays || dog.archivedAt || aktuellePause(dog, heute)) return null;
  const ab = lastTraining?.date === heute ? 1 : 0;
  for (let i = ab; i < ab + 7; i++) {
    const tag = plusTage(heute, i);
    if (trainingDays & (1 << (((wochentagVon(tag) ?? 0) + 6) % 7))) return tag;
  }
  return null;
}

/** Für welchen Hund "Training starten" steht und welcher Trainingstag dabeisteht: erst der, der heute dran ist, sonst der zuletzt trainierte. */
export function startenHund(hunde: readonly HundStand[], heute: string): { dogId: string; trainingstag: string | null } | null {
  const heuteDran = hunde.find((h) => naechsterTrainingstag(h, heute) === heute);
  if (heuteDran) return { dogId: heuteDran.dog.id, trainingstag: heute };
  const dogId = schnellzugriff("training", hunde, [])?.dogId;
  const stand = hunde.find((h) => h.dog.id === dogId);
  return stand ? { dogId: stand.dog.id, trainingstag: naechsterTrainingstag(stand, heute) } : null;
}

/** Der nicht archivierte Hund mit dem jüngsten Training, oder null. */
export function zuletztTrainiert(hunde: readonly HundStand[]): (HundStand & { lastTraining: LetztesTraining }) | null {
  let bester: (HundStand & { lastTraining: LetztesTraining }) | null = null;
  for (const hund of hunde) {
    const { lastTraining } = hund;
    if (!lastTraining || hund.dog.archivedAt) continue;
    if (!bester || lastTraining.date > bester.lastTraining.date) bester = { ...hund, lastTraining };
  }
  return bester;
}

/** Für welchen Hund die Karte "Wann trainiert ihr wieder?" steht, oder null. */
export function trainingstageHund(
  hunde: readonly HundStand[],
  anzahlTermine: number,
  weggeklickt: (dogId: string) => boolean,
  heute: string,
): Dog | null {
  const hund = zuletztTrainiert(hunde);
  if (!hund || anzahlTermine > 0) return null;
  // `false` und nicht "falsy": Ohne die Angabe (alter Lesecache) keine Karte.
  if (hund.hasTrainingRhythm !== false) return null;
  if (hund.lastTraining.date < plusTage(heute, -TRAININGSTAGE_BIS_TAGE)) return null;
  if (aktuellePause(hund.dog, heute) || weggeklickt(hund.dog.id)) return null;
  return hund.dog;
}

/** Der Hund der Karte "Weitermachen": zuletzt trainiert, höchstens 30 Tage her und ohne aktives Ziel. */
export function weitermachenHund(
  hunde: readonly HundStand[],
  ohneZiel: readonly Pick<Dog, "id">[],
  heute: string,
): { hund: Dog; training: LetztesTraining } | null {
  const hund = zuletztTrainiert(hunde);
  if (!hund || hund.lastTraining.date < plusTage(heute, -WEITERMACHEN_BIS_TAGE)) return null;
  if (!ohneZiel.some((h) => h.id === hund.dog.id)) return null;
  return { hund: hund.dog, training: hund.lastTraining };
}

/** Im Gerät gemerkt, dass die Frage nach den Trainingstagen übersprungen wurde - im Merken-Fenster oder auf der Startseite. */
export function trainingstageSchluessel(dogId: string): string {
  return `dogity-rhythmus-uebersprungen-${dogId}`;
}

export type Schnellzugriff = { art: "training" | "faehrte"; dogId: string };

/**
 * Was der Parameter `eintragen` des Schnellzugriffs öffnet: den zuletzt trainierten, sonst ersten nicht
 * archivierten Hund - bei der Fährte nur unter den Hunden, die eine legen (leer, wenn der Bereich aus ist).
 */
export function schnellzugriff(
  parameter: string | null,
  hunde: readonly HundStand[],
  faehrtenHundeIds: readonly string[],
): Schnellzugriff | null {
  if (parameter !== "training" && parameter !== "faehrte") return null;
  const passende = hunde.filter((h) => !h.dog.archivedAt && (parameter === "training" || faehrtenHundeIds.includes(h.dog.id)));
  const hund = zuletztTrainiert(passende) ?? passende[0];
  return hund ? { art: parameter, dogId: hund.dog.id } : null;
}
