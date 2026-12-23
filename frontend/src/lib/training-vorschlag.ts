import {
  freitextZeile,
  inhaltsSchluessel,
  istGueltigeDauer,
  katalogZeile,
  langeNichtChips,
  sammelWerte,
  wochenChips,
  zeileAusPlanItem,
  zuletztChips,
  type Bewertung,
  type UebungsVerlauf,
} from "@/lib/eintragen";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { anteil, type Uebungsergebnisse } from "@/lib/einzelpunkte";
import type { EintragEntwurf } from "@/lib/probepruefung";
import type { Exercise, Goal, MerkzettelEintrag, TrainingPlanItem, TrainingSession } from "@/lib/types";

/**
 * "Training starten" (docs/GEFUEHRTES_TRAINING.md): Was übt ihr heute, warum gerade das, und was kommt danach?
 * Reine Funktionen: die Auswahl aus Merkzettel, Wochenplan und Tagebuch, der Ablauf mit seinen Zeiten und der
 * fertige Eintrag fürs Tagebuch. Die Oberfläche steht in components/training.
 */

export type Grund =
  | { art: "gemerkt"; text: string }
  | { art: "pruefung"; punkte: number; hoechstens: number }
  | { art: "woche"; erledigt: number; ziel: number }
  | { art: "maessig" }
  | { art: "lange"; wochen: number }
  | { art: "zuletzt" }
  | { art: "einstieg" }
  | { art: "basis" }
  | { art: "abschluss" }
  | { art: "selbst" };

export type Vorschlag = {
  exerciseId: string | null;
  name: string;
  nameEn: string | null;
  /** Das Plan-Ziel, für das die Übung zählt. */
  plan: TrainingPlanItem | null;
  grund: Grund;
  /** Wie es beim letzten Mal lief; null, wenn das Tagebuch es nicht weiß. */
  zuletzt: Stand | null;
};

export const vorschlagsSchluessel = (v: Pick<Vorschlag, "exerciseId" | "name">) => inhaltsSchluessel(v.exerciseId, v.name);

/** Zur Wahl stehende Längen in Minuten und wie viele Übungen hineinpassen - kurze Blöcke von gut drei bis fünf Minuten. */
export const LAENGEN = [10, 15, 20, 30] as const;
export type Laenge = (typeof LAENGEN)[number];
const UEBUNGEN_JE_LAENGE: Record<Laenge, number> = { 10: 3, 15: 4, 20: 5, 30: 6 };

/**
 * Was sich nicht allein in ein paar Minuten auf der Wiese üben lässt (Fährte, Schutzdienst, Revier, Verkehr,
 * Gruppe): Das schlägt die App nicht von sich aus vor, es bleibt aber wählbar.
 */
const NICHT_ZWISCHENDURCH: ReadonlySet<string> = new Set([
  "Abteilung A", "Abteilung C", "Ansatz", "Ausdauer", "CaniCross", "Fährte", "Feld", "Finden und Anzeigen", "Gesamteindruck",
  "Gruppenübung", "Revier", "Schweiß", "Stöbern", "Team", "Trailarbeit", "Verein", "Verhalten", "Vorprüfung", "Wald", "Wasser",
]);

/** Zählt zur Fährte, geht aber auch ohne: Gegenstand hinlegen, verweisen lassen, belohnen. */
const GEHT_OHNE_FAEHRTE: ReadonlySet<string> = new Set(["Gegenstände verweisen"]);

/** Ob eine Übung mit dieser Katalog-Kategorie ohne Gerät, Fährte und Schutzdienst auf dem Platz geht. */
export const gehtZwischendurch = (name: string, kategorie: string | null | undefined) =>
  GEHT_OHNE_FAEHRTE.has(name) || !NICHT_ZWISCHENDURCH.has(kategorie ?? "");

/** So viele Trainings lang kommt Neues dazu, danach trägt das Tagebuch die Auswahl. */
export const EINSTIEG_BIS = 5;

