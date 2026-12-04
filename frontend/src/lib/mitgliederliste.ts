import { filtereKandidaten, gleicheGastPerson } from "@/lib/arbeitseinsaetze";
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

/** Nach Filter ("Aktuell" ohne Ausgetretene, "Ausgetreten" nur die) und Suche in Name und Nummer; leer heißt: alle des Filters. */
export function filtereMitgliederliste(liste: readonly VereinsMitglied[], suche: string, filter: Mitgliederfilter): VereinsMitglied[] {
  const imFilter = liste.filter((m) => filter === "alle" || m.isFormer === (filter === "ausgetreten"));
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
