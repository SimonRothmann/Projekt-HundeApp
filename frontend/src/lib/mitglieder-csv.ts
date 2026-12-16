import { MAX_DATEIGROESSE, parseCsv, parseDatum } from "@/lib/anmeldung-csv";
import { TEXTLAENGE } from "@/lib/textlaengen";

/**
 * Einlesen einer Mitgliederliste aus Excel oder einer anderen Vereinssoftware als CSV (VL8 Teil B).
 *
 * Reine Funktionen: Die Datei wird im Browser gelesen und geprüft; erst "Übernehmen" schickt die gültigen Zeilen
 * an den Server, der jede noch einmal prüft und die Zeilen den vorhandenen Personen zuordnet. Zerlegt wird wie bei
 * den Anmeldungen (`parseCsv`: Anführungszeichen, Komma oder Semikolon aus der Kopfzeile, Byte-Order-Mark).
 */

export { MAX_DATEIGROESSE };

/** Mehr Zeilen nimmt der Server je Aufruf nicht an (ClubMemberRecordService.MaxImportZeilen). */
export const MAX_MITGLIEDER_ZEILEN = 2000;

export type MitgliedSpalte = "nachname" | "vorname" | "nummer" | "eintritt" | "austritt";

/** Ohne Name weiß der Server nicht, wen die Zeile meint; Nummer und Daten sind freiwillig. */
export const PFLICHTSPALTEN: MitgliedSpalte[] = ["nachname", "vorname"];

/** Kopfzeile vergleichbar machen: klein, ohne Leerzeichen, Punkte, Bindestriche und Sternchen (Umlaute bleiben). */
function schluessel(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
}

// Auch die englischen Überschriften: Eine auf Englisch gespeicherte Liste lässt sich so wieder einlesen.
function spalteFuer(kopf: string): MitgliedSpalte | null {
  const k = schluessel(kopf);
  if (k === "nachname" || k === "familienname" || k === "lastname") return "nachname";
  if (k === "vorname" || k === "firstname") return "vorname";
  // "Mitgliedsnummer", "Mitgliedsnr.", "Mitglieds-Nr.", "Mitgl.-Nr.", "Nummer", "Nr."
  if (/^mitgl[a-zäöüß]*(nr|nummer)/.test(k) || k === "nr" || k === "nummer" || k === "membernumber") return "nummer";
  if (k.startsWith("eintritt") || k.startsWith("joining")) return "eintritt";
  if (k.startsWith("austritt") || k.startsWith("leaving")) return "austritt";
  return null;
}

/** Welche Spalte der Datei welches Feld ist - die jeweils erste passende gewinnt. */
export function ordneMitgliedSpalten(kopfzeile: string[]): Partial<Record<MitgliedSpalte, number>> {
  const zuordnung: Partial<Record<MitgliedSpalte, number>> = {};
  kopfzeile.forEach((kopf, index) => {
    const spalte = spalteFuer(kopf);
    if (spalte && zuordnung[spalte] === undefined) zuordnung[spalte] = index;
  });
  return zuordnung;
}

/** Liest nur TT.MM.JJJJ und JJJJ-MM-TT (so schreiben Excel und die gängigen Programme); alles andere ist null. */
export function parseMitgliedsdatum(text: string): string | null {
  const t = text.trim();
  return /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(t) || /^\d{4}-\d{1,2}-\d{1,2}$/.test(t) ? parseDatum(t) : null;
}

/** Was an einer Zeile nicht stimmt (der Server prüft zusätzlich Nummern, Doppelte und die Aufbewahrungsgrenze). */
export type MitgliederZeilenFehler = "name" | "zuLang" | "datum" | "reihenfolge";

export type MitgliederZeile = {
  /** Zeilennummer wie in der Tabelle (die Kopfzeile ist Zeile 1). */
  zeile: number;
  nachname: string;
  vorname: string;
  nummer: string | null;
  /** "JJJJ-MM-TT" oder null (leer oder unlesbar - dann steht `fehler`). */
  eintritt: string | null;
  austritt: string | null;
  fehler: MitgliederZeilenFehler | null;
};

export type MitgliederCsvLesen =
  | { art: "leer" }
  | { art: "spaltenFehlen"; fehlend: MitgliedSpalte[] }
  | { art: "zuViele"; anzahl: number }
  | { art: "ok"; zeilen: MitgliederZeile[] };

/** Liest den CSV-Text: Spalten über die Überschriften zuordnen, jede Zeile prüfen, vollständig leere Zeilen übergehen. */
export function leseMitglieder(csv: string): MitgliederCsvLesen {
  return leseMitgliederZeilen(parseCsv(csv));
}

/** Wie `leseMitglieder`, für schon zerlegte Zeilen (CSV oder Excel-Datei). */
export function leseMitgliederZeilen(saetze: string[][]): MitgliederCsvLesen {
  if (saetze.length === 0) return { art: "leer" };

  const zuordnung = ordneMitgliedSpalten(saetze[0]);
  const fehlend = PFLICHTSPALTEN.filter((s) => zuordnung[s] === undefined);
  if (fehlend.length > 0) return { art: "spaltenFehlen", fehlend };

  const feld = (satz: string[], spalte: MitgliedSpalte) => {
    const index = zuordnung[spalte];
    return index === undefined ? "" : (satz[index] ?? "").trim();
  };

  const zeilen: MitgliederZeile[] = [];
  saetze.slice(1).forEach((satz, index) => {
    if (satz.every((f) => f.trim() === "")) return;
    const nachname = feld(satz, "nachname");
    const vorname = feld(satz, "vorname");
    const nummer = feld(satz, "nummer");
    const eintrittText = feld(satz, "eintritt");
    const austrittText = feld(satz, "austritt");
    const eintritt = parseMitgliedsdatum(eintrittText);
    const austritt = parseMitgliedsdatum(austrittText);

    let fehler: MitgliederZeilenFehler | null = null;
    if (!nachname || !vorname) fehler = "name";
    else if (nachname.length > TEXTLAENGE.mitgliedsName || vorname.length > TEXTLAENGE.mitgliedsName || nummer.length > TEXTLAENGE.mitgliedsnummer) fehler = "zuLang";
    // Es stand etwas im Feld, aber kein lesbares Datum.
    else if ((eintrittText !== "" && eintritt === null) || (austrittText !== "" && austritt === null)) fehler = "datum";
    else if (eintritt && austritt && austritt < eintritt) fehler = "reihenfolge";

    zeilen.push({ zeile: index + 2, nachname, vorname, nummer: nummer || null, eintritt, austritt, fehler });
  });

  if (zeilen.length === 0) return { art: "leer" };
  return zeilen.length > MAX_MITGLIEDER_ZEILEN ? { art: "zuViele", anzahl: zeilen.length } : { art: "ok", zeilen };
}
