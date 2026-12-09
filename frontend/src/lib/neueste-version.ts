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
  version: "1.12",
  datum: "2026-12-09",
  titel: uebersetzbar("Fährte: Prüfungsstufe, Verleitung und Hunde-GPS"),
  aenderungen: [
    {
      art: "neu",
      text: uebersetzbar("Fährte nach Prüfungsstufe: Wähle beim Legen oder danach die Stufe (z. B. IGP 3 oder IFH 2) – die Fährte zeigt dann Schritte, Schenkel, Winkel, Gegenstände, Verleitungen, Liegezeit und Ausarbeitungszeit neben dem Soll."),
    },
    {
      art: "neu",
      text: uebersetzbar("Verleitungen werden ausgewertet: Je Ablauf siehst du, ob dein Hund die Fährte gehalten hat oder der Verleitung gefolgt ist. Beim Legen zählt der Leitfaden die Verleitungen mit."),
    },
    {
      art: "neu",
      text: uebersetzbar("Bedingungen: In der Entwicklung deines Hundes zeigt Dogity, wie Untergrund, Bodenzustand, Temperatur, Wind und Liegezeit mit Abweichung, Fundquote und Winkeln zusammenhängen – ab 3 Abläufen je Gruppe."),
    },
    {
      art: "neu",
      text: uebersetzbar("Jede Spur lässt sich als GPX-Datei speichern, samt Markern und Abläufen."),
    },
    {
      art: "neu",
      text: uebersetzbar("Ablauf vom Hunde-GPS: Die GPX-Datei, z. B. vom Garmin Alpha, wird nur auf deinem Gerät gelesen und passend zugeschnitten. Hast du das Handy mitlaufen lassen, ersetzt die genauere Spur des Hundes dessen Linie – Kommentar und Angaben bleiben."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Bei großer Schrift passen Trainingsformular, Kopfzeile und Rückfragen besser aufs Telefon, und der Wochenbalken der Zielkarte füllt sich schon nach der ersten Wiederholung anteilig."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Auswahlfelder brechen in Safari nicht mehr in zwei Zeilen um, und die untere Leiste springt beim Start nicht mehr."),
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
