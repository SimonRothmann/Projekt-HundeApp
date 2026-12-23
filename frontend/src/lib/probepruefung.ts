import { katalogZeile, sammelWerte, type EintragZeile, type Werte } from "@/lib/eintragen";
import type { Sprache } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import type { RegulationExerciseInfo } from "@/lib/types";

/**
 * Probeprüfung: die Übungen einer Prüfungsordnung der Reihe nach mit Punkten durchgehen und als normales
 * Training speichern. Aus den Punkten wird die Bewertung im Tagebuch, damit rechnen Prüfungsreife und
 * Trainingsplan mit. Kein eigener Datensatz: Das Ergebnis steht in den Notizen des Trainings.
 */

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

export type ProbeUebung = Pick<RegulationExerciseInfo, "exerciseId" | "exerciseName" | "exerciseNameEn" | "maxPoints">;

/** Eingaben je Übung (exerciseId): Punkte als Text; bei Übungen ohne Punkte "ja" oder "nein". Leer = nicht gezeigt. */
export type ProbeWerte = Record<string, string>;

/** Was das Eintragen-Fenster schon ausgefüllt bekommt. */
export type EintragEntwurf = { zeilen: EintragZeile[]; notiz: string; /** Minuten; fehlt sie, gilt die übliche Vorgabe. */ dauer?: number; /** Geschaffte Übungen hintereinander ohne Belohnung. */ ohneBelohnung?: number };

/** Punkte einer Übung; null = leer. NaN, wenn der Text keine Zahl ist. Das Komma geht wie der Punkt. */
function punkte(text: string | undefined): number | null {
  const s = (text ?? "").trim().replace(",", ".");
  return s === "" ? null : Number(s);
}

/** Ganze oder halbe Punkte von 0 bis zum Höchstwert - Richter:innen vergeben auch halbe. */
export function istGueltigePunktzahl(text: string | undefined, hoechstens: number): boolean {
  const n = punkte(text);
  return n === null || (Number.isInteger(n * 2) && n >= 0 && n <= hoechstens);
}

/**
 * Aus Punkten die Bewertung im Tagebuch. Die Stufen folgen den Prädikaten der FCI (ab 90 % sehr gut, ab 80 % gut,
 * ab 70 % befriedigend und damit bestanden) - eine Faustregel, die Ordnungen rechnen im Einzelnen verschieden.
 */
export function werteAusPunkten(erreicht: number, hoechstens: number): Werte {
  const a = erreicht / hoechstens;
  return { rating: a >= 0.9 ? 5 : a >= 0.8 ? 4 : a >= 0.7 ? 3 : a >= 0.5 ? 2 : 1, success: a >= 0.7 };
}

/** "13,5" bzw. "13.5", ganze Punkte ohne Nachkommastelle. */
export function punkteZahl(wert: number, sprache: Sprache): string {
  return wert.toLocaleString(ortsformat(sprache), { maximumFractionDigits: 1 });
}

/** Zwischenstand: Punkte und Höchstpunkte der Übungen, zu denen schon etwas eingetragen ist. */
export function zwischenstand(uebungen: readonly ProbeUebung[], werte: ProbeWerte): { punkte: number; hoechstens: number; gezeigt: number; gueltig: boolean } {
  let summe = 0;
  let hoechstens = 0;
  let gezeigt = 0;
  let gueltig = true;
  for (const u of uebungen) {
    if (!werte[u.exerciseId]?.trim()) continue;
    gezeigt += 1;
    if (u.maxPoints === 0) continue;
    if (istGueltigePunktzahl(werte[u.exerciseId], u.maxPoints)) summe += punkte(werte[u.exerciseId]) ?? 0;
    else gueltig = false;
    hoechstens += u.maxPoints;
  }
  return { punkte: summe, hoechstens, gezeigt, gueltig };
}

/** Der Entwurf fürs Eintragen-Fenster: je gezeigter Übung eine Zeile, das Ergebnis als Notiz. Nur mit gültigen Punkten aufrufen. */
export function entwurfAusProbe(t: Uebersetzer, sprache: Sprache, pruefung: string, uebungen: readonly ProbeUebung[], werte: ProbeWerte): EintragEntwurf {
  const stand = zwischenstand(uebungen, werte);
  const punkteSatz = (n: number, max: number) => t("{punkte} von {max} Punkten", { punkte: punkteZahl(n, sprache), max });
  const zeilen = uebungen.flatMap((u) => {
    const wert = werte[u.exerciseId]?.trim();
    if (!wert) return [];
    const zeile = katalogZeile({ id: u.exerciseId, name: u.exerciseName, nameEn: u.exerciseNameEn });
    if (u.maxPoints === 0) return [{ ...zeile, eigeneWerte: sammelWerte(wert === "ja" ? "gut" : "maessig") }];
    const n = punkte(wert) ?? 0;
    return [{ ...zeile, eigeneWerte: werteAusPunkten(n, u.maxPoints), notes: punkteSatz(n, u.maxPoints) }];
  });
  const teile = [
    stand.hoechstens > 0 ? punkteSatz(stand.punkte, stand.hoechstens) : null,
    stand.gezeigt < uebungen.length ? t("{n} von {gesamt} Übungen", { n: stand.gezeigt, gesamt: uebungen.length }) : null,
  ].filter(Boolean);
  return { zeilen, notiz: `${t("Probeprüfung {pruefung}", { pruefung })}${teile.length > 0 ? `: ${teile.join(", ")}` : ""}` };
}
