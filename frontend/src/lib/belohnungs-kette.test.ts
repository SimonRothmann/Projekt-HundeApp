import { describe, expect, it } from "vitest";
import { kettenVorschlag } from "./belohnungs-kette";
import type { RegulationExerciseInfo, TrainingSession } from "./types";

const pruefung = ["a", "b", "c", "d", "e"].map((id) => ({ exerciseId: id, exerciseName: id.toUpperCase() }) as RegulationExerciseInfo);
const kategorie: Record<string, string> = { a: "Unterordnung", b: "Unterordnung", c: "Fährte", d: "Unterordnung", e: "Unterordnung" };
const katalog = (id: string) => ({ category: kategorie[id] });

const einheit = (date: string, gut: string[], rewardFreeExercises: number | null = null) =>
  ({
    date,
    rewardFreeExercises,
    exercises: gut.map((id) => ({ exerciseId: id, exerciseName: id.toUpperCase(), success: true, rating: 4 })),
  }) as unknown as TrainingSession;

const namen = (sessions: TrainingSession[]) => kettenVorschlag(pruefung, sessions, katalog)?.map((u) => u.name) ?? null;

describe("kettenVorschlag", () => {
  it("braucht zwei Übungen, die sitzen und auf dem Platz gehen", () => {
    expect(namen([einheit("2026-12-01", ["a", "c"])])).toBeNull();
    expect(kettenVorschlag(pruefung, null, katalog)).toBeNull();
  });

  it("beginnt mit zwei in Prüfungsreihenfolge, ohne Fährte", () => {
    expect(namen([einheit("2026-12-01", ["e", "d", "c", "b"])])).toEqual(["B", "D"]);
  });

  it("nimmt eine mehr als am jüngsten Tag geschafft, höchstens alle passenden", () => {
    const alle = ["a", "b", "d", "e"];
    expect(namen([einheit("2026-12-01", alle, 4), einheit("2026-12-10", alle, 2)])).toEqual(["A", "B", "D"]);
    expect(namen([einheit("2026-12-10", alle, 9)])).toEqual(["A", "B", "D", "E"]);
    expect(namen([einheit("2026-12-10", alle, 1)])).toEqual(["A", "B"]);
  });

  it("lässt weg, was zuletzt nicht gut lief", () => {
    const mies = einheit("2026-12-10", []);
    mies.exercises = [{ exerciseId: "a", exerciseName: "A", success: false, rating: 2 }] as TrainingSession["exercises"];
    expect(namen([einheit("2026-12-01", ["a", "b", "d"]), mies])).toEqual(["B", "D"]);
  });
});
