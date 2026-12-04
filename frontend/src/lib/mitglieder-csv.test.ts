import { describe, expect, it } from "vitest";
import { leseMitglieder, MAX_MITGLIEDER_ZEILEN, ordneMitgliedSpalten, parseMitgliedsdatum } from "@/lib/mitglieder-csv";

describe("ordneMitgliedSpalten", () => {
  it("erkennt die Kopfzeilen tolerant (Groß/Klein, Umlaute, Mitgliedsnr., Mitglieds-Nr.)", () => {
    expect(ordneMitgliedSpalten(["NACHNAME", "vorname", "Mitgliedsnr.", "Eintrittsdatum", "Austritt am"])).toEqual({
      nachname: 0, vorname: 1, nummer: 2, eintritt: 3, austritt: 4,
    });
    expect(ordneMitgliedSpalten(["Familienname", "Vorname", "Mitglieds-Nr.", "Eintritt", "Austritt"])).toMatchObject({ nachname: 0, nummer: 2 });
    expect(ordneMitgliedSpalten(["Vorname", "Nachname", "Mitgliedsnummer"])).toEqual({ vorname: 0, nachname: 1, nummer: 2 });
    expect(ordneMitgliedSpalten(["Nr.", "Mitgl.-Nr.", "Straße"])).toEqual({ nummer: 0 });
  });

  it("nimmt die jeweils erste passende Spalte und überspringt Fremdes", () => {
    expect(ordneMitgliedSpalten(["Ort", "Nachname", "Nachname", "Telefon"])).toEqual({ nachname: 1 });
  });
});

describe("parseMitgliedsdatum", () => {
  it("liest TT.MM.JJJJ und JJJJ-MM-TT", () => {
    expect(parseMitgliedsdatum("31.12.2026")).toBe("2026-12-31");
    expect(parseMitgliedsdatum(" 1.2.2020 ")).toBe("2020-02-01");
    expect(parseMitgliedsdatum("2019-03-04")).toBe("2019-03-04");
  });

  it("lehnt andere Schreibweisen und nicht vorhandene Tage ab", () => {
    expect(parseMitgliedsdatum("3/4/2020")).toBeNull();
    expect(parseMitgliedsdatum("31.02.2020")).toBeNull();
    expect(parseMitgliedsdatum("2020")).toBeNull();
    expect(parseMitgliedsdatum("")).toBeNull();
  });
});

describe("leseMitglieder", () => {
  it("liest Semikolon-getrennte Dateien mit Byte-Order-Mark und Anführungszeichen", () => {
    const csv = '﻿Nachname;Vorname;Mitgliedsnr.;Eintritt;Austritt\r\n"Müller; Schmidt";Anna;A-12;01.02.2010;\r\nKlein;"Karl ""Charly"""; ;;31.12.2027\r\n';
    const lesen = leseMitglieder(csv);
    expect(lesen.art).toBe("ok");
    if (lesen.art !== "ok") return;
    expect(lesen.zeilen).toEqual([
      { zeile: 2, nachname: "Müller; Schmidt", vorname: "Anna", nummer: "A-12", eintritt: "2010-02-01", austritt: null, fehler: null },
      { zeile: 3, nachname: "Klein", vorname: 'Karl "Charly"', nummer: null, eintritt: null, austritt: "2027-12-31", fehler: null },
    ]);
  });

  it("erkennt das Komma als Trenner und liest JJJJ-MM-TT", () => {
    const lesen = leseMitglieder("Vorname,Nachname,Eintritt\nAnna,Abel,2015-05-05\n");
    expect(lesen).toEqual({
      art: "ok",
      zeilen: [{ zeile: 2, nachname: "Abel", vorname: "Anna", nummer: null, eintritt: "2015-05-05", austritt: null, fehler: null }],
    });
  });

  it("meldet fehlende Pflichtspalten", () => {
    expect(leseMitglieder("Vorname;Mitgliedsnummer\nAnna;1")).toEqual({ art: "spaltenFehlen", fehlend: ["nachname"] });
  });

  it("übergeht Leerzeilen und meldet eine leere Datei", () => {
    expect(leseMitglieder("")).toEqual({ art: "leer" });
    expect(leseMitglieder("Nachname;Vorname\n;;\n")).toEqual({ art: "leer" });
    const lesen = leseMitglieder("Nachname;Vorname\nAbel;Anna\n;;\nKlein;Karl");
    expect(lesen.art === "ok" && lesen.zeilen.map((z) => z.zeile)).toEqual([2, 4]);
  });

  it("kennzeichnet fehlerhafte Zeilen mit dem Grund", () => {
    const csv = [
      "Nachname;Vorname;Mitgliedsnummer;Eintritt;Austritt",
      "Abel;;1;;",
      `${"x".repeat(101)};Anna;2;;`,
      "Klein;Karl;" + "9".repeat(21) + ";;",
      "Lang;Lisa;3;gestern;",
      "Voss;Vera;4;01.01.2020;01.01.2019",
      "Gut;Gerd;5;01.01.2019;01.01.2020",
    ].join("\n");
    const lesen = leseMitglieder(csv);
    expect(lesen.art === "ok" && lesen.zeilen.map((z) => z.fehler)).toEqual(["name", "zuLang", "zuLang", "datum", "reihenfolge", null]);
  });

  it("nimmt höchstens 2.000 Zeilen", () => {
    const zeilen = (n: number) => "Nachname;Vorname\n" + Array.from({ length: n }, (_, i) => `N${i};V`).join("\n");
    expect(leseMitglieder(zeilen(MAX_MITGLIEDER_ZEILEN)).art).toBe("ok");
    expect(leseMitglieder(zeilen(MAX_MITGLIEDER_ZEILEN + 1))).toEqual({ art: "zuViele", anzahl: MAX_MITGLIEDER_ZEILEN + 1 });
  });
});
