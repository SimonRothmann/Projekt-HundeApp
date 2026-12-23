import { describe, expect, it } from "vitest";
import { inhaltsSchluessel } from "./eintragen";
import { heuteIso, plusTage } from "./kalendertag";
import type { Goal, MerkzettelEintrag, TrainingExercise, TrainingPlanItem, TrainingSession } from "./types";
import { nachKette, losMitUebungen,
  beende,
  bewerte,
  entwurfAusLauf,
  giltNoch,
  kandidaten,
  laufMinuten,
  letzteStaende,
  restSekunden,
  starteLauf,
  stelleZusammen,
  weiter,
  type VorschlagsDaten,
} from "./training-vorschlag";
import { steigerungZu, tippsZu } from "./uebungs-tipps";

const JETZT = Date.now();
const MIN = 60_000;

const uebung = (id: string, rating = 4, success = true, notes: string | null = null) =>
  ({ exerciseId: id, exerciseName: `Übung ${id}`, exerciseNameEn: null, rating, success, notes }) as TrainingExercise;
const einheit = (vorTagen: number, ...exercises: TrainingExercise[]) =>
  ({ date: plusTage(heuteIso(JETZT), -vorTagen), exercises }) as TrainingSession;
const planItem = (id: string, teil: Partial<TrainingPlanItem> = {}) =>
  ({
    id: `plan-${id}`, weekNumber: 1, exerciseId: id, exerciseName: `Übung ${id}`, freeTextLabel: null, repetitionsTarget: 3,
    isRestWeek: false, completedCount: 1, isComplete: false, logs: [], reason: null, dayIndex: 0, ...teil,
  }) as TrainingPlanItem;
const ziel = (...items: TrainingPlanItem[]) =>
  ({
    id: "g", dogId: "d", targetDate: plusTage(heuteIso(JETZT), 60), status: 0, weekConfigs: [],
    trainingPlan: { id: "p", generatedAt: new Date(JETZT).toISOString(), items },
  }) as unknown as Goal;

const daten = (teil: Partial<VorschlagsDaten> = {}): VorschlagsDaten => ({
  goals: [], sessions: [], verlauf: [], gemerkt: [], pruefung: null, einstieg: [], katalog: () => ({ category: "Unterordnung", difficulty: 0 }), t: (s) => s, ...teil,
});
const ids = (liste: { exerciseId: string | null; name: string }[]) => liste.map((v) => v.exerciseId ?? v.name);

