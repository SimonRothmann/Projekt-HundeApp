import { katalogZeile, sammelWerte, type EintragZeile, type Werte } from "@/lib/eintragen";
import type { Sprache } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { ueberraschung, uebungImLaufschema, zufallAus, type Schritt } from "@/lib/laufschema";
import type { Clip } from "@/lib/ansagen";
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
export type EintragEntwurf = {
  zeilen: EintragZeile[];
  notiz: string;
  /** Minuten; fehlt sie, gilt die übliche Vorgabe. */
  dauer?: number;
  /** Geschaffte Übungen hintereinander ohne Belohnung. */
  ohneBelohnung?: number;
  /** Läuft, sobald das Training gespeichert ist (auch in die Warteschlange). */
  gespeichert?: () => void;
};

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

// ---- Zwischenstand im Gerät ----

/** "punkte": Die Übung ist gezeigt, jetzt wird gewertet. */
export type ProbePhase = "start" | "uebung" | "punkte" | "ende";

/** Alles, was ein Neuladen überstehen muss. */
export type ProbeStand = {
  /** Erste Änderung; 0 = noch nichts abgelegt. */
  beginn: number;
  werte: ProbeWerte;
  /** Ausgeloste Reihenfolge (exerciseId); null = Reihenfolge der Ordnung. */
  folge: string[] | null;
  /** Die Ansicht für die Helfer:in ist offen. */
  helfer: boolean;
  phase: ProbePhase;
  nr: number;
  schritt: number;
  /** Frühere Werte der laufenden Übung, für "Zurücknehmen". */
  vorher: (string | null)[];
  /** Aus der Übersicht geöffnet: Danach geht es dorthin zurück. */
  korrektur: boolean;
  /** Startwert der zufälligen Fußarbeit, damit sie nach dem Neuladen dieselbe ist. */
  samen: number;
};

export const probeSchluessel = (goalId: string) => `probe-${goalId}`;

/** Wie beim geführten Training: Danach ist die Probe vergessen worden. */
const PROBE_GILT_MS = 6 * 60 * 60 * 1000;

export function neuerStand(samen: number): ProbeStand {
  return { beginn: 0, werte: {}, folge: null, helfer: false, phase: "start", nr: 0, schritt: 0, vorher: [], korrektur: false, samen };
}

export function probeGiltNoch(stand: ProbeStand | null, jetzt: number = Date.now()): stand is ProbeStand {
  return stand !== null && jetzt - stand.beginn < PROBE_GILT_MS;
}

/** Eine Änderung einrechnen; die erste setzt den Beginn der sechs Stunden. */
export function geaendert(stand: ProbeStand, teil: Partial<ProbeStand>, jetzt: number = Date.now()): ProbeStand {
  return { ...stand, ...teil, beginn: stand.beginn || jetzt };
}

/** Die Übungen in der ausgelosten Reihenfolge; was die Auslosung nicht kennt, kommt hinten an. */
export function inFolge<U extends ProbeUebung>(uebungen: readonly U[], folge: readonly string[] | null): U[] {
  if (!folge) return [...uebungen];
  const platz = (u: U) => (folge.includes(u.exerciseId) ? folge.indexOf(u.exerciseId) : folge.length);
  return [...uebungen].sort((a, b) => platz(a) - platz(b));
}

// ---- Auslosung ----

/** Alle sechs Reihenfolgen dreier Übungen. */
const DREI = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

/**
 * Wo die Ordnung die Reihenfolge auslost: welche Übungen betroffen sind und welche Folgen zur Wahl stehen
 * (Stellen in `uebungen`). FCI-IBGH 3: S. 26, Übungen 2 bis 6. VDH-VK3 (3.4.2) und ÖKV VK 2 (S. 24): die drei
 * Positionsübungen. Obedience lost nicht aus, dort legt die Richter:in die Folge fest.
 */