/** Womit man ohne Sportart, Plan und Tagebuch anfängt. */
const BASIS = [
  uebersetzbar("Blickkontakt halten"),
  uebersetzbar("Locker an der Leine gehen"),
  uebersetzbar("Sitz und kurz bleiben"),
  uebersetzbar("Herankommen"),
];

export type LetztePruefung = Uebungsergebnisse & { tag: string };

/** Unter 80 % der Punkte ist eine Übung ein Fall fürs Training, wie im Wochenplan (Backend: PruefungsEinzelpunkte.Prioritaet). */
const PRUEFUNG_SCHWACH = 0.8;
/** Höchstens so viele davon je Training, sonst übt man nur noch, was nicht klappt. */
const AUS_PRUEFUNG = 2;

/** Womit in der letzten Prüfung Punkte weg waren, das Schwächste zuerst - bis es seitdem zweimal hintereinander gut lief. */
function ausPruefung(p: LetztePruefung | null, sessions: readonly TrainingSession[] | null) {
  if (!p) return [];
  const seitdem = letzteStaende((sessions ?? []).filter((s) => s.date > p.tag));
  return p.uebungen
    .flatMap((u) => {
      const punkte = p.punkte.find((x) => x.regulationExerciseId === u.regulationExerciseId)?.points;
      return punkte === undefined ? [] : [{ ...u, punkte, anteil: anteil(punkte, u.maxPoints) }];
    })
    .filter((u) => u.anteil < PRUEFUNG_SCHWACH && (seitdem.get(inhaltsSchluessel(u.exerciseId, u.name))?.gutInFolge ?? 0) < 2)
    .sort((a, b) => a.anteil - b.anteil);
}

export type VorschlagsDaten = {
  goals: readonly Goal[] | null;
  sessions: readonly TrainingSession[] | null;
  verlauf: readonly UebungsVerlauf[];
  /** Was fürs heutige Training auf dem Merkzettel steht (fuerHeutigesTraining). */
  gemerkt: readonly MerkzettelEintrag[];
  /** Die letzte Prüfung, wenn Punkte je Übung eingetragen sind. */
  pruefung: LetztePruefung | null;
  /** Die Übungen der Einstiegsprüfung, solange es kein Ziel gibt und das Tagebuch noch jung ist. */
  einstieg: readonly { exerciseId: string; exerciseName: string; exerciseNameEn?: string | null }[];
  /** Die Übung im Katalog; undefined, wenn er sie nicht kennt. */
  katalog: (exerciseId: string) => Pick<Exercise, "category" | "difficulty"> | undefined;
  t: (text: string) => string;
};

/** `gutInFolge`: wie oft die Übung zuletzt ohne Unterbrechung gut lief. */
type Stand = { maessig: boolean; sitzt: boolean; gutInFolge: number; notiz: string | null };

/** Je Übung, wie es beim letzten Mal lief: der jüngste Tag zuerst, an einem Tag die zuletzt eingetragene Zeile (der Server liefert sie in Eintragsfolge). */
export function letzteStaende(sessions: readonly Pick<TrainingSession, "date" | "exercises">[] | null): Map<string, Stand> {
  const staende = new Map<string, Stand>();
  const unterbrochen = new Set<string>();
  for (const einheit of [...(sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date)))
    for (const u of [...einheit.exercises].reverse()) {
      const schluessel = inhaltsSchluessel(u.exerciseId, u.exerciseName);
      const sitzt = u.success && u.rating >= 4;
      const stand = staende.get(schluessel) ?? { maessig: !u.success || u.rating <= 2, sitzt, gutInFolge: 0, notiz: u.notes?.trim() || null };
      if (!sitzt) unterbrochen.add(schluessel);
      else if (!unterbrochen.has(schluessel)) stand.gutInFolge++;
      staende.set(schluessel, stand);
    }
  return staende;
}