describe("Was heute dran ist", () => {
  it("Gemerktes vor Wochenplan, darin zuerst, was zuletzt mäßig lief, dann der Rest", () => {
    const { geeignet } = kandidaten(
      daten({
        goals: [ziel(planItem("a"), planItem("b"))],
        sessions: [einheit(2, uebung("b", 2, false, "schaut weg"), uebung("c", 2, false), uebung("e")), einheit(9, uebung("a"), uebung("c", 5))],
        verlauf: [{ exerciseId: "f", name: "Übung f", nameEn: null, tage: 4, zuletzt: plusTage(heuteIso(JETZT), -36) }],
        gemerkt: [{ exerciseId: "m", exerciseName: "Übung m", exerciseNameEn: null, text: "ohne Leine" } as MerkzettelEintrag],
      }),
      JETZT,
    );
    expect(ids(geeignet)).toEqual(["m", "b", "a", "c", "f", "e"]);
    expect(geeignet.map((v) => v.grund.art)).toEqual(["gemerkt", "woche", "woche", "maessig", "lange", "zuletzt"]);
    // Der Plan bleibt verknüpft, und die Notiz vom letzten Mal kommt mit.
    expect(geeignet[1]).toMatchObject({ plan: { id: "plan-b" }, zuletzt: { maessig: true, notiz: "schaut weg" } });
  });

  it("holt Punktverluste der letzten Prüfung nach vorn, bis die Übung seitdem zweimal hintereinander gut lief", () => {
    const tag = plusTage(heuteIso(JETZT), -20);
    const punkte = { a: 10, b: 14, c: 5, d: 6, faehrte: 0 };
    const pruefung = {
      tag,
      uebungen: Object.keys(punkte).map((id) => ({ regulationExerciseId: `r-${id}`, exerciseId: id, name: `Übung ${id}`, nameEn: null, maxPoints: 15 })),
      punkte: Object.entries(punkte).map(([id, points]) => ({ regulationExerciseId: `r-${id}`, points })),
    };
    const vorschlag = (...sessions: TrainingSession[]) =>
      kandidaten(daten({ pruefung, sessions, katalog: (id) => ({ category: id === "faehrte" ? "Fährte" : "Unterordnung", difficulty: 0 }) }), JETZT)
        .geeignet.filter((v) => v.grund.art === "pruefung");
    // Vor der Prüfung lief c gut - das zählt nicht mehr. b hat genug Punkte, Fährte geht nicht zwischendurch.
    expect(ids(vorschlag(einheit(25, uebung("c")), einheit(30, uebung("c"))))).toEqual(["c", "d"]);
    expect(vorschlag()[0].grund).toEqual({ art: "pruefung", punkte: 5, hoechstens: 15 });
    expect(ids(vorschlag(einheit(3, uebung("c")), einheit(8, uebung("c"))))).toEqual(["d", "a"]);
  });

  it("zählt, wie oft eine Übung zuletzt ohne Unterbrechung gut lief", () => {
    const { geeignet } = kandidaten(
      daten({ sessions: [einheit(9, uebung("a", 5)), einheit(2, uebung("a"), uebung("b", 2, false)), einheit(5, uebung("a"), uebung("b")), einheit(7, uebung("a", 2, false))] }),
      JETZT,
    );
    expect(Object.fromEntries(geeignet.map((v) => [v.exerciseId ?? v.name, v.zuletzt?.gutInFolge]))).toMatchObject({ a: 2, b: 0 });
  });

  it("schlägt Fährte, Schutzdienst und Verkehr nicht vor, bietet sie aber an", () => {
    const { geeignet, sonst } = kandidaten(
      daten({ sessions: [einheit(1, uebung("faehrte"), uebung("fuss"))], katalog: (id) => ({ category: id === "faehrte" ? "Fährte" : "Abteilung B", difficulty: 0 }) }),
      JETZT,
    );
    expect(ids(sonst)).toEqual(["faehrte"]);
    expect(ids(geeignet)).not.toContain("faehrte");
  });

  it("Gegenstände verweisen geht auch ohne Fährte; neue Grundübungen kommen am Anfang vor den bekannten", () => {
    const sessions = [einheit(1, { ...uebung("g"), exerciseName: "Gegenstände verweisen" }, { ...uebung(""), exerciseId: null, exerciseName: "Blickkontakt halten" })];
    const { geeignet, sonst } = kandidaten(daten({ sessions, katalog: () => ({ category: "Fährte", difficulty: 0 }) }), JETZT);
    expect(sonst).toEqual([]);
    expect(geeignet.map((v) => v.name)).toEqual([
      "Locker an der Leine gehen", "Sitz und kurz bleiben", "Herankommen", "Gegenstände verweisen", "Blickkontakt halten",
    ]);
  });

  it("ohne alles: vier Grundübungen; mit Einstiegsprüfung deren Übungen", () => {
    expect(kandidaten(daten()).geeignet.map((v) => v.grund.art)).toEqual(["basis", "basis", "basis", "basis"]);
    const einstieg = ["x", "y", "z"].map((id) => ({ exerciseId: id, exerciseName: id }));
    // Das Leichte zuerst, egal wie die Prüfungsordnung sortiert ist.
    const stufe = { x: 1, y: 0, z: 1 } as const;
    const katalog = (id: string) => ({ category: "Unterordnung", difficulty: stufe[id as keyof typeof stufe] });
    expect(ids(kandidaten(daten({ einstieg, katalog })).geeignet)).toEqual(["y", "x", "z"]);
    // Beim zweiten Training kommt Neues vor dem, was schon sitzt; was mäßig lief, bleibt vorn.
    const zweites = kandidaten(daten({ einstieg, sessions: [einheit(1, { ...uebung("x"), exerciseName: "x" }, { ...uebung("y", 2, false), exerciseName: "y" })] }), JETZT);
    expect(ids(zweites.geeignet)).toEqual(["y", "z", "x"]);
    expect(ids(stelleZusammen(zweites.geeignet, 10))).toEqual(["y", "z", "x"]);
    expect(ids(kandidaten(daten({ einstieg })).geeignet)).toEqual(["x", "y", "z"]);
  });
});

