import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { anzahlBeitragOffen, beitragText, datumMitJahr, filtereMitgliederliste, gleichePerson, hauptmitgliedKandidaten, mitgliederAlsCsv, mitgliedZeile } from "@/lib/mitgliederliste";
import { uebersetze } from "@/lib/i18n";
import { leseMitglieder } from "@/lib/mitglieder-csv";
import { TEXTLAENGE } from "@/lib/textlaengen";
import type { VereinsMitglied } from "@/lib/types";

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(werte?.[k] ?? ""));

function person(teil: Partial<VereinsMitglied> & { firstName: string; lastName: string }): VereinsMitglied {
  return {
    recordId: null, userId: null, displayName: `${teil.firstName} ${teil.lastName}`, hasAccount: false, memberNumber: null,
    joinedOn: null, leftOn: null, familyHeadId: null, familyHeadName: null, familySize: 0, isFormer: false, note: null, feeStatus: "open", ...teil,
  };
}

const karl = person({ firstName: "Karl", lastName: "Klein", recordId: "r1", memberNumber: "A-12", joinedOn: "2010-03-01", familySize: 2 });
const kim = person({ firstName: "Kim", lastName: "Klein", recordId: "r2", familyHeadId: "r1", familyHeadName: "Karl Klein" });
const max = person({ firstName: "Max", lastName: "Mustermann", userId: "u1", hasAccount: true });
const alt = person({ firstName: "Anna", lastName: "Älter", recordId: "r3", leftOn: "2025-12-31", isFormer: true });
const liste = [karl, kim, max, alt];

describe("filtereMitgliederliste", () => {
  it("zeigt Aktuell ohne Ausgetretene, Ausgetreten nur diese, Alle beide", () => {
    expect(filtereMitgliederliste(liste, "", "aktuell")).toEqual([karl, kim, max]);
    expect(filtereMitgliederliste(liste, "", "ausgetreten")).toEqual([alt]);
    expect(filtereMitgliederliste(liste, "", "alle")).toHaveLength(4);
  });

  it("sucht in Name (ohne Akzente und Schreibweise) und Nummer", () => {
    expect(filtereMitgliederliste(liste, "klein", "alle")).toEqual([karl, kim]);
    expect(filtereMitgliederliste(liste, "aelter", "alle")).toEqual([]);
    expect(filtereMitgliederliste(liste, "alter", "alle")).toEqual([alt]);
    expect(filtereMitgliederliste(liste, "a-12", "alle")).toEqual([karl]);
  });
});

describe("gleichePerson", () => {
  it("findet eine Person gleichen Namens, auch mit Konto, und lässt die bearbeitete aus", () => {
    expect(gleichePerson(liste, " max ", "MUSTERMANN")).toBe(max);
    expect(gleichePerson(liste, "Karl", "Klein", "r1")).toBeUndefined();
    expect(gleichePerson(liste, "Neu", "Person")).toBeUndefined();
  });
});

describe("hauptmitgliedKandidaten", () => {
  it("nimmt nur Datensätze ohne eigene Familie, nicht die Person selbst", () => {
    expect(hauptmitgliedKandidaten(liste, kim, "")).toEqual([karl, alt]);
    expect(hauptmitgliedKandidaten(liste, null, "klein")).toEqual([karl]);
  });

  it("bietet nichts an, wenn die Person selbst Angehörige hat", () => {
    expect(hauptmitgliedKandidaten(liste, karl, "")).toEqual([]);
  });
});

describe("mitgliedZeile", () => {
  it("nennt nur, was es gibt", () => {
    expect(mitgliedZeile(t, karl, "de")).toEqual(["A-12", "seit 2010", "ohne Konto", "Familie · 2"]);
    expect(mitgliedZeile(t, kim, "de")).toEqual(["ohne Konto", "Familie Karl Klein"]);
    expect(mitgliedZeile(t, max, "de")).toEqual([]);
    expect(mitgliedZeile(t, alt, "de")).toEqual(["ohne Konto", "ausgetreten 31.12.2025"]);
  });

  it("schreibt einen künftigen Austritt als Austritt", () => {
    expect(mitgliedZeile(t, { ...max, leftOn: "2027-12-31" }, "en")).toEqual(["Austritt 31/12/2027"]);
  });
});