/**
 * Alle Übungen, die heute in Frage kommen, die wichtigste zuerst: Gemerktes, Punktverluste der letzten Prüfung,
 * offene Wochenziele (davon zuerst, was zuletzt mäßig lief), sonst Mäßiges, lange Liegengebliebenes, Neues aus der Einstiegsprüfung, zuletzt Geübtes.
 * Reicht das nicht für ein Training, folgen einfache Grundübungen. `sonst` ist, was nicht zwischendurch geht.
 */
export function kandidaten(d: VorschlagsDaten, jetzt: number = Date.now()): { geeignet: Vorschlag[]; sonst: Vorschlag[] } {
  const staende = letzteStaende(d.sessions);
  const gehtHier = (v: { exerciseId: string | null; name: string }) =>
    !v.exerciseId || gehtZwischendurch(v.name, d.katalog(v.exerciseId)?.category);
  const wochen = wochenChips(d.goals, jetzt);
  const planVon = new Map(wochen.map((c) => [inhaltsSchluessel(c.item.exerciseId, c.name), c]));
  const liste = new Map<string, Vorschlag>();
  const nimm = (exerciseId: string | null, name: string, nameEn: string | null, grund: Grund) => {
    const schluessel = inhaltsSchluessel(exerciseId, name);
    if (!name.trim() || liste.has(schluessel)) return;
    liste.set(schluessel, { exerciseId, name, nameEn, grund, plan: planVon.get(schluessel)?.item ?? null, zuletzt: staende.get(schluessel) ?? null });
  };

  for (const e of d.gemerkt) if (e.exerciseId && e.exerciseName) nimm(e.exerciseId, e.exerciseName, e.exerciseNameEn, { art: "gemerkt", text: e.text });
  for (const u of ausPruefung(d.pruefung, d.sessions).filter(gehtHier).slice(0, AUS_PRUEFUNG))
    nimm(u.exerciseId, u.name, u.nameEn, { art: "pruefung", punkte: u.punkte, hoechstens: u.maxPoints });
  const schwach = (schluessel: string) => Number(staende.get(schluessel)?.maessig ?? false);
  for (const [, c] of [...planVon].sort(([a], [b]) => schwach(b) - schwach(a)))
    nimm(c.item.exerciseId, c.name, c.nameEn, { art: "woche", erledigt: c.erledigt, ziel: c.ziel });
  const zuletzt = zuletztChips(d.sessions, new Set(), 20);
  for (const c of zuletzt) if (schwach(inhaltsSchluessel(c.exerciseId, c.name))) nimm(c.exerciseId, c.name, c.nameEn, { art: "maessig" });
  for (const c of langeNichtChips(d.verlauf, new Set(), jetzt)) nimm(c.exerciseId, c.name, c.nameEn, { art: "lange", wochen: c.wochen });
  // Neues vor schon Geübtem, das Leichte zuerst: So wächst das Programm von Training zu Training.
  const stufe = (u: { exerciseId: string }) => d.katalog(u.exerciseId)?.difficulty ?? 1;
  for (const u of [...d.einstieg].sort((a, b) => stufe(a) - stufe(b)))
    if (!staende.has(inhaltsSchluessel(u.exerciseId, u.exerciseName))) nimm(u.exerciseId, u.exerciseName, u.exerciseNameEn ?? null, { art: "einstieg" });
  const zuWenig = () => [...liste.values()].filter(gehtHier).length < UEBUNGEN_JE_LAENGE[10];
  const basis = BASIS.map((name) => d.t(name));
  // Wer mit Grundübungen angefangen hat, bekommt erst die übrigen, statt das erste Training zu wiederholen.
  const neueBasis = basis.filter((name) => !staende.has(inhaltsSchluessel(null, name)));
  if (neueBasis.length < basis.length && (d.sessions ?? []).length < EINSTIEG_BIS && zuWenig())
    for (const name of neueBasis) nimm(null, name, null, { art: "basis" });
  for (const c of zuletzt) nimm(c.exerciseId, c.name, c.nameEn, { art: "zuletzt" });

  if (zuWenig()) for (const name of basis) nimm(null, name, null, { art: "basis" });
  const alle = [...liste.values()];
  return { geeignet: alle.filter(gehtHier), sonst: alle.filter((v) => !gehtHier(v)) };
}

