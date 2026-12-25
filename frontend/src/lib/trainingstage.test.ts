import { describe, expect, it } from "vitest";
import { naechsterTrainingstag, schnellzugriff, startenHund, trainingstageHund, weitermachenHund, type HundStand } from "./trainingstage";
import type { Dog } from "./types";

const HEUTE = "2026-12-22";

function hund(id: string, date: string | null, mehr: Partial<Omit<HundStand, "dog">> & { dog?: Partial<Dog> } = {}): HundStand {
  return {
    hasTrainingRhythm: false,
    lastTraining: date ? { sessionId: `s-${id}`, date, exercises: [] } : null,
    ...mehr,
    dog: { id, name: id, ...mehr.dog } as Dog,
  };
}

const nie = () => false;

describe("naechsterTrainingstag und startenHund", () => {
  // HEUTE ist ein Dienstag: Mo = 1, Di = 2, Sa = 32.
  it("nennt heute, bis etwas eingetragen ist, dann den nächsten Tag", () => {
    expect(naechsterTrainingstag(hund("a", null, { trainingDays: 2 + 32 }), HEUTE)).toBe(HEUTE);
    expect(naechsterTrainingstag(hund("a", HEUTE, { trainingDays: 2 + 32 }), HEUTE)).toBe("2026-12-26");
    expect(naechsterTrainingstag(hund("a", HEUTE, { trainingDays: 2 }), HEUTE)).toBe("2026-12-29");
    expect(naechsterTrainingstag(hund("a", null, { trainingDays: 1 }), HEUTE)).toBe("2026-12-28");
  });

  it("bleibt still ohne Tage, in der Pause und beim archivierten Hund", () => {
    for (const mehr of [{ trainingDays: 0 }, {}, { trainingDays: 2, dog: { archivedAt: "2026-12-01" } }, { trainingDays: 2, dog: { pause: { startDate: HEUTE, endDate: null } as Dog["pause"] } }])
      expect(naechsterTrainingstag(hund("a", null, mehr), HEUTE)).toBeNull();
  });

  it("startet mit dem Hund, der heute dran ist, sonst mit dem zuletzt trainierten", () => {
    expect(startenHund([hund("a", "2026-12-21"), hund("b", "2026-12-10", { trainingDays: 2 })], HEUTE)).toEqual({ dogId: "b", trainingstag: HEUTE });
    expect(startenHund([hund("a", "2026-12-10"), hund("b", "2026-12-21", { trainingDays: 32 })], HEUTE)).toEqual({ dogId: "b", trainingstag: "2026-12-26" });
    expect(startenHund([hund("a", "2026-12-21")], HEUTE)).toEqual({ dogId: "a", trainingstag: null });
    expect(startenHund([], HEUTE)).toBeNull();
  });
});

describe("trainingstageHund", () => {
  it("nimmt den Hund mit dem jüngsten Training, bis 14 Tage her", () => {
    expect(trainingstageHund([hund("a", "2026-12-10"), hund("b", "2026-12-20")], 0, nie, HEUTE)?.id).toBe("b");
    expect(trainingstageHund([hund("a", "2026-12-08")], 0, nie, HEUTE)?.id).toBe("a");
    expect(trainingstageHund([hund("a", "2026-12-07")], 0, nie, HEUTE)).toBeNull();
  });

  it("bleibt weg bei Rhythmus, unbekanntem Rhythmus, Pause, Terminen oder Wegklicken", () => {
    const nur = (h: HundStand, termine = 0, weg = false) => trainingstageHund([h], termine, () => weg, HEUTE);
    expect(nur(hund("a", HEUTE, { hasTrainingRhythm: true }))).toBeNull();
    expect(nur(hund("a", HEUTE, { hasTrainingRhythm: undefined }))).toBeNull();
    expect(nur(hund("a", HEUTE, { dog: { pause: { startDate: HEUTE, endDate: null } as Dog["pause"] } }))).toBeNull();
    expect(nur(hund("a", HEUTE, { dog: { archivedAt: "2026-12-01" } }))).toBeNull();
    expect(nur(hund("a", HEUTE), 1)).toBeNull();
    expect(nur(hund("a", HEUTE), 0, true)).toBeNull();
    expect(nur(hund("a", null))).toBeNull();
  });

  it("weicht nicht auf einen anderen Hund aus, wenn der jüngste schon Trainingstage hat", () => {
    expect(trainingstageHund([hund("a", HEUTE, { hasTrainingRhythm: true }), hund("b", "2026-12-20")], 0, nie, HEUTE)).toBeNull();
  });
});

describe("weitermachenHund", () => {
  it("nur ohne aktives Ziel und bis 30 Tage", () => {
    expect(weitermachenHund([hund("a", "2026-11-22")], [{ id: "a" }], HEUTE)?.hund.id).toBe("a");
    expect(weitermachenHund([hund("a", "2026-11-21")], [{ id: "a" }], HEUTE)).toBeNull();
    expect(weitermachenHund([hund("a", HEUTE)], [], HEUTE)).toBeNull();
  });
});

describe("schnellzugriff", () => {
  const hunde = [hund("erster", null), hund("zuletzt", HEUTE), hund("weg", HEUTE, { dog: { archivedAt: HEUTE } })];

  it("öffnet den zuletzt trainierten, sonst den ersten Hund", () => {
    expect(schnellzugriff("training", hunde, [])).toEqual({ art: "training", dogId: "zuletzt" });
    expect(schnellzugriff("training", [hund("erster", null)], [])).toEqual({ art: "training", dogId: "erster" });
  });

  it("legt die Fährte nur mit einem Fährtenhund", () => {
    expect(schnellzugriff("faehrte", hunde, ["erster"])).toEqual({ art: "faehrte", dogId: "erster" });
    expect(schnellzugriff("faehrte", hunde, [])).toBeNull();
  });

  it("ignoriert Unbekanntes", () => {
    expect(schnellzugriff("x", hunde, ["zuletzt"])).toBeNull();
    expect(schnellzugriff(null, hunde, [])).toBeNull();
  });
});
