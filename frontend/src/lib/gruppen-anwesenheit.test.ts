import { describe, expect, it } from "vitest";
import { vorauswahl, vorgegebenerHund } from "@/lib/gruppen-anwesenheit";
import type { Dog, TerminAnwesenheit } from "@/lib/types";

const mitglied = (userId: string, attending: boolean | null, present = false) => ({
  userId,
  firstName: userId,
  lastName: "",
  attending,
  present,
});

describe("vorauswahl", () => {
  it("wählt vor dem ersten Speichern die Zusager:innen vor", () => {
    const liste: TerminAnwesenheit = {
      saved: false,
      members: [mitglied("a", true), mitglied("b", false), mitglied("c", null)],
    };
    expect([...vorauswahl(liste)]).toEqual(["a"]);
  });

  it("zeigt nach dem Speichern den gespeicherten Stand, auch wenn er leer ist", () => {
    const liste: TerminAnwesenheit = {
      saved: true,
      members: [mitglied("a", true), mitglied("b", false, true), mitglied("c", null)],
    };
    expect([...vorauswahl(liste)]).toEqual(["b"]);
    expect(vorauswahl({ saved: true, members: [mitglied("a", true)] }).size).toBe(0);
  });
});

describe("vorgegebenerHund", () => {
  const hund = (id: string, archivedAt: string | null = null) => ({ id, archivedAt }) as Dog;

  it("gibt nur bei genau einem aktiven Hund eine Vorgabe", () => {
    expect(vorgegebenerHund([hund("x")])).toBe("x");
    expect(vorgegebenerHund([hund("x"), hund("y")])).toBeNull();
    expect(vorgegebenerHund([])).toBeNull();
  });

  it("übergeht archivierte Hunde", () => {
    expect(vorgegebenerHund([hund("x"), hund("y", "2026-01-01")])).toBe("x");
  });
});