/**
 * Das Training für heute: die wichtigsten Übungen der Reihe nach und zum Schluss, wenn es so etwas gibt, eine, die
 * beim letzten Mal gut lief - so endet das Training mit etwas, das klappt.
 */
export function stelleZusammen(geeignet: readonly Vorschlag[], laenge: Laenge): Vorschlag[] {
  const auswahl = geeignet.slice(0, UEBUNGEN_JE_LAENGE[laenge]);
  const letzte = auswahl.length - 1;
  if (letzte < 1 || auswahl[letzte].zuletzt?.sitzt) return auswahl;
  const schluss = [...geeignet.slice(letzte + 1), ...auswahl.slice(1)].find((v) => v.zuletzt?.sitzt);
  if (!schluss) return auswahl;
  const vorne = auswahl.filter((v) => v !== schluss).slice(0, letzte);
  return [...vorne, schluss.grund.art === "zuletzt" ? { ...schluss, grund: { art: "abschluss" } } : schluss];
}

// ---- Ablauf ----

export type KettenUebung = Pick<Vorschlag, "exerciseId" | "name" | "nameEn">;

const ABKUEHL_MINUTEN = 3;
const aufwaermMinuten = (laenge: number) => (laenge <= 10 ? 3 : 5);

/** Ein laufendes Training. Zeiten sind Uhrzeiten (ms): So stimmt der Stand auch nach Sperre oder Neuladen. */
export type Lauf = {
  dogId: string;
  beginn: number;
  /** Beginn der laufenden Übung. */
  seit: number;
  laenge: number;
  uebungen: Vorschlag[];
  index: number;
  /** Je Übung die Bewertung; null = nicht gemacht. */
  werte: (Bewertung | null)[];
  /** Gesetzt, sobald alles durch ist oder jemand beendet hat - dann fehlt nur noch der Eintrag. */
  ende: number | null;
  // Alles Folgende fehlt in Zwischenständen älterer Fassungen: Die laufen ohne Rahmen und Kette weiter.
  /** Fehlt = bei den Übungen. */
  phase?: "aufwaermen" | "kette" | "abkuehlen";
  /** Mit Aufwärmen und Abkühlen. */
  rahmen?: boolean;
  /** Übungen, die zum Schluss ohne Belohnung hintereinander laufen. */
  kette?: KettenUebung[];
  /** Wie viele der Kette geklappt haben; fehlt = nicht gefragt oder übersprungen. */
  geschafft?: number;
};

/** So lange lässt sich ein angefangenes Training fortsetzen; danach ist es vergessen worden. */
const LAUF_GILT_MS = 6 * 60 * 60 * 1000;

export const laufSchluessel = (dogId: string) => `training-lauf-${dogId}`;

export function starteLauf(
  dogId: string,
  uebungen: Vorschlag[],
  laenge: number,
  jetzt: number = Date.now(),
  { rahmen = false, kette }: { rahmen?: boolean; kette?: KettenUebung[] } = {},
): Lauf {
  const lauf: Lauf = { dogId, beginn: jetzt, seit: jetzt, laenge, uebungen, index: 0, werte: uebungen.map(() => null), ende: null };
  return { ...lauf, ...(rahmen && { rahmen, phase: "aufwaermen" as const }), ...(kette && { kette }) };
}

export function giltNoch(lauf: Lauf | null, jetzt: number = Date.now()): lauf is Lauf {
  return lauf !== null && jetzt - lauf.beginn < LAUF_GILT_MS;
}

/** Die laufende Übung bewerten, ohne weiterzugehen: Bei "Mäßig" kommt erst der Tipp. Wer überspringt, bewertet nicht. */
export function bewerte(lauf: Lauf, bewertung: Bewertung): Lauf {
  return { ...lauf, werte: lauf.werte.map((w, i) => (i === lauf.index ? bewertung : w)) };
}

