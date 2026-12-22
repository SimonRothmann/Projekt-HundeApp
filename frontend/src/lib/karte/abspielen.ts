import type { Position } from "@/lib/karte/spur-daten";

/**
 * Einen gespeicherten Ablauf gerafft abspielen: an Halten bleibt der Punkt stehen, Lücken der
 * Aufzeichnung (afterGap) zählen nicht zur Zeit, dort springt er.
 */

export type AbspielPunkt = { latitude: number; longitude: number; timestamp: string; afterGap?: boolean };

export type AbspielPlan = {
  /** Zeit je Punkt in ms ab dem ersten, ohne die Lücken. */
  zeiten: number[];
  punkte: AbspielPunkt[];
  dauerMs: number;
  /** Raffung: so viele ms Ablauf je ms Abspielen. */
  faktor: number;
};

/** Ziel: der ganze Ablauf in rund 20 Sekunden, aber mindestens 4-fach und höchstens 60-fach. */
const ZIEL_MS = 20_000;

/** null, wenn sich nichts abspielen lässt: unter zwei Punkte, Zeitstempel unbrauchbar oder rückwärts, keine Dauer. */
export function abspielPlan(punkte: AbspielPunkt[]): AbspielPlan | null {
  if (punkte.length < 2) return null;
  const roh = punkte.map((p) => Date.parse(p.timestamp));
  if (roh.some((z, i) => Number.isNaN(z) || (i > 0 && z < roh[i - 1]))) return null;
  const zeiten = [0];
  for (let i = 1; i < roh.length; i++) zeiten.push(zeiten[i - 1] + (punkte[i].afterGap ? 0 : roh[i] - roh[i - 1]));
  const dauerMs = zeiten[zeiten.length - 1];
  if (dauerMs <= 0) return null;
  return { zeiten, punkte, dauerMs, faktor: Math.min(60, Math.max(4, dauerMs / ZIEL_MS)) };
}

/** Die Stelle zur Zeit `ms`, linear zwischen den Punkten. Bei gleicher Zeit (Lücke) gilt der spätere Punkt. */
export function positionBei({ zeiten, punkte }: AbspielPlan, ms: number): Position {
  let i = zeiten.length - 1;
  while (i > 0 && zeiten[i] > ms) i--;
  const a = punkte[i];
  const b = punkte[i + 1];
  if (!b || ms <= zeiten[i]) return [a.longitude, a.latitude];
  const anteil = (ms - zeiten[i]) / (zeiten[i + 1] - zeiten[i]);
  return [a.longitude + (b.longitude - a.longitude) * anteil, a.latitude + (b.latitude - a.latitude) * anteil];
}

/** "3:12" */
export function minutenText(ms: number): string {
  const sekunden = Math.round(ms / 1000);
  return `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, "0")}`;
}