describe("datumMitJahr", () => {
  it("schreibt Tag, Monat und Jahr ohne Zeitzonenverschiebung", () => {
    expect(datumMitJahr("2026-01-01", "de")).toBe("01.01.2026");
  });
});

describe("Beitrag offen", () => {
  const bezahlt = { ...karl, feeStatus: "paid" as const };
  const angehoerig = { ...kim, feeStatus: "viaFamily" as const };
  const ausgetretenOffen = { ...alt, feeStatus: "open" as const };
  const beitraege = [bezahlt, angehoerig, max, ausgetretenOffen];

  it("filtert auf offene Beiträge im gewählten Filter und zählt sie", () => {
    expect(filtereMitgliederliste(beitraege, "", "aktuell", true)).toEqual([max]);
    expect(filtereMitgliederliste(beitraege, "", "alle", true)).toEqual([max, ausgetretenOffen]);
    expect(anzahlBeitragOffen(beitraege, "aktuell")).toBe(1);
    expect(anzahlBeitragOffen(beitraege, "ausgetreten")).toBe(1);
  });

  it("schreibt den Status als Wort", () => {
    expect(beitragText(t, bezahlt)).toBe("bezahlt");
    expect(beitragText(t, max)).toBe("offen");
    expect(beitragText(t, angehoerig)).toBe("über Karl Klein");
    expect(beitragText(t, { feeStatus: "notActive", familyHeadName: null })).toBe("nicht aktiv");
  });
});

describe("mitgliederAlsCsv", () => {
  it("schreibt Kopf und Zeilen mit Semikolon, ohne E-Mail und ohne Notiz", () => {
    const zeilen = [
      { ...karl, feeStatus: "paid" as const, note: "geheim" },
      { ...kim, feeStatus: "viaFamily" as const },
      { ...max, leftOn: "2027-12-31" },
    ];
    const csv = mitgliederAlsCsv(t, zeilen, 2026, "de");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "Nachname;Vorname;Mitgliedsnummer;Eintritt;Austritt;Familie;Dogity-Konto;Beitrag 2026",
      "Klein;Karl;A-12;01.03.2010;;;nein;bezahlt",
      "Klein;Kim;;;;Karl Klein;nein;über Familie",
      "Mustermann;Max;;;31.12.2027;;ja;offen",
      "",
    ]);
    expect(csv).not.toContain("geheim");
  });

  it("lässt sich in beiden Sprachen wieder einlesen", () => {
    const tEn = (text: string, werte?: Record<string, string | number>) => uebersetze("en", text, werte);
    expect(tEn("Nachname")).toBe("Last name");
    for (const [uebersetzer, sprache] of [[t, "de"], [tEn, "en"]] as const) {
      const gelesen = leseMitglieder(mitgliederAlsCsv(uebersetzer, [{ ...karl, leftOn: "2027-06-30" }], 2026, sprache));
      expect(gelesen).toEqual({
        art: "ok",
        zeilen: [{ zeile: 2, nachname: "Klein", vorname: "Karl", nummer: "A-12", eintritt: "2010-03-01", austritt: "2027-06-30", fehler: null }],
      });
    }
  });

  it("schützt vor Formeln und Trennern in Namen", () => {
    const csv = mitgliederAlsCsv(t, [{ ...max, lastName: "=Summe(A1)", firstName: 'Max; "M"' }], 2026, "de");
    expect(csv).toContain("'=Summe(A1);\"Max; \"\"M\"\"\";");
  });
});

describe("Frontend und Backend meinen dieselben Längen", () => {
  const quelle = readFileSync(join(process.cwd(), "..", "backend", "src", "Dogity.Application", "Common", "Textlaengen.cs"), "utf8");
  const wert = (name: string) => {
    const treffer = new RegExp(`\\b${name}\\s*=\\s*(\\d+);`).exec(quelle);
    if (!treffer) throw new Error(`${name} steht nicht in Textlaengen.cs - umbenannt? Dann diesen Test nachziehen.`);
    return Number(treffer[1]);
  };

  it("Name und Nummer in der Vereinsliste (Textlaengen.cs)", () => {
    expect(TEXTLAENGE.mitgliedsName).toBe(wert("MitgliedsName"));
    expect(TEXTLAENGE.mitgliedsnummer).toBe(wert("Mitgliedsnummer"));
    expect(TEXTLAENGE.mitgliedsNotiz).toBe(wert("MitgliedsNotiz"));
  });
});
