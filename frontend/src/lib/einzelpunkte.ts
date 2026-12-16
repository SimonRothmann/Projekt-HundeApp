/**
 * Punkte je Übung im Prüfungsergebnis (Paket PE1) - als reine Funktionen, damit die Eingabe bei der
 * eigenen Leistung und bei der Vereinsprüfung, die Anzeige und die Ergebnisliste dasselbe meinen.
 * Die Übungen (nur die mit Punkten, in der Fassung vom Prüfungstag) und alle Rechte liefert der Server.
 */

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

export type PruefungsUebung = {
  regulationExerciseId: string;
  exerciseId: string;
  name: string;
  nameEn: string | null;
  maxPoints: number;
};

export type UebungPunkte = { regulationExerciseId: string; points: number };

/** Antwort von GET api/goals/{id}/uebungsergebnisse. */
export type Uebungsergebnisse = { uebungen: PruefungsUebung[]; punkte: UebungPunkte[] };

/** Antwort von GET api/clubs/{clubId}/exams/{examId}/uebungsergebnisse. */
export type PruefungsUebungsergebnisse = {
  /** Je Prüfungsordnung die Übungen der Fassung vom Prüfungstag. */
  uebungen: Record<string, PruefungsUebung[]>;
  punkte: { entryId: string; regulationExerciseId: string; points: number }[];
};

/** Eingabefelder als Text, je Übung (RegulationExerciseId); leer = nicht eingetragen. */
export type EinzelpunkteWerte = Record<string, string>;

export function werteAusPunkte(punkte: readonly UebungPunkte[]): EinzelpunkteWerte {
  return Object.fromEntries(punkte.map((p) => [p.regulationExerciseId, String(p.points)]));
}

function zahl(text: string | undefined): number | null {
  const s = (text ?? "").trim();
  return s === "" ? null : Number(s);
}

/** Fehlermeldung zu den Eingaben (ganze Zahl von 0 bis zur Höchstpunktzahl der Übung), sonst null. */
export function pruefeEinzelpunkte(t: Uebersetzer, werte: EinzelpunkteWerte, uebungen: readonly PruefungsUebung[]): string | null {
  for (const u of uebungen) {
    const n = zahl(werte[u.regulationExerciseId]);
    if (n === null) continue;
    if (!Number.isInteger(n) || n < 0 || n > u.maxPoints) {
      return t("Die Punkte müssen bei jeder Übung zwischen 0 und dem Höchstwert liegen.");
    }
  }
  return null;
}

/** Die eingetragenen Übungen für den Server (leere Felder fehlen); nur nach erfolgreicher Prüfung aufrufen. */
export function punkteAusWerten(werte: EinzelpunkteWerte, uebungen: readonly PruefungsUebung[]): UebungPunkte[] {
  return uebungen.flatMap((u) => {
    const n = zahl(werte[u.regulationExerciseId]);
    return n === null ? [] : [{ regulationExerciseId: u.regulationExerciseId, points: n }];
  });
}

/** Summe der eingetragenen Punkte und ob zu jeder Übung etwas steht. */
export function summeEinzelpunkte(werte: EinzelpunkteWerte, uebungen: readonly PruefungsUebung[]): { summe: number; vollstaendig: boolean } {
  const eingetragen = punkteAusWerten(werte, uebungen);
  return {
    summe: eingetragen.reduce((s, p) => s + p.points, 0),
    vollstaendig: uebungen.length > 0 && eingetragen.length === uebungen.length,
  };
}

/** Hinweis, wenn die Summe vollständiger Einzelpunkte vom eingetragenen Gesamtergebnis abweicht - kein Fehler. */
export function abweichungHinweis(t: Uebersetzer, summe: { summe: number; vollstaendig: boolean }, gesamt: number | null): string | null {
  if (!summe.vollstaendig || gesamt === null || gesamt === summe.summe) return null;
  return t("Summe der Übungen {summe}, Gesamtergebnis {gesamt}", { summe: summe.summe, gesamt });
}

/** Anteil 0 bis 1 der Höchstpunktzahl. */
export function anteil(punkte: number, hoechstens: number): number {
  return hoechstens > 0 ? Math.min(1, Math.max(0, punkte / hoechstens)) : 0;
}

/** Balkenfarbe (farbsichere Ampel-Tokens): ab 80 % grün, ab 70 % gelb, darunter rot - die Zahl steht immer daneben. */
export function balkenKlasse(a: number): string {
  if (a >= 0.8) return "bg-ampel-balken-gruen";
  if (a >= 0.7) return "bg-ampel-balken-gelb";
  return "bg-ampel-balken-rot";
}