describe("Letzter Stand", () => {
  it("zweimal am selben Tag geübt: Es zählt, was zuletzt eingetragen wurde", () => {
    const stand = (...tag: TrainingExercise[]) => letzteStaende([einheit(1, ...tag), einheit(2, uebung("a", 5))]).get(inhaltsSchluessel("a", "Übung a"));
    expect(stand(uebung("a", 5), uebung("a", 2, false))).toMatchObject({ maessig: true, gutInFolge: 0 });
    expect(stand(uebung("a", 2, false), uebung("a", 5))).toMatchObject({ sitzt: true, gutInFolge: 1 });
  });
});

describe("Zusammenstellung", () => {
  const sessions = [einheit(1, uebung("a", 2, false), uebung("b", 1, false), uebung("c", 2, false), uebung("d", 2, false), uebung("gut", 5))];

  it("passt die Zahl der Übungen an die Zeit an und endet mit etwas, das sitzt", () => {
    const { geeignet } = kandidaten(daten({ sessions }), JETZT);
    const kurz = stelleZusammen(geeignet, 10);
    expect(ids(kurz)).toEqual(["a", "b", "gut"]);
    expect(kurz[2].grund.art).toBe("abschluss");
    expect(stelleZusammen(geeignet, 15)).toHaveLength(4);
    expect(new Set(ids(stelleZusammen(geeignet, 30))).size).toBe(5);
  });

  it("bleibt bei der Reihenfolge, wenn noch nichts sitzt", () => {
    const { geeignet } = kandidaten(daten({ einstieg: ["x", "y", "z", "w"].map((id) => ({ exerciseId: id, exerciseName: id })) }), JETZT);
    expect(ids(stelleZusammen(geeignet, 10))).toEqual(["x", "y", "z"]);
    expect(stelleZusammen([], 10)).toEqual([]);
  });
});

describe("Ablauf", () => {
  const { geeignet } = kandidaten(daten({ goals: [ziel(planItem("a"))], sessions: [einheit(1, uebung("b"), uebung("c"))] }), JETZT);
  const start = starteLauf("d", geeignet.slice(0, 3), 10, JETZT);

  it("zählt die Zeit der Übung an der Uhr herunter und bleibt bei 0 stehen", () => {
    expect(restSekunden(start, JETZT)).toBe(200);
    expect(restSekunden(start, JETZT + 50_000)).toBe(150);
    expect(restSekunden(start, JETZT + 20 * MIN)).toBe(0);
  });

  it("trägt je Übung die eigene Bewertung und das Plan-Ziel ein, Übersprungenes nicht", () => {
    let lauf = weiter(bewerte(start, "maessig"), JETZT + 3 * MIN);
    expect(restSekunden(lauf, JETZT + 3 * MIN)).toBe(200);
    lauf = weiter(lauf, JETZT + 4 * MIN);
    lauf = weiter(bewerte(lauf, "top"), JETZT + 9 * MIN);
    expect(lauf.ende).toBe(JETZT + 9 * MIN);
    const entwurf = entwurfAusLauf(lauf);
    expect(entwurf.dauer).toBe(9);
    expect(entwurf.zeilen.map((z) => [z.exerciseId, z.eigeneWerte, z.vorgabePlan?.id])).toEqual([
      ["a", { rating: 2, success: false }, "plan-a"],
      ["c", { rating: 5, success: true }, undefined],
    ]);
  });

  it("nimmt die geplante Länge, wenn das Handy danach liegen blieb, und mindestens eine Minute", () => {
    expect(laufMinuten(beende(start, JETZT + 180 * MIN))).toBe(10);
    expect(laufMinuten(beende(start, JETZT + 5000))).toBe(1);
  });

  it("lässt sich sechs Stunden lang fortsetzen", () => {
    expect(giltNoch(start, JETZT + 5 * 60 * MIN)).toBe(true);
    expect(giltNoch(start, JETZT + 7 * 60 * MIN)).toBe(false);
    expect(giltNoch(null)).toBe(false);
  });
});

