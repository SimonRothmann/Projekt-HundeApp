import { describe, expect, it } from "vitest";
import { einrichtungAusgeblendetSchluessel, einrichtungsFortschritt, einrichtungsSchritte, type VereinEinrichtung } from "./verein-einrichtung";

const leer: VereinEinrichtung = {
  beschreibung: false, gruppe: false, trainerin: false, mitglieder: false, mitgliederliste: false, termin: false, arbeitsstundenSoll: false, oeffentlicheSeite: false,
};

describe("einrichtungsFortschritt", () => {
  it("zählt nur Pflichtschritte: 0 von 6, Soll ist optional", () => {
    expect(einrichtungsFortschritt(einrichtungsSchritte(leer))).toEqual({ erledigt: 0, gesamt: 6, fertig: false });
    expect(einrichtungsFortschritt(einrichtungsSchritte({ ...leer, arbeitsstundenSoll: true })).erledigt).toBe(0);
  });

  it("4 von 6", () => {
    const stand = { ...leer, beschreibung: true, gruppe: true, trainerin: true, termin: true };
    expect(einrichtungsFortschritt(einrichtungsSchritte(stand))).toEqual({ erledigt: 4, gesamt: 6, fertig: false });
  });

  it("fertig, sobald alle Pflichtschritte erledigt sind - auch ohne Soll", () => {
    const stand = { ...leer, beschreibung: true, gruppe: true, trainerin: true, mitglieder: true, mitgliederliste: true, termin: true };
    expect(einrichtungsFortschritt(einrichtungsSchritte(stand)).fertig).toBe(true);
  });
});

describe("einrichtungAusgeblendetSchluessel", () => {
  it("ist je Verein verschieden", () => {
    expect(einrichtungAusgeblendetSchluessel("a")).not.toBe(einrichtungAusgeblendetSchluessel("b"));
  });
});
