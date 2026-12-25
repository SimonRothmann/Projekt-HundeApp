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
  /** Optional: der ganze Punkt führt auf diese Adresse (fremde Seiten im neuen Tab). */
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
  version: "2.1",
  datum: "2026-12-23",
  titel: uebersetzbar("Dogity geht mit auf den Platz: geführtes Training und Laufschema auf der Karte"),
  aenderungen: [
    {
      art: "neu",
      text: uebersetzbar("Training starten: Dogity stellt euch für 10 bis 30 Minuten passende Übungen zusammen, sagt, warum gerade diese dran sind, und führt euch durch. Hakt etwas, steht da, wie es leichter wird. Läuft eine Übung mehrmals gut, kommt die nächste Stufe. Nach einer Prüfung mit Punkten je Übung setzt das Training dort an, wo welche gefehlt haben. Zu vielen Übungen gibt es das Laufschema auf der Karte. Danach ist der Eintrag schon ausgefüllt."),
    },
    {
      art: "neu",
      text: uebersetzbar("Laufschema auf eurem Platz: Zieh den Laufweg auf der Karte dorthin, wo ihr übt, und lauf ihn ab. Du siehst, wo du bist und was als Nächstes kommt. Für BH/VT, IBGH 1–3 und IGP 1–3, dazu Überraschungs-Fußarbeit und Ablage auf Zeit. Auch ohne Konto, schick es ruhig an deine Trainingsgruppe."),
      link: "/laufschema",
    },
    {
      art: "neu",
      text: uebersetzbar("Fährtenformen zum Nachlegen: Dogity schlägt beim Legen eine Form passend zur Prüfungsstufe vor, mit Winkeln und Gegenständen. Du ziehst und drehst sie auf der Karte, bis sie auf deine Wiese passt, und legst die Fährte daran entlang. Beim Legen steht da, wann der nächste Winkel oder Gegenstand kommt."),
    },
    {
      art: "neu",
      text: uebersetzbar("Der Prüfungstag für BH/VT, IBGH und IGP: was mitkommt, wie der Tag abläuft und was ein Fehler wirklich kostet. Meist weniger, als man denkt. In den letzten zwei Wochen steht der Link beim Ziel auf der Startseite."),
      link: "/pruefungstag/bh",
    },
    {
      art: "neu",
      text: uebersetzbar("Neu ab 2027: Rally Obedience und Hoopers bekommen am 1. Januar neue Regeln im VDH. Was bisher galt und was neu ist, steht jetzt nebeneinander."),
      link: "/pruefungsordnungen/neu-2027",
    },
    {
      art: "neu",
      text: uebersetzbar("Trainingstage: Sag Dogity, wann du mit deinem Hund trainierst, dann erinnert es dich an diesen Tagen – mit offenen Übungen aus eurem Trainingsplan, und die Startseite zeigt den nächsten Trainingstag. Du findest die Auswahl nach dem ersten Training auf der Startseite und immer beim Hund unter „Verwalten“. Ohne Mitteilungen legst du sie mit einem Tipp in den Kalender deines Telefons."),
    },
    {
      art: "neu",
      text: uebersetzbar("Die Startseite zeigt, was ihr zuletzt geübt habt, und schlägt ein Prüfungsziel vor."),
    },
    {
      art: "neu",
      text: uebersetzbar("Wochenrückblick: Sonntagabend siehst du, wie viel ihr in der Woche trainiert habt. Und wenn es länger ruhig war, fragt Dogity einmal nach. Beides schaltest du unter Profil → Funktionen ab."),
    },
    {
      art: "neu",
      text: uebersetzbar("Schnellzugriff: Halte das App-Symbol von Dogity auf dem Startbildschirm gedrückt und starte direkt mit „Training eintragen“ oder „Fährte legen“ (Android)."),
    },
    {
      art: "neu",
      text: uebersetzbar("Nach dem Speichern siehst du sofort, was ihr geschafft habt: wie viele Trainings und Minuten es diese Woche mit deinem Hund sind, oder welche Übung besser lief als beim letzten Mal."),
    },
    {
      art: "neu",
      text: uebersetzbar("Prüfungsreife: Habt ihr in den letzten acht Wochen nur an einem Ort trainiert, sagt Dogity es dir, bevor es auf den fremden Prüfungsplatz geht."),
    },
    {
      art: "neu",
      text: uebersetzbar("Prüfungstag vorbei? Dogity fragt auf der Startseite „Wie lief die Prüfung?“, und du trägst das Ergebnis mit zwei Tipps ein. Bestanden? Dann gibt es ein Bild mit eurem Hund zum Teilen."),
    },
    {
      art: "neu",
      text: uebersetzbar("„Lange nicht geübt“ beim Eintragen: Dogity schlägt Übungen vor, die ihr öfter gemacht habt, aber seit Wochen nicht mehr."),
    },
    {
      art: "neu",
      text: uebersetzbar("Probeprüfung: Geht beim Ziel eures Hundes alle Übungen der Prüfung der Reihe nach durch und tragt die Punkte ein. Dogity rechnet zusammen und speichert es als Training, das für eure Prüfungsreife mitzählt."),
    },
    {
      art: "neu",
      text: uebersetzbar("Fährte ansehen: Spiel den Ablauf deines Hundes auf der Karte ab, gerafft und mit allen Halten. Mit „Tempo“ siehst du, wo ihr langsamer oder schneller wart als sonst."),
    },
    {
      art: "neu",
      text: uebersetzbar("Läufigkeit: Dogity schätzt aus deinen Einträgen, wann die nächste kommt, und sagt dir, wenn ein Prüfungstermin in diese Zeit fällt."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Passwörter lassen sich beim Tippen anzeigen und brauchen keine Großbuchstaben und Ziffern mehr, dafür mindestens 10 Zeichen. Dein bisheriges Passwort gilt weiter."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Kurze Meldungen wie „Training gespeichert“ stehen jetzt über der unteren Leiste und verdecken die Reiter nicht mehr."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Besser mit Vorleseprogrammen: Formularfelder, Knöpfe und Überschriften haben jetzt überall einen klaren Namen, und Schrift auf farbigem Grund ist besser lesbar."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Bei der Fährte siehst du jetzt auch Regen und Temperatur während der Liegezeit, ab 30 Minuten. Bei älteren Fährten tippst du auf „Wetter laden“."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Genauere Fährte: Die Linie folgt beim Legen und Ablaufen jetzt eurem Gehtempo, und Winkel bleiben Winkel. Ein Marker kurz vor dem Beenden geht nicht mehr verloren."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Gemeinsamer Hund: Löscht jemand von euch das Konto, bleiben alle Trainings und Fährten im Tagebuch des Hundes."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Statistiken: Auf der Karte deines Hundes steht jetzt gleich, welche Übungen besser laufen als am Anfang."),
    },
    {
      art: "verbessert",
      text: uebersetzbar("Verein: Verschiebt sich ein Prüfungstag oder Arbeitseinsatz, bekommen alle Beteiligten Bescheid. Wer eine Gruppe leitet, gibt sie vor dem Austritt ab."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Bei BH, IBGH 1 und IBGH 2 steht bei „Ablegen unter Ablenkung“ jetzt der richtige Abstand: 10 oder 20 Meter statt Schritte, und wie du dabei stehst."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Prüfungsordnungen nachgeprüft: Der ganze Katalog ist noch einmal mit den Originalen der Verbände verglichen, Fehler sind berichtigt. Bei der IFH 1 muss die Fährte nur noch 60 statt 90 Minuten liegen. Beim Bringen auf ebener Erde in der IGP 1 und UPr 1 zählt nur noch die Wurfweite von 8 bis 12 Metern. In der Agility A0 gibt es weder Slalom noch Wippe, und im Vierkampf 3 ist der Hürdenlauf 80 Meter lang."),
    },
    {
      art: "behoben",
      text: uebersetzbar("„Zum Kalender“ öffnet auf dem iPhone jetzt direkt den Eintrag zum Hinzufügen. Bisher kam nur das Teilen-Menü, in dem der Kalender fehlte."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Die Zeile „Tritt einem Verein bei“ auf der Startseite verschwindet, sobald du eine Anfrage gestellt hast."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Klappt das Laden nicht, sagt Dogity das jetzt und bietet „Erneut versuchen“ an. Angefangene Texte gehen nicht mehr verloren, wenn du neben das Fenster tippst."),
    },
    {
      art: "behoben",
      text: uebersetzbar("Trainingsplan: Übungen, die du herausnimmst, bleiben in dieser Woche draußen. Der neue Plan kommt morgens statt mitten in der Nacht."),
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
