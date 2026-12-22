import { describe, expect, it } from "vitest";
import { schnellzugriff, trainingstageHund, weitermachenHund, type HundStand } from "./trainingstage";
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
