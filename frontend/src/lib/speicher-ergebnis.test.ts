import { describe, expect, it } from "vitest";
import { speicherErgebnis } from "./speicher-ergebnis";
import type { TrainingSession } from "./types";

const einheit = (id: string, date: string, durationMinutes = 30, exercises: Partial<TrainingSession["exercises"][number]>[] = []) =>
  ({ id, date, durationMinutes, exercises }) as TrainingSession;
const DIENSTAG = "2026-12-22";

describe("speicherErgebnis", () => {
  it("nennt das erste Training des Hundes", () => {
    expect(speicherErgebnis([], einheit("a", DIENSTAG), DIENSTAG)).toEqual({ art: "erstes" });
  });

  it("zählt die laufende Woche ab Montag, ohne die Vorwoche", () => {
    const bisher = [einheit("a", "2026-12-21", 20), einheit("b", "2026-12-20", 60)];
    expect(speicherErgebnis(bisher, einheit("c", DIENSTAG, 45), DIENSTAG)).toEqual({ art: "woche", trainings: 2, minuten: 65 });
  });

  it("rechnet den Sonntag zur Woche davor", () => {
    expect(speicherErgebnis([einheit("a", "2026-12-14")], einheit("b", "2026-12-20"), "2026-12-20")).toEqual({
      art: "woche",
      trainings: 2,
      minuten: 60,
    });
  });

  it("zählt ein am selben Tag ergänztes Training einmal, mit der neuen Dauer", () => {
    expect(speicherErgebnis([einheit("a", DIENSTAG, 20)], einheit("a", DIENSTAG, 50), DIENSTAG)).toEqual({
      art: "woche",
      trainings: 1,
      minuten: 50,
    });
  });

  it("nennt eine Übung, wenn sie die nächste Stufe erreicht, und danach nicht noch einmal", () => {
    const sitz = (rating: number) => ({ exerciseId: "s", exerciseName: "Sitzübung", success: true, rating });
    const montag = einheit("a", "2026-12-21", 30, [sitz(4)]);
    const heute = einheit("b", DIENSTAG, 30, [{ exerciseId: "f", exerciseName: "Fußarbeit", success: true, rating: 5 }, sitz(5)]);
    expect(speicherErgebnis([montag], heute, DIENSTAG)).toMatchObject({ art: "stufe", uebung: { exerciseName: "Sitzübung" } });
    // Am selben Tag ergänzt: Das stand schon da.
    expect(speicherErgebnis([heute, montag], { ...heute, durationMinutes: 40 }, DIENSTAG)).toMatchObject({ art: "woche" });
  });

  it("nennt eine Übung, die beim letzten Mal nicht gut lief und heute schon", () => {
    const sitz = (rating: number) => ({ exerciseId: "s", exerciseName: "Sitzübung", success: rating > 2, rating });
    const am = (id: string, tag: string, rating: number) => einheit(id, tag, 30, [sitz(rating)]);
    const heute = am("b", DIENSTAG, 4);
    expect(speicherErgebnis([am("a", "2026-12-21", 2)], heute, DIENSTAG)).toMatchObject({ art: "besser", uebung: { exerciseName: "Sitzübung" } });
    // Wieder mäßig oder zum ersten Mal geübt: Dazu gibt es nichts zu vergleichen.
    expect(speicherErgebnis([am("a", "2026-12-21", 2)], am("b", DIENSTAG, 2), DIENSTAG)).toMatchObject({ art: "woche" });
    expect(speicherErgebnis([einheit("a", "2026-12-21")], heute, DIENSTAG)).toMatchObject({ art: "woche" });
  });

  it("schweigt beim Nachtragen älterer Tage und ohne geladenen Verlauf", () => {
    expect(speicherErgebnis([einheit("a", DIENSTAG)], einheit("b", "2026-12-20"), DIENSTAG)).toBeNull();
    expect(speicherErgebnis(null, einheit("b", DIENSTAG), DIENSTAG)).toBeNull();
  });
});