describe("Wenn es hakt", () => {
  it.each([
    ["Bringen über eine 1 Meter hohe Hürde", "Fangt niedrig an"],
    ["Bringen auf ebener Erde", "Zerlegt die Übung"],
    ["Gegenstände verweisen", "Übt es erst ohne Fährte"],
    ["Ablegen unter Ablenkung", "Steigert nur eines"],
    ["Ablegen in Verbindung mit Herankommen", "Ruf aus wenigen"],
    ["Voraussenden mit Hinlegen", "Leg das Ziel"],
    ["Begegnung mit Personengruppe", "Mehr Abstand"],
    ["Sitz aus der Bewegung", "Übt die Position"],
    ["Fußarbeit", "Kurze Stücke"],
    ["Blickkontakt halten", "Warte still"],
    ["Geruchsidentifizierung", "Macht es leichter"],
  ])("%s", (name, anfang) => {
    expect(tippsZu(name)).toHaveLength(3);
    expect(tippsZu(name)[0]).toMatch(new RegExp(`^${anfang}`));
  });
});

describe("Eine Stufe schwerer", () => {
  it("kommt erst nach dem zweiten guten Mal und geht mit jedem weiteren einen Schritt weiter", () => {
    expect(steigerungZu("Fußarbeit", 1)).toBeNull();
    const schritte = [2, 3, 4, 5].map((n) => steigerungZu("Fußarbeit", n));
    expect(new Set(schritte).size).toBe(4);
    expect(steigerungZu("Fußarbeit", 6)).toBe(schritte[0]);
    expect(steigerungZu("Geruchsidentifizierung", 2)).toMatch(/^Ein bisschen länger/);
  });
});

describe("Aufwärmen, Kette, Abkühlen", () => {
  const uebung = (id: string) => ({ exerciseId: id, name: id, nameEn: null, plan: null, grund: { art: "selbst" as const }, zuletzt: null });
  const kette = [uebung("a"), uebung("b"), uebung("c")];
  const start = () => starteLauf("d", [uebung("a")], 10, 0, { rahmen: true, kette });

  it("geht der Reihe nach durch alle Phasen", () => {
    expect(start().phase).toBe("aufwaermen");
    expect(restSekunden(start(), 0)).toBe(180);
    const inKette = weiter(losMitUebungen(start(), 0), 0);
    expect(inKette.phase).toBe("kette");
    expect(nachKette(inKette, 0)).toMatchObject({ phase: "abkuehlen", ende: null });
    expect(nachKette({ ...inKette, rahmen: false }, 5).ende).toBe(5);
  });

  it("zählt Geschafftes nur einmal in den Eintrag", () => {
    const lauf = { ...bewerte(losMitUebungen(start(), 0), "maessig"), geschafft: 2, ende: 18 * 60_000 };
    const entwurf = entwurfAusLauf(lauf);
    expect(entwurf.zeilen.map((z) => z.exerciseId)).toEqual(["a", "b"]);
    expect(entwurf).toMatchObject({ ohneBelohnung: 2, dauer: 18 });
    expect(entwurfAusLauf({ ...lauf, geschafft: 0 })).not.toHaveProperty("ohneBelohnung");
  });

  it("lässt einen alten Zwischenstand ohne Rahmen enden", () => {
    const alt = starteLauf("d", [uebung("a")], 10, 0);
    expect(alt.phase).toBeUndefined();
    expect(weiter(alt, 7).ende).toBe(7);
  });
});