const LOSE: Record<string, { uebungen: string[]; folgen: number[][] }> = {
  IBGH3: {
    uebungen: ["Absitzen aus der Bewegung", "Ablegen aus der Bewegung", "Steh aus dem Schritt", "Bringen auf ebener Erde", "Bringen über die Schrägwand"],
    folgen: [[0, 2, 3, 4, 1], [2, 1, 4, 0, 3], [4, 2, 3, 1, 0], [1, 0, 4, 3, 2], [3, 4, 1, 0, 2]],
  },
  "VDH-VK3": {
    uebungen: ["Sitz mit Abholen", "Ablegen aus dem Laufschritt mit Herankommen", "Steh aus dem Laufschritt mit Herankommen"],
    folgen: DREI,
  },
  "ÖKV Breitensport VK 2": {
    uebungen: ["Sitz aus der Bewegung mit Abholen", "Ablegen in Verbindung mit Herankommen", "Steh aus der Bewegung mit Abholen"],
    folgen: DREI,
  },
};

/**
 * Lost die Reihenfolge aus und gibt alle exerciseIds in dieser Folge zurück; null, wenn hier nichts ausgelost wird.
 * Mit `bisher` kommt beim neuen Auslosen immer eine andere Folge heraus.
 */
export function loseReihenfolge(
  ordnung: string | null | undefined,
  uebungen: readonly ProbeUebung[],
  zufall: () => number,
  bisher: readonly string[] | null = null,
): string[] | null {
  const los = LOSE[ordnung ?? ""];
  if (!los) return null;
  const betroffen = los.uebungen.map((name) => uebungen.find((u) => u.exerciseName === name)?.exerciseId);
  // Im Katalog umbenannt: lieber die Folge der Ordnung als eine halbe Auslosung.
  if (betroffen.includes(undefined)) return null;
  const folgen = los.folgen
    .map((folge) => {
      let i = 0;
      return uebungen.map((u) => (betroffen.includes(u.exerciseId) ? betroffen[folge[i++]]! : u.exerciseId));
    })
    .filter((folge) => folge.join() !== bisher?.join());
  return folgen[Math.floor(zufall() * folgen.length)];
}

// ---- Mit Helfer:in ----

/** Was die Helfer:in an Stelle der Richter:in sagt. Schüsse sagt niemand an. */
const ANSAGEN: Partial<Record<Clip, string>> = {
  beginn: uebersetzbar("Bitte beginnen."),
  rufen: uebersetzbar("Bitte den Hund rufen."),
  "zum-hund": uebersetzbar("Bitte zurück zum Hund."),
  gruppe: uebersetzbar("Bitte in die Gruppe."),
  "gruppe-raus": uebersetzbar("Bitte die Gruppe verlassen."),
  hz: uebersetzbar("Bitte das Hörzeichen geben."),
  grund: uebersetzbar("Bitte in die Grundstellung."),
};

export type HelferSchritt = { text: string; /** Laut zu sagen. */ ansage?: string };

/**
 * Was die Helfer:in zu einer Übung Schritt für Schritt sieht: das Laufschema der Ordnung, bei freier Fußarbeit im
 * Obedience eine zufällige Folge (dort sagt die Ringsteward:in alles an). null = nur die Bewertungshinweise.
 */
export function helferSchritte(
  ordnung: string | null | undefined,
  sport: string,
  uebung: string,
  samen: number,
): HelferSchritt[] | null {
  const schema = uebungImLaufschema(uebung, [ordnung ?? null]);
  if (schema)
    return schema.schritte.map((s: Schritt) => ({ text: s.text, ansage: s.richter?.map((c) => ANSAGEN[c]).find(Boolean) }));
  if (sport.includes("Obedience") && !sport.includes("Rally") && (uebung === "Freifolge" || uebung === "Fußarbeit"))
    return ueberraschung(1, zufallAus(samen)).schritte.map((s) => ({ text: s.text, ansage: s.text }));
  return null;
}

/** Punkte abziehen: ohne gültigen Wert vom Höchstwert aus, nie unter 0. */
export function abzug(text: string | undefined, um: number, hoechstens: number): number {
  const n = text?.trim() && istGueltigePunktzahl(text, hoechstens) ? punkte(text)! : hoechstens;
  return Math.max(0, n - um);
}
