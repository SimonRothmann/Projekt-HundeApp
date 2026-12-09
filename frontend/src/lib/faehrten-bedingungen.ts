import type { ConditionFeature, DogTrackConditionNote } from "@/lib/types";
import { uebersetzbar } from "@/lib/i18n/sprachen";

/**
 * Bedingungen vergleichen (Paket F5): Beschriftungen und Sätze zu dem, was der Server berechnet
 * (StatsService.BerechneBedingungen). Der Server liefert Kennungen und Zahlen; hier entstehen die Wörter.
 */

type TextUebersetzer = (text: string, werte?: Record<string, string | number>) => string;

export const MERKMAL_NAMEN: Record<ConditionFeature, string> = {
  0: uebersetzbar("Untergrund"),
  1: uebersetzbar("Bodenzustand"),
  2: uebersetzbar("Temperatur"),
  3: uebersetzbar("Wind"),
  4: uebersetzbar("Liegezeit"),
};

// Kennungen der Bereiche (gleich wie im Backend); Untergrund und Bodenzustand kommen als deutscher Begriff.
const BEREICHE: Record<string, string> = {
  lt5: uebersetzbar("unter 5 °C"),
  "5-15": uebersetzbar("5–15 °C"),
  "15-25": uebersetzbar("15–25 °C"),
  gt25: uebersetzbar("über 25 °C"),
  lt10: uebersetzbar("unter 10 km/h"),
  "10-20": uebersetzbar("10–20 km/h"),
  gt20: uebersetzbar("über 20 km/h"),
  lt30: uebersetzbar("unter 30 min"),
  "30-59": uebersetzbar("30–59 min"),
  "60-119": uebersetzbar("60–119 min"),
  "120-179": uebersetzbar("120–179 min"),
  ge180: uebersetzbar("ab 180 min"),
};

/** Name einer Gruppe: der übersetzte Bereich bzw. der übersetzte Begriff (frei getippte Begriffe bleiben, wie sie sind). */
export function gruppenName(feature: ConditionFeature, key: string, t: TextUebersetzer): string {
  return feature >= 2 && BEREICHE[key] ? t(BEREICHE[key]) : t(key);
}

/** "Untergrund: Wiese Ø 2,1 m gegen Acker Ø 3,8 m (je mind. 3 Abläufe)" - beschreibend, ohne Ursache. */
export function befundSatz(n: DogTrackConditionNote, t: TextUebersetzer, zahl: (wert: number) => string): string {
  const werte = {
    merkmal: t(MERKMAL_NAMEN[n.feature]),
    beste: gruppenName(n.feature, n.bestKey, t),
    schwaechste: gruppenName(n.feature, n.worstKey, t),
    a: n.metric === 0 ? zahl(n.bestValue) : Math.round(n.bestValue),
    b: n.metric === 0 ? zahl(n.worstValue) : Math.round(n.worstValue),
  };
  return n.metric === 0
    ? t("{merkmal}: {beste} Ø {a} m gegen {schwaechste} Ø {b} m (je mind. 3 Abläufe)", werte)
    : t("{merkmal}: {beste} Fundquote {a} % gegen {schwaechste} {b} % (je mind. 3 Abläufe)", werte);
}
