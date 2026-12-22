import { uebersetzbar } from "@/lib/i18n/sprachen";

/**
 * Die jüngste Fassung allein, samt den kleinen Bausteinen, die der Auszug
 * "Letzte Neuerung" braucht (Startseite, Profil).
 *
 * Eine eigene Datei, weil die vollständige Liste in versionshinweise.ts rund
 * 90 KB Quelltext (22 KB gepackt) groß ist und sonst mit der öffentlichen
 * Startseite ausgeliefert würde, nur damit sie ihren obersten Eintrag zeigen
 * kann. Dafür steht dieser Eintrag jetzt zweimal im Quelltext -
 * versionshinweise.test.ts hält ihn mit dem obersten Eintrag der Liste
 * gleich. Bei einer neuen Fassung also beides tauschen: den Eintrag oben in
 * VERSIONSHINWEISE einfügen und NEUESTE_VERSION durch denselben Eintrag
 * ersetzen (dazu die Nummer in aktuelle-version.ts); ein Test schlägt an,
 * wenn eines davon fehlt.
 *
 * Die Typen, AENDERUNGSART_LABEL und formatiereVeroeffentlichung wohnen hier,
 * damit der Auszug nichts aus versionshinweise.ts laden muss;
 * versionshinweise.ts gibt sie unverändert weiter.
 */

export type Aenderungsart = "neu" | "verbessert" | "behoben";

export const AENDERUNGSART_LABEL: Record<Aenderungsart, string> = {
  neu: uebersetzbar("Neu"),
  verbessert: uebersetzbar("Verbessert"),
  behoben: uebersetzbar("Behoben"),
};

export type Aenderung = {
  art: Aenderungsart;
  text: string;
  /** Optional: der ganze Punkt führt auf diese Adresse (neuer Tab). */
  link?: string;
};

export type Versionshinweis = {
  /** "0.9" oder "0.9.1" - siehe Nummerierungsregel oben. */
  version: string;
  /** Tag der Veröffentlichung als ISO-Datum (YYYY-MM-DD). */
  datum: string;
  /** Eine Zeile, die den Kern der Fassung benennt. Keine Aufzählung. */
  titel: string;
  aenderungen: Aenderung[];
};

/** Der oberste Eintrag von VERSIONSHINWEISE (der Test hält beide gleich). */
export const NEUESTE_VERSION: Versionshinweis = {
  version: "2.0",
  datum: "2026-12-22",
  titel: uebersetzbar("Vereinsleben: Termine, Mitteilungen und Mitglieder an einem Ort"),
  aenderungen: [
    {
      art: "neu",
      text: uebersetzbar("Der Reiter „Verein“ zeigt Termine, Prüfungstage, Arbeitseinsätze und Neuigkeiten deines Vereins auf einer Seite. Zu Terminen sagst du mit einem Tipp zu oder ab."),
    },
    {
      art: "neu",
      text: uebersetzbar("Mitteilungen: Die Verwaltung schreibt an den ganzen Verein, Trainer:innen an ihre Gruppen. Wichtiges kommt auch per E-Mail."),
    },
    {
      art: "neu",
      text: uebersetzbar("Gruppentraining kommt ins Tagebuch: Deine Trainer:in hakt ab, wer da war, und du übernimmst das Training mit einem Tipp für deinen Hund."),
    },
    {
      art: "neu",
      text: uebersetzbar("Vom Kurs in den Verein: Mit einem persönlichen Link wechseln Kursteilnehmende in ihre Gruppe, sehen Termine und Neuigkeiten und legen ihren Hund an."),
    },
    {
      art: "neu",
      text: uebersetzbar("Arbeitseinsätze: Sag mit „Ich helfe mit“ zu und lass dich am Vortag erinnern. Hat dein Verein ein Soll an Stunden, siehst du, wie weit du bist."),
    },
    {
      art: "neu",
      text: uebersetzbar("Mitgliederliste für den Verein: Nummer, Ein- und Austritt, Familie, Notiz und „Beitrag bezahlt“ je Jahr, auch für Personen ohne Dogity. Import aus Excel oder CSV, Export als CSV."),
    },
    {
      art: "neu",
      text: uebersetzbar("Öffentliche Vereinsseite mit Trainingszeiten, Kursen, Terminen und Prüfungen. Sie lässt sich auch in die eigene Webseite einbetten."),
    },
    {
      art: "neu",
      text: uebersetzbar("Prüfungsergebnis je Übung: Auf Wunsch trägst du die Punkte je Übung ein, und der Trainingsplan weist auf schwächere Übungen hin."),
    },
    {
      art: "neu",
      text: uebersetzbar("Für Verantwortliche: Die Checkliste „Verein einrichten“ führt durch die ersten Schritte, der Gruppenplan zeigt Schwerpunkte der letzten Wochen, Terminserien lassen sich als Ganzes ändern, und für die Hauptversammlung gibt es einen Jahresbericht zum Ausdrucken."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Im Profil unter „Untere Leiste“ wählst du, welche Reiter unten stehen. Der Wechsel zwischen den Reitern reagiert sofort."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Das Alter einer gelegten Fährte läuft auf der Startseite mit."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Die Karte bleibt beim Ablaufen auch bei schwachem Empfang sichtbar, und die untere Leiste wird auf dem iPhone nicht mehr abgeschnitten."),
    },
  ],
};

/**
 * "3. September 2026" - ausgeschrieben, weil 03.09.2026 sich schlechter liest.
 *
 * Die Uhrzeit 12:00 UTC ist kein Füllwert: Ein reines "2026-09-03" liest
 * JavaScript als Mitternacht UTC, und daraus wird in jeder westlich von
 * Greenwich gelegenen Zeitzone der 2. September. Mittags als Anker liegt von
 * UTC-11 bis UTC+11 sicher im selben Tag. Die feste Zeitzone hält zusätzlich
 * Server-Rendering (Container läuft unter UTC) und Hydration im Browser auf
 * derselben Zeichenkette.
 */
export function formatiereVeroeffentlichung(isoDatum: string, sprache: string = "de"): string {
  return new Date(`${isoDatum}T12:00:00Z`).toLocaleDateString(sprache === "en" ? "en-GB" : "de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Berlin",
  });
}