export function weiter(lauf: Lauf, jetzt: number = Date.now()): Lauf {
  if (lauf.index + 1 < lauf.uebungen.length) return { ...lauf, index: lauf.index + 1, seit: jetzt };
  return lauf.kette?.length ? { ...lauf, phase: "kette", seit: jetzt } : nachKette(lauf, jetzt);
}

export function losMitUebungen(lauf: Lauf, jetzt: number = Date.now()): Lauf {
  return { ...lauf, phase: undefined, seit: jetzt };
}

export function nachKette(lauf: Lauf, jetzt: number = Date.now()): Lauf {
  return lauf.rahmen ? { ...lauf, phase: "abkuehlen", seit: jetzt } : beende(lauf, jetzt);
}

export function beende(lauf: Lauf, jetzt: number = Date.now()): Lauf {
  return { ...lauf, ende: jetzt };
}

/** Dieselbe Übung noch einmal: Ihre Zeit beginnt von vorn, die nächste Bewertung ersetzt die erste. */
export function nochmal(lauf: Lauf, jetzt: number = Date.now()): Lauf {
  return { ...lauf, seit: jetzt };
}

/** Sekunden, die der laufenden Übung (oder dem Aufwärmen und Abkühlen) noch bleiben; 0 = die Zeit ist um (es geht trotzdem erst auf Tippen weiter). */
export function restSekunden(lauf: Lauf, jetzt: number): number {
  const block =
    lauf.phase === "aufwaermen"
      ? aufwaermMinuten(lauf.laenge) * 60
      : lauf.phase === "abkuehlen"
        ? ABKUEHL_MINUTEN * 60
        : (lauf.laenge * 60) / lauf.uebungen.length;
  return Math.max(0, Math.ceil(block - Math.max(0, jetzt - lauf.seit) / 1000));
}

/** Dauer fürs Tagebuch. Lag das Handy danach noch lange offen, zählt die geplante Länge. */
export function laufMinuten(lauf: Lauf): number {
  const minuten = Math.max(1, Math.round(((lauf.ende ?? lauf.seit) - lauf.beginn) / 60_000));
  const rahmen = lauf.rahmen ? aufwaermMinuten(lauf.laenge) + ABKUEHL_MINUTEN : 0;
  return minuten <= lauf.laenge * 2 + rahmen && istGueltigeDauer(minuten) ? minuten : lauf.laenge + rahmen;
}

/** Der fertige Eintrag: jede gemachte Übung mit ihrer eigenen Bewertung und ihrem Plan-Ziel, dazu die Dauer. */
export function entwurfAusLauf(lauf: Lauf): EintragEntwurf {
  const zeilen = lauf.uebungen.flatMap((v, i) => {
    const bewertung = lauf.werte[i];
    if (bewertung === null) return [];
    const zeile = v.plan ? zeileAusPlanItem(v.plan) : v.exerciseId ? katalogZeile({ id: v.exerciseId, name: v.name, nameEn: v.nameEn }) : freitextZeile(v.name);
    return [{ ...zeile, eigeneWerte: sammelWerte(bewertung) }];
  });
  // Was in der Kette geklappt hat und heute noch keine eigene Zeile hat, zählt als gut.
  const da = new Set(zeilen.map((z) => inhaltsSchluessel(z.exerciseId, z.name)));
  for (const u of (lauf.kette ?? []).slice(0, lauf.geschafft ?? 0))
    if (u.exerciseId && !da.has(inhaltsSchluessel(u.exerciseId, u.name)))
      zeilen.push({ ...katalogZeile({ id: u.exerciseId, name: u.name, nameEn: u.nameEn }), eigeneWerte: sammelWerte("gut") });
  return { zeilen, notiz: "", dauer: laufMinuten(lauf), ...(lauf.geschafft ? { ohneBelohnung: lauf.geschafft } : {}) };
}
