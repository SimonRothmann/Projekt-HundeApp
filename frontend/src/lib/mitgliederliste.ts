import { csvFeld, filtereKandidaten, gleicheGastPerson } from "@/lib/arbeitseinsaetze";
import type { Sprache } from "@/lib/i18n";
import { tagAlsDatum } from "@/lib/kalendertag";
import { ortsformat } from "@/lib/ortsformat";
import type { VereinsMitglied } from "@/lib/types";

/**
 * Die Vereinsliste mit Stammdaten (VL8) - als reine Funktionen: Filter und Suche, der Hinweis "Gibt es schon", die
 * Auswahl des Hauptmitglieds und die Zeile unter dem Namen. Die Rechte und alle Grenzen entscheidet der Server
 * (ClubMemberRecordService); hier steht, was die Oberfläche zeigt und vor dem Senden prüft.
 */

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

export type Mitgliederfilter = "aktuell" | "ausgetreten" | "alle";

/**
 * Nach Filter ("Aktuell" ohne Ausgetretene, "Ausgetreten" nur die) und Suche in Name und Nummer; leer heißt: alle des Filters.
 * Mit `nurOffen` bleiben nur die, deren Beitrag im gewählten Jahr offen ist.
 */
export function filtereMitgliederliste(liste: readonly VereinsMitglied[], suche: string, filter: Mitgliederfilter, nurOffen = false): VereinsMitglied[] {
  const imFilter = liste.filter((m) => (filter === "alle" || m.isFormer === (filter === "ausgetreten")) && (!nurOffen || m.feeStatus === "open"));
  const gesucht = suche.trim();
  if (!gesucht) return imFilter;
  const nachName = new Set(filtereKandidaten(imFilter, gesucht));
  const nummer = gesucht.toLocaleLowerCase();
  return imFilter.filter((m) => nachName.has(m) || (m.memberNumber ?? "").toLocaleLowerCase().includes(nummer));
}

/** Die Person in der Liste, die schon so heißt (Konto oder nicht) - sonst undefined. Dann weist die Oberfläche darauf hin; anlegen geht trotzdem. */
export function gleichePerson(liste: readonly VereinsMitglied[], vorname: string, nachname: string, ausser?: string | null): VereinsMitglied | undefined {
  return gleicheGastPerson(liste.filter((m) => m.recordId === null || m.recordId !== ausser), vorname, nachname);
}

/**
 * Wer als Hauptmitglied in Frage kommt: Datensätze, die selbst keine Angehörigen einer anderen Familie sind
 * (eine Ebene), ohne die Person selbst. Wer Angehörige hat, kann nicht angehängt werden - dann gibt es keine Auswahl.
 */
export function hauptmitgliedKandidaten(liste: readonly VereinsMitglied[], selbst: VereinsMitglied | null, suche: string): VereinsMitglied[] {
  if (selbst && selbst.familySize > 0) return [];
  const moegliche = liste.filter((m) => m.recordId !== null && m.familyHeadId === null && m.recordId !== selbst?.recordId);
  return filtereKandidaten(moegliche, suche);
}

/** "31.12.2026" bzw. "31/12/2026" - ein Tag mit Jahr, wie ihn ein Verein in der Liste schreibt. */
export function datumMitJahr(iso: string, sprache: Sprache): string {
  return tagAlsDatum(iso).toLocaleDateString(ortsformat(sprache), { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Die Teile der kleinen Zeile unter dem Namen: Nummer, Eintrittsjahr, "ohne Konto", Familie, Austritt - nur, was es gibt. */
export function mitgliedZeile(t: Uebersetzer, m: VereinsMitglied, sprache: Sprache): string[] {
  const teile: string[] = [];
  if (m.memberNumber) teile.push(m.memberNumber);
  if (m.joinedOn) teile.push(t("seit {jahr}", { jahr: m.joinedOn.slice(0, 4) }));
  if (!m.hasAccount) teile.push(t("ohne Konto"));
  if (m.familyHeadName) teile.push(t("Familie {name}", { name: m.familyHeadName }));
  else if (m.familySize > 0) teile.push(t("Familie · {n}", { n: m.familySize }));
  if (m.leftOn) teile.push(m.isFormer ? t("ausgetreten {datum}", { datum: datumMitJahr(m.leftOn, sprache) }) : t("Austritt {datum}", { datum: datumMitJahr(m.leftOn, sprache) }));
  return teile;
}

/** Wie viele im Filter den Beitrag offen haben (die Zahl hinter dem Chip "Beitrag offen"). */
export function anzahlBeitragOffen(liste: readonly VereinsMitglied[], filter: Mitgliederfilter): number {
  return filtereMitgliederliste(liste, "", filter, true).length;
}

/** Der Beitragsstatus als Wort (nie nur Farbe); bei Angehörigen mit dem Namen des Hauptmitglieds. */
export function beitragText(t: Uebersetzer, m: Pick<VereinsMitglied, "feeStatus" | "familyHeadName">): string {
  switch (m.feeStatus) {
    case "paid":
      return t("bezahlt");
    case "open":
      return t("offen");
    case "viaFamily":
      return m.familyHeadName ? t("über {name}", { name: m.familyHeadName }) : t("über Familie");
    case "notActive":
      return t("nicht aktiv");
  }
}

/**
 * Die Liste als CSV (Nachname; Vorname; Mitgliedsnummer; Eintritt; Austritt; Familie; Dogity-Konto; Beitrag {Jahr}):
 * Semikolon und Byte-Order-Mark wie bei der Auswertung der Arbeitseinsätze, damit ein deutsches Excel sie richtig öffnet.
 * Bewusst ohne E-Mail und ohne Notiz. "Familie" ist der Name des Hauptmitglieds, bei diesem selbst leer.
 */
export function mitgliederAlsCsv(t: Uebersetzer, zeilen: readonly VereinsMitglied[], jahr: number, sprache: Sprache): string {
  // Englisch als JJJJ-MM-TT: "04/12/2026" läse der Import (und manches Excel) als 12. April.
  const datum = (iso: string | null) => (iso ? (sprache === "en" ? iso : datumMitJahr(iso, sprache)) : "");
  const beitrag = (m: VereinsMitglied) => (m.feeStatus === "viaFamily" ? t("über Familie") : beitragText(t, m));
  const saetze = [
    [t("Nachname"), t("Vorname"), t("Mitgliedsnummer"), t("Eintritt"), t("Austritt"), t("Familie"), t("Dogity-Konto"), t("Beitrag {jahr}", { jahr })],
    ...zeilen.map((m) => [
      m.lastName,
      m.firstName,
      m.memberNumber ?? "",
      datum(m.joinedOn),
      datum(m.leftOn),
      m.familyHeadName ?? "",
      m.hasAccount ? t("ja") : t("nein"),
      beitrag(m),
    ]),
  ];
  return "﻿" + saetze.map((z) => z.map(csvFeld).join(";")).join("\r\n") + "\r\n";
}

/** "mitglieder-2026.csv" - ohne den Vereinsnamen, der Dateinamen mit Sonderzeichen zurückließe. */
export function mitgliederCsvDateiname(jahr: number): string {
  return `mitglieder-${jahr}.csv`;
}
