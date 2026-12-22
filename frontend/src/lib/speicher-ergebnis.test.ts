import { describe, expect, it } from "vitest";
import { speicherErgebnis } from "./speicher-ergebnis";
import type { TrainingSession } from "./types";

const einheit = (id: string, date: string, durationMinutes = 30) => ({ id, date, durationMinutes }) as TrainingSession;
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

  it("schweigt beim Nachtragen älterer Tage und ohne geladenen Verlauf", () => {
    expect(speicherErgebnis([einheit("a", DIENSTAG)], einheit("b", "2026-12-20"), DIENSTAG)).toBeNull();
    expect(speicherErgebnis(null, einheit("b", DIENSTAG), DIENSTAG)).toBeNull();
  });
});
