import type { DogGender, DogPause, Goal } from "@/lib/types";
import { PAUSE_GRUND } from "@/lib/types";
import { heuteIso, plusTage, tagesnummer } from "@/lib/kalendertag";

/**
 * Schätzt die nächste Läufigkeit aus den eingetragenen Trainingspausen. Gezählt
 * wird von Beginn zu Beginn. Wer den Grund einer Pause nicht geliefert bekommt
 * (betreuende Trainer:in), bekommt damit von selbst auch keine Schätzung.
 */

/** Hündinnen werden im Schnitt etwa alle sechs bis sieben Monate läufig. */
const UEBLICHER_ABSTAND = 200;
/** Näher beieinander: derselbe Durchgang, nur geteilt eingetragen. */
const GLEICHE_LAEUFIGKEIT = 60;
/** So lange nach dem spätesten Beginn kann ein Prüfungstermin noch hineinfallen. */
const DAUER = 21;

export type Laeufigkeitsschaetzung = {
  /** Frühester und spätester geschätzter Beginn (JJJJ-MM-TT). */
  von: string;
  bis: string;
  /** Eingetragene Läufigkeiten. */
  anzahl: number;
  /** false = kein eigener Abstand, gerechnet mit dem üblichen. */
  eigeneAbstaende: boolean;
};

export function schaetzeLaeufigkeit(
  pausen: readonly Pick<DogPause, "reason" | "startDate">[],
  geschlecht: DogGender,
  heute: string = heuteIso(),
): Laeufigkeitsschaetzung | null {
  if (geschlecht !== 1) return null;

  const beginne: number[] = [];
  const eingetragen = pausen
    .filter((p) => p.reason === PAUSE_GRUND.Laeufig && p.startDate <= heute)
    .map((p) => tagesnummer(p.startDate))
    .sort((a, b) => a - b);
  for (const tag of eingetragen) {
    if (beginne.length === 0 || tag - beginne[beginne.length - 1] >= GLEICHE_LAEUFIGKEIT) beginne.push(tag);
  }
  if (beginne.length === 0) return null;

  // Unter 100 oder über 420 Tagen stimmt etwas nicht, meist fehlt dazwischen ein Eintrag.
  const abstaende = beginne
    .slice(1)
    .map((tag, i) => tag - beginne[i])
    .filter((a) => a >= 100 && a <= 420)
    .slice(-4)
    .sort((a, b) => a - b);

  let abstand = UEBLICHER_ABSTAND;
  let spanne = 30;
  if (abstaende.length > 0) {
    const mitte = abstaende.length / 2;
    abstand = Math.round((abstaende[Math.floor(mitte)] + abstaende[Math.ceil(mitte) - 1]) / 2);
    spanne = Math.min(30, Math.max(14, Math.ceil((abstaende[abstaende.length - 1] - abstaende[0]) / 2)));
  }

  const erwartet = plusTage("1970-01-01", beginne[beginne.length - 1] + abstand);
  const bis = plusTage(erwartet, spanne);
  // Ganz vorbei (nichts mehr eingetragen, kastriert, vergessen): lieber nichts als weiterzählen.
  if (bis < heute) return null;
  return { von: plusTage(erwartet, -spanne), bis, anzahl: beginne.length, eigeneAbstaende: abstaende.length > 0 };
}

/** Der früheste noch kommende Prüfungstermin, der in die geschätzte Läufigkeit fallen kann. */
export function pruefungInLaeufigkeit(
  schaetzung: Pick<Laeufigkeitsschaetzung, "von" | "bis">,
  ziele: readonly Pick<Goal, "status" | "targetDate">[],
  heute: string = heuteIso(),
): string | null {
  const ab = schaetzung.von > heute ? schaetzung.von : heute;
  const bis = plusTage(schaetzung.bis, DAUER);
  const termine = ziele
    .filter((z) => z.status === 0)
    .map((z) => z.targetDate.slice(0, 10))
    .filter((tag) => tag >= ab && tag <= bis)
    .sort();
  return termine[0] ?? null;
}
