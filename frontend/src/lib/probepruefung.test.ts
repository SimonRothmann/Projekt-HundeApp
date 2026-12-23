import { describe, expect, it } from "vitest";
import { entwurfAusProbe, istGueltigePunktzahl, werteAusPunkten, zwischenstand, type ProbeUebung, abzug, helferSchritte, inFolge, loseReihenfolge, neuerStand, probeGiltNoch } from "./probepruefung";

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(werte?.[name] ?? ""));

const uebungen: ProbeUebung[] = [
  { exerciseId: "leine", exerciseName: "Leinenführigkeit", exerciseNameEn: null, maxPoints: 15 },
  { exerciseId: "sitz", exerciseName: "Sitz", exerciseNameEn: null, maxPoints: 10 },
  { exerciseId: "verkehr", exerciseName: "Verkehrsteil", exerciseNameEn: null, maxPoints: 0 },
];

describe("istGueltigePunktzahl", () => {
  it("nimmt ganze und halbe Punkte bis zum Höchstwert, auch mit Komma", () => {
    for (const gut of ["", "0", "7,5", "7.5", "15"]) expect(istGueltigePunktzahl(gut, 15), gut).toBe(true);
    for (const schlecht of ["-1", "15,5", "7,3", "abc"]) expect(istGueltigePunktzahl(schlecht, 15), schlecht).toBe(false);
  });
});

describe("werteAusPunkten", () => {
  it("folgt den Prädikaten: ab 70 % bestanden", () => {
    expect(werteAusPunkten(90, 100)).toEqual({ rating: 5, success: true });
    expect(werteAusPunkten(80, 100)).toEqual({ rating: 4, success: true });
    expect(werteAusPunkten(70, 100)).toEqual({ rating: 3, success: true });
    expect(werteAusPunkten(69.5, 100)).toEqual({ rating: 2, success: false });
    expect(werteAusPunkten(0, 100)).toEqual({ rating: 1, success: false });
  });
});

describe("zwischenstand", () => {
  it("zählt nur, was eingetragen ist - ohne Punkte zählt eine Übung als gezeigt, nicht in die Summe", () => {
    expect(zwischenstand(uebungen, { leine: "13,5", verkehr: "ja" })).toEqual({ punkte: 13.5, hoechstens: 15, gezeigt: 2, gueltig: true });
    expect(zwischenstand(uebungen, { sitz: "11" }).gueltig).toBe(false);
    expect(zwischenstand(uebungen, {})).toEqual({ punkte: 0, hoechstens: 0, gezeigt: 0, gueltig: true });
  });
});

describe("entwurfAusProbe", () => {
  it("macht aus einer halben Probe Zeilen mit eigenen Werten und sagt, was fehlt", () => {
    const entwurf = entwurfAusProbe(t, "de", "BH", uebungen, { leine: "13,5", verkehr: "nein" });
    expect(entwurf.notiz).toBe("Probeprüfung BH: 13,5 von 15 Punkten, 2 von 3 Übungen");
    expect(entwurf.zeilen.map((z) => [z.exerciseId, z.eigeneWerte, z.notes])).toEqual([
      ["leine", { rating: 5, success: true }, "13,5 von 15 Punkten"],
      ["verkehr", { rating: 2, success: false }, ""],
    ]);
  });

  it("nennt bei einer vollständigen Probe nur die Punkte", () => {
    expect(entwurfAusProbe(t, "en", "BH", uebungen, { leine: "15", sitz: "0", verkehr: "ja" }).notiz).toBe("Probeprüfung BH: 15 von 25 Punkten");
  });
});

describe("Probeprüfung mit Helfer:in", () => {
  const u = (name: string, maxPoints = 10) => ({ exerciseId: name, exerciseName: name, maxPoints });
  const ibgh3 = [
    "Freifolge",
    "Absitzen aus der Bewegung",
    "Ablegen aus der Bewegung",
    "Steh aus dem Schritt",
    "Bringen auf ebener Erde",
    "Bringen über die Schrägwand",
    "Voraussenden mit Hinlegen",
    "Ablegen unter Ablenkung",
  ].map((n) => u(n));
  const nummern = (folge: string[] | null) => folge!.map((id) => ibgh3.findIndex((x) => x.exerciseId === id) + 1);

  it("lost bei IBGH 3 eine der fünf Varianten, Anfang und Ende bleiben", () => {
    expect(nummern(loseReihenfolge("IBGH3", ibgh3, () => 0))).toEqual([1, 2, 4, 5, 6, 3, 7, 8]);
    expect(nummern(loseReihenfolge("IBGH3", ibgh3, () => 0.99))).toEqual([1, 5, 6, 3, 2, 4, 7, 8]);
  });

  it("zieht beim neuen Auslosen eine andere Folge", () => {
    const erste = loseReihenfolge("IBGH3", ibgh3, () => 0);
    expect(loseReihenfolge("IBGH3", ibgh3, () => 0, erste)).not.toEqual(erste);
  });

  it("lost ohne Vorgabe der Ordnung nichts aus", () => {
    expect(loseReihenfolge("IBGH2", ibgh3, () => 0)).toBeNull();
    expect(loseReihenfolge("VDH-VK3", ibgh3, () => 0)).toBeNull();
  });

  it("sortiert nach der Folge, Unbekanntes hinten", () => {
    expect(inFolge([u("a"), u("neu"), u("b")], ["b", "a"]).map((x) => x.exerciseId)).toEqual(["b", "a", "neu"]);
  });

  it("zieht ab, nie unter null, ungültige Eingaben zählen nicht", () => {
    expect(abzug(undefined, 0.5, 10)).toBe(9.5);
    expect(abzug("3,5", 5, 10)).toBe(0);
    expect(abzug("abc", 1, 10)).toBe(9);
  });

  it("führt nach Laufschema, mit Ansagen nur wo die Richter:in spricht", () => {
    const schritte = helferSchritte("IBGH3", "Internationale Begleithundprüfung 3", "Freifolge", 1)!;
    expect(schritte.some((s) => s.ansage === "Bitte beginnen.")).toBe(true);
    expect(schritte.some((s) => !s.ansage)).toBe(true);
  });

  it("sagt im Obedience eine zufällige Folge an, die nach dem Neuladen gleich bleibt", () => {
    const schritte = helferSchritte("FCI-Obedience 1", "Obedience", "Freifolge", 7)!;
    expect(schritte).toEqual(helferSchritte("FCI-Obedience 1", "Obedience", "Freifolge", 7));
    expect(schritte.every((s) => s.ansage)).toBe(true);
    expect(helferSchritte("VDH RO 1", "Rally Obedience", "Freifolge", 7)).toBeNull();
    expect(helferSchritte("VDH-VK3", "Turnierhundsport", "Freifolge", 7)).toBeNull();
  });

  it("vergisst den Zwischenstand nach sechs Stunden", () => {
    const stand = { ...neuerStand(1), beginn: 1000 };
    expect(probeGiltNoch(stand, 1000 + 5 * 3_600_000)).toBe(true);
    expect(probeGiltNoch(stand, 1000 + 7 * 3_600_000)).toBe(false);
    expect(probeGiltNoch(null)).toBe(false);
  });
});
