import type { Metadata } from "next";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import {
  AUFSICHTSBEHOERDE,
  BETREIBER,
  HOSTING,
  NETZWERKDIENST,
  SICHERUNGSSPEICHER,
  SICHERUNG_AUFBEWAHRUNG,
  STAND,
} from "@/lib/rechtliches";
import { DatenschutzEn } from "./datenschutz-en";
import { Abschnitt, Liste } from "./datenschutz-bausteine";
import { Fassungswahl } from "./fassungswahl";

export const metadata: Metadata = {
  title: "Datenschutzerklärung",
  description:
    "Welche Daten Dogity speichert, warum, wie lange – und wie du Auskunft bekommst oder dein Konto löschst.",
  alternates: { canonical: "/datenschutz" },
};

/**
 * Informationspflicht nach Art. 13 DSGVO.
 *
 * Der Text beschreibt, was die App TATSÄCHLICH tut - jede genannte Stelle ist
 * im Code nachweisbar (Kartendaten, Ortssuche, Wetterdienst, Speicherung im
 * Browser, Sicherungen). Kommt eine Datenverarbeitung dazu oder fällt eine
 * weg, gehört dieser Text in denselben Commit: Eine Datenschutzerklärung, die
 * etwas anderes behauptet als der Code tut, ist schlimmer als keine.
 */
function DatenschutzDe() {
  return (
    <>
      <section className="py-12 sm:py-16">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">Datenschutzerklärung</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Dogity ist ein Trainingstagebuch. Damit es das sein kann, speichert es, was du einträgst – und sonst nichts.
          Es gibt keine Werbung, keine Analyse-Dienste, kein Tracking und keinen Weiterverkauf von Daten. Diese Seite
          beschreibt im Einzelnen, was gespeichert wird, warum, wie lange und welche Rechte du hast.
        </p>
      </section>

      <Abschnitt titel="1. Wer verantwortlich ist">
        <p className="text-foreground">
          {BETREIBER.name}
          <br />
          {BETREIBER.strasse}
          <br />
          {BETREIBER.plz} {BETREIBER.ort}
          <br />
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>
        </p>
        <p>
          Ein Datenschutzbeauftragter ist nicht bestellt; die gesetzlichen Voraussetzungen dafür liegen bei einem
          privat betriebenen Dienst dieser Größe nicht vor.
        </p>
      </Abschnitt>

      <Abschnitt titel="2. Welche Daten gespeichert werden">
        <p>Alles hier Genannte entsteht dadurch, dass du es einträgst oder die App benutzt:</p>
        <p className="font-medium text-foreground">Konto</p>
        <Liste
          punkte={[
            "Vor- und Nachname, E-Mail-Adresse",
            "Passwort – niemals im Klartext, sondern nur als nicht rückrechenbarer Hash",
            "optional eine Adresse zu einem Profilbild im Netz",
            "Zeitpunkt der Registrierung, Rolle (Mitglied, Trainer:in, Admin)",
          ]}
        />
        <p className="font-medium text-foreground">Hunde</p>
        <Liste
          punkte={[
            "Name, Rasse, Geburtstag, Geschlecht, Notizen und – wenn du eines hochlädst – ein Foto",
            "Trainingspausen des Hundes, wenn du sie einträgst: der Grund (verletzt, krank oder – bei Hündinnen – läufig), Beginn und Ende oder „bis auf Weiteres“, eine kurze Notiz und wer die Pause eingetragen hat",
            "Gesundheitseinträge des Hundes, wenn du sie einträgst: Impfungen, Entwurmung, Parasitenschutz, Tierarzttermine und Sonstiges mit Titel (etwa „Tollwut“), Datum, bei Terminen die Uhrzeit, „gültig bis“ bzw. „nächste fällig“, einer kurzen Notiz und wer den Eintrag angelegt hat; außerdem das Gewicht des Hundes in Kilogramm mit Datum, wenn du es einträgst. Das sind Angaben über das Tier und keine Gesundheitsdaten von Menschen im Sinne des Art. 9 DSGVO; sie sind trotzdem nur für dich und die Mitbesitzer:innen sichtbar (Abschnitt 8). Ein Foto des Impfpasses gibt es nicht – Dogity speichert keine Dateien dazu",
            "Merkzettel fürs nächste Training, wenn du etwas merkst: ein kurzer Text (zum Beispiel, was die Trainerin fürs nächste Mal angesagt hat), optional eine Übung aus dem Katalog, das Ziel („nächstes Training“, „nächste Woche“ oder ein Datum), ob und wann der Eintrag abgehakt wurde und wer ihn gemerkt hat. Dazu, wenn du sie angibst, die Tage und die Uhrzeit, an denen dein Hund meistens trainiert",
          ]}
        />
        <p className="font-medium text-foreground">Training</p>
        <Liste
          punkte={[
            "Datum, Uhrzeit und Dauer der Einheit",
            "Ort als Name und – wenn du ihn übernimmst – als Koordinaten",
            "Wetterdaten zu Ort und Zeitpunkt der Einheit",
            "geübte Übungen mit deiner Bewertung, Erfolg und Notizen",
            "Rückmeldungen deiner Trainer:innen zu einzelnen Übungen",
            "deine Antwort auf eine Trainer-Rückmeldung: Danke, Verstanden oder eine kurze Rückfrage",
            "Prüfungsergebnisse (Datum, Punkte, auf Wunsch auch je Übung, Notiz), wenn du ein Ziel abschließt",
          ]}
        />
        <p className="font-medium text-foreground">Fährten und Trails (Standortdaten)</p>
        <Liste
          punkte={[
            "die aufgezeichnete Fährte als Folge einzelner GPS-Punkte mit Zeitstempel und Genauigkeit",
            "der Weg des Hundes beim Ablaufen, ebenso als Punktfolge",
            "daraus errechnete Auswertungen: Abweichung, gefundene Gegenstände, Stockungen und je Verleitung, ob der Hund die Fährte gehalten hat",
            "beim Mantrailing: die Laufspur der Versteckperson, aufgezeichnet mit dem Gerät, das sie trägt, und in deinem Konto gespeichert – also die Standortdaten einer weiteren Person",
            "beim Mantrailing außerdem Angaben zum Trail (Trailalter, doppelblind, Negativ-Trail, Geruchsartikel als kurzer Text) und je Suche, ob die Person gefunden wurde und wie der Hund sie angezeigt hat",
            "bei der Schweißfährte (Jagd) außerdem Angaben zum Legen: Verfahren (Tupf-, Tropfverfahren oder Fährtenschuh), Wildart, Schweißmenge in Millilitern und Mindest-Stehzeit in Stunden",
            "bei der Fährte die gewählte Prüfungsstufe (z. B. IGP 3), damit Dogity Soll und Ist vergleichen kann",
            "je Ablauf, ob er aufgezeichnet oder aus einer GPX-Datei übernommen wurde",
          ]}
        />
        <p className="font-medium text-foreground">Verein und Gruppen</p>
        <Liste
          punkte={[
            "Mitgliedschaften, Beitrittsanfragen und Einladungen in einen Verein samt Status und der Angabe, ob die Anfrage über den Einladungslink oder QR-Code des Vereins kam; bei einer offenen Einladung die E-Mail-Adresse, die der Verein dafür eingegeben hat",
            "Rollen im Verein (Training, Ausbildungswart:in, Mitgliederverwaltung, Vorstand, Verwaltung), Gruppenzugehörigkeit und die Zuordnung zwischen Trainer:in und Hund",
            "geplante Gruppentrainings, an denen du teilnimmst oder die du leitest",
            "deine Zu- oder Absage zu einem Gruppentermin samt Zeitpunkt der Antwort",
            "Vereinsleben: deine Antworten zu Vereinsterminen und Arbeitseinsätzen, Mitteilungen, die Anwesenheit im Gruppentraining und die Mitgliederliste des Vereins – ausführlich in Abschnitt 11",
          ]}
        />
        <p className="font-medium text-foreground">Prüfungen des Vereins</p>
        <Liste
          punkte={[
            "Meldungen zu Prüfungstagen deines Vereins: Name, dein Hund (Name, Rasse, Alter), Ordnung, Startreihenfolge und – nach der Prüfung – das Ergebnis mit Punkten, auf Wunsch auch je Übung, und kurzer Bemerkung; ausführlich in Abschnitt 10",
          ]}
        />
        <p className="font-medium text-foreground">Arbeitseinsätze des Vereins</p>
        <Liste
          punkte={[
            "Teilnahme an Arbeitseinsätzen deines Vereins mit Datum, Titel und Stunden – eingetragen von der Verwaltung des Vereins",
            "auch Helfer:innen ohne Dogity-Konto: Vor- und gegebenenfalls Nachname mit ihren Einsätzen – eingetragen von der Verwaltung des Vereins, nicht von ihnen selbst",
          ]}
        />
        <p className="font-medium text-foreground">Anmeldung zu einer Gruppe (ohne Konto)</p>
        <Liste
          punkte={[
            "Angaben, die jemand im Anmeldeformular einer Gruppe einträgt, und die Haken der Trainer:innen dazu – ausführlich in Abschnitt 9",
          ]}
        />
        <p className="font-medium text-foreground">App ausprobieren (Gastzugang)</p>
        <p>
          Wer die App über „App ausprobieren“ nutzt, bekommt ein vorübergehendes Gastkonto mit erfundenen
          Beispieldaten, für das keine E-Mail-Adresse und kein Name erhoben werden. Gastkonto und alle darin angelegten
          Daten werden nach vier Stunden automatisch endgültig gelöscht; es werden keine E-Mails an Gastkonten
          verschickt. Zum Schutz vor Missbrauch wird die IP-Adresse kurzzeitig im Arbeitsspeicher für die Begrenzung
          der Anfragen verarbeitet. Wie viele Gastzugänge an einem Tag angelegt wurden und wie viele Gäste sich danach
          registriert haben, zählt Dogity nur als Summe je Tag – ohne Bezug zu einer Person.
        </p>
        <p className="font-medium text-foreground">Sonstiges</p>
        <Liste
          punkte={[
            "dein Lernfortschritt im Sachkunde-Fragentrainer und die Ergebnisse deiner Übungsprüfungen",
            "Benachrichtigungen innerhalb der App",
            "deine Einstellungen: Sprache, Land, Zeitzone (übernimmt Dogity von deinem Gerät, damit Tage, Fristen und Erinnerungen zu deiner Ortszeit passen), Schriftgröße, farbsichere Darstellung, Schrittlänge, ausgeblendete Bereiche, welche Reiter die untere Leiste zeigt, gewählte Sportarten, ob wichtige Benachrichtigungen auch per E-Mail kommen und welche Erinnerungen du bekommst (bei Trainer:innen mit gewählten Wochentagen und Uhrzeit)",
            "welche Erinnerungen dir schon geschickt wurden (Art, Termin bzw. Fährte oder Tag, Zeitpunkt) – nur als Merkzettel, damit eine Erinnerung nicht zweimal kommt; ausführlich in Abschnitt 7",
            "Geräte, auf denen du Push-Benachrichtigungen eingeschaltet hast: die Adresse des Geräts beim Push-Dienst seines Herstellers, die Schlüssel des Geräts zur Verschlüsselung, eine Kurzbezeichnung wie „iPhone (Safari)“ sowie Zeitpunkt der Anmeldung und der letzten Zustellung – ausführlich in Abschnitt 7",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="3. Standortdaten – der empfindlichste Teil">
        <p>
          Beim Aufzeichnen einer Fährte liest die App den Standort deines Geräts aus. Das ergibt eine metergenaue Spur
          davon, wo du wann unterwegs warst – die persönlichste Angabe, die Dogity speichert. Deshalb gilt:
        </p>
        <Liste
          punkte={[
            "Die Aufzeichnung läuft nur, wenn du sie selbst startest, und nur so lange, wie sie sichtbar läuft.",
            "Dein Browser fragt dich vorher um Erlaubnis; du kannst sie jederzeit widerrufen.",
            "Die Punkte bleiben auf dem Server von Dogity. Sie gehen an keinen Kartendienst und an keinen Dritten.",
            "Die Fährte sehen nur du, Mitbesitzer:innen des Hundes und Trainer:innen, denen der Hund zugeordnet ist.",
            "Löschst du die Fährte oder dein Konto, verschwinden die Punkte mit. Ausnahme: Löschst du dein Konto, bleiben Fährten an einem gemeinsamen Hund bei der anderen Person (siehe Abschnitt 12).",
            "Teilst du eine Fährte als Bild, entsteht es auf deinem Gerät – ohne Karte, ohne Koordinaten und ohne Uhrzeiten – und Dogity überträgt dabei nichts; wohin du das Bild weitergibst, entscheidest du.",
            "Übernimmst du einen Ablauf aus einer GPX-Datei (etwa vom GPS-Halsband deines Hundes), liest die App die Datei nur auf deinem Gerät. An Dogity geht nur der zugeschnittene Ablauf; andere Spuren, Wegpunkte und Angaben aus der Datei bleiben bei dir. Ersetzt er eine Linie vom Handy, wird die alte Linie gelöscht.",
            "Speicherst du eine Spur als GPX-Datei, entsteht sie auf deinem Gerät – mit Koordinaten und Uhrzeiten; wohin du sie weitergibst, entscheidest du.",
          ]}
        />
        <p>
          Beim Mantrailing gilt dasselbe für den Trail: Die Laufspur der Versteckperson entsteht mit dem Gerät, das
          sie trägt, und wird im Konto der Person gespeichert, die aufzeichnet – es sind also Standortdaten einer
          weiteren Person, die kein Konto haben muss. Sprich vorher mit ihr ab, dass ihr Weg aufgezeichnet wird. Die
          Spur ist für dieselben Personen sichtbar wie jede Fährte und verschwindet mit ihr. Die Angaben zum Trail
          (Alter, doppelblind, Negativ-Trail, Geruchsartikel, Fund und Anzeigeverhalten) beschreiben das Training und
          sind keine besonders geschützten Daten.
        </p>
        <p>
          Beim Eintragen eines Trainingsorts kannst du den aktuellen Standort übernehmen. Das ist ein einzelner Punkt,
          keine Aufzeichnung – und freiwillig, du kannst den Ort auch von Hand eintippen.
        </p>
        <p>
          Läufst du das Laufschema auf der Karte ab, nutzt dein Browser deinen Standort, um zu zeigen, wo du im
          Schema bist. Er wird nicht gespeichert und nicht an Dogity übertragen. Die Karte lädt dabei wie sonst den
          gezeigten Ausschnitt (siehe „Karte“). Das geht auch ohne Konto; dein Browser fragt dich vorher.
        </p>
      </Abschnitt>

      <Abschnitt titel="4. Auf welcher Rechtsgrundlage">
        <Liste
          punkte={[
            "Konto, Hunde, Trainings, Fährten, Merkzettel fürs nächste Training, Verein und Einstellungen: Art. 6 Abs. 1 lit. b DSGVO – ohne diese Daten gibt es die Funktion nicht, für die du dich angemeldet hast.",
            "Laufspur der Versteckperson beim Mantrailing: Art. 6 Abs. 1 lit. f DSGVO – mit der Versteckperson besteht kein Vertrag. Das berechtigte Interesse ist, dass die Person, die aufzeichnet, ihr Training dokumentieren kann; der Eingriff ist gering, weil die Versteckperson den Weg freiwillig geht und vorher davon weiß. Sie kann der Speicherung widersprechen; die Spur wird dann gelöscht.",
            "Anmeldung zu einer Gruppe über ein Anmeldeformular (ohne Konto): Art. 6 Abs. 1 lit. b DSGVO – siehe Abschnitt 9.",
            "Prüfungen des Vereins: Art. 6 Abs. 1 lit. b DSGVO für Meldung und Ergebnis, lit. f für die Prüfungsreife – siehe Abschnitt 10.",
            "Vereinsleben (Termine, Mitteilungen, Anwesenheit, Mitgliederliste, öffentliche Seite): siehe Abschnitt 11.",
            "Arbeitseinsätze des Vereins: Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse des Vereins ist, die Mithilfe seiner Mitglieder festzuhalten und anzuerkennen; eine Pflicht dazu gibt es nicht. Du kannst nach Art. 21 DSGVO widersprechen (Abschnitt 13), dann trägt die Verwaltung dich aus. Dasselbe gilt auch für Helfer:innen ohne Konto.",
            "E-Mails (Willkommen, Passwort zurücksetzen, Einladungen, Beitrittsanfragen und wichtige Mitteilungen deines Vereins): Art. 6 Abs. 1 lit. b DSGVO – sie gehören zu Konto und Vereinsfunktionen. Ob du die Mails zu Einladungen, Anfragen und Mitteilungen bekommst, wählst du schon bei der Registrierung (vorausgewählt); abbestellen kannst du sie jederzeit über den Link in der Mail, ohne Anmeldung, oder unter Profil → Funktionen.",
            "Push-Benachrichtigungen: Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG – sie beginnen erst, wenn du sie auf einem Gerät selbst einschaltest und der Browser oder das Betriebssystem dich um Erlaubnis gefragt hat. Du kannst sie jederzeit in der App ausschalten oder die Erlaubnis im Gerät zurücknehmen.",
            "Erinnerungen (Termin am Vortag, Fährte noch nicht abgelaufen, Gesundheit des Hundes, Merkzettel fürs Training, offene Rückmeldungen, Trainingstage, Wochenrückblick, einmaliger Anstoß zum ersten Training): Art. 6 Abs. 1 lit. b DSGVO – sie gehören zu den Funktionen, die du nutzt; alle außer dem Anstoß kannst du einzeln unter Profil → Funktionen abschalten. Die Nachfrage, wenn länger kein Training eingetragen ist: Art. 6 Abs. 1 lit. f DSGVO – mein Interesse, dass du dein Tagebuch weiterführst; du kannst ihr jederzeit widersprechen, am einfachsten mit dem Schalter „Trainingstage“. Kommen sie als Push, gilt zusätzlich die Einwilligung zu Push von oben.",
            "Schutz vor Missbrauch, Fehlersuche und Sicherheit des Betriebs: Art. 6 Abs. 1 lit. f DSGVO. Mein berechtigtes Interesse ist, dass der Dienst erreichbar bleibt und Konten nicht übernommen werden.",
            "Das Auslesen deines Standorts erlaubst du im Browser ausdrücklich und kannst die Erlaubnis jederzeit zurücknehmen.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="5. Speicherung auf deinem Gerät – warum es kein Cookie-Banner gibt">
        <p>
          Dogity setzt nur die zwei Cookies für die Anmeldung (erster Punkt) und legt sonst einige Werte im lokalen
          Speicher deines Browsers ab, und zwar nur diese:
        </p>
        <Liste
          punkte={[
            "zur Anmeldung zwei technisch notwendige Cookies mit deinen Anmelde-Schlüsseln – Skripte im Browser können sie nicht lesen, sie gehen nur an Dogity; das eine gilt etwa eine Stunde, das andere bis zum Abmelden, höchstens 60 Tage; ohne sie wärst du bei jedem Seitenwechsel abgemeldet. Dazu merkt sich die App im lokalen Speicher, bis wann die Sitzung gilt",
            "dein Name, deine E-Mail-Adresse und deine Rolle, damit die App sie beim Start nicht erst nachladen muss",
            "die zuletzt gewählte Kartenart, beim Fährtelegen die zuletzt gewählte Leitfaden-Stufe je Hund, die Schriftgröße, ob die farbsichere Darstellung an ist, welchen Neuerungs-Hinweis du schon gesehen hast, welchen Verein du zuletzt geöffnet hast und ob du die Checkliste „Verein einrichten“ ausgeblendet hast",
            "ob du die helle oder dunkle Darstellung gewählt hast, welche Hinweise du weggeklickt hast (App installieren, Push, Wartung), bei welchem Hund du die Frage nach den üblichen Trainingstagen übersprungen hast, welchen Hund du zuletzt angesehen hast und ob du Marker über Uhr oder Kopfhörer setzt",
            "welche Rückmeldungen deiner Trainer:in du schon gesehen hast (nur interne Kennungen, kein Text), ob du Trainer:in bist, Mitglieder verwaltest oder einem Verein angehörst, und welche Funktionen Dogity gerade anbietet – damit die App gleich mit den richtigen Reitern startet",
            "zwei technische Merker für kurze Zeit: dass ein Abmelden ohne Verbindung beim Server noch nachzuholen ist, und im Speicher des Browser-Tabs der Zeitpunkt, zu dem sich die App nach einem Update zuletzt selbst neu geladen hat",
            "wenn du ohne Konto die Sprache wählst (Deutsch oder English): diese Wahl, damit sie beim nächsten Besuch erhalten bleibt – eine reine Komforteinstellung, die nicht an den Server gesendet wird",
            "wenn du Push-Benachrichtigungen eingeschaltet hast: die Adresse deines Geräts beim Push-Dienst, damit das Abmelden sie wieder lösen kann",
            "zuletzt geladene Hunde, Trainings, Ziele, Statistik und Hundebilder als Zwischenspeicher, damit die App schnell startet und auch ohne Verbindung etwas zeigt – beim Abmelden und beim Anmelden einer anderen Person wird er gelöscht; dafür merkt sich die App die interne Kennung der zuletzt angemeldeten Person",
            "noch nicht abgeschickte Einträge, solange du offline bist – sie gehen an den Server, sobald wieder Verbindung besteht, und zwar nur mit deiner eigenen Anmeldung; meldest du dich vorher ab, bleiben sie bis zu deiner nächsten Anmeldung auf dem Gerät",
            "das Kürzel einer Prüfungsordnung, wenn du dich über deren öffentliche Seite registriert hast – nur bis du dein erstes Ziel angelegt hast; es wählt dort die Prüfung vor, mehr nicht",
            "eine laufende GPS-Aufzeichnung samt Standorten, damit sie ein Neuladen oder Absturz der App übersteht – sie wird gelöscht, sobald sie gespeichert oder verworfen ist",
            "ein laufendes geführtes Training (die gewählten Übungen und wie sie liefen), damit es ein Neuladen der App übersteht – es wird gelöscht, sobald du es gespeichert oder verworfen hast oder dich abmeldest; nach sechs Stunden wird es nicht mehr verwendet",
            "eine laufende Sachkunde-Übungsprüfung (die gezogenen Fragen und deine bisherigen Antworten) im Speicher des Browser-Tabs, damit sie ein Neuladen übersteht – sie wird gelöscht, sobald du abgegeben oder abgebrochen hast, und verschwindet spätestens mit dem Schließen des Tabs",
          ]}
        />
        <p>
          Das alles dient ausschließlich dem Betrieb der App, die du selbst aufgerufen hast, und ist damit nach § 25
          Abs. 2 TDDDG ohne Einwilligung zulässig. Nichts davon verlässt dein Gerät in Richtung Dritter, nichts davon
          dient der Messung deines Verhaltens. Deshalb gibt es hier auch nichts zuzustimmen oder abzulehnen – ein
          Banner wäre eine Frage ohne Gegenstand. Abmelden entfernt Anmeldung, Zwischenspeicher, laufende
          Aufzeichnungen, gesehene Rückmeldungen und deine Rolle im Verein; noch nicht abgeschickte Einträge, Kartenart, Leitfaden-Stufe, Schriftgröße, farbsichere Darstellung, Neuerungs-Hinweis, zuletzt geöffneter Verein, ausgeblendete Checkliste, Sprachwahl,
          helle oder dunkle Darstellung, weggeklickte Hinweise, übersprungene Frage, zuletzt angesehener Hund, Marker über Uhr oder Kopfhörer, die angebotenen Funktionen und die interne Kennung der zuletzt angemeldeten Person bleiben.
          Das Löschen der Browserdaten entfernt alles.
        </p>
        <p>
          Anders ist es beim vorgeschalteten Schutzdienst Cloudflare (siehe Abschnitt 6): Um automatisierte Angriffe
          von Menschen zu unterscheiden, kann er ein kleines Prüfskript in die Seite einfügen und ein kurzlebiges
          Sicherheits-Cookie setzen. Beides dient allein dem Schutz des Dienstes und ist nach § 25 Abs. 2 Nr. 2
          TDDDG ebenfalls ohne Einwilligung zulässig.
        </p>
      </Abschnitt>

      <Abschnitt titel="6. Server, Logdateien und Sicherungen">
        <p>
          Dogity läuft auf einem gemieteten Server bei {HOSTING.anbieter}. Standort der Server:{" "}
          {HOSTING.standort}. Mit dem Anbieter besteht ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO; er
          verarbeitet die Daten ausschließlich weisungsgebunden für den Betrieb.
        </p>
        <p>
          Vor dem Server steht {NETZWERKDIENST.anbieter} als Schutz- und Vermittlungsdienst. Jede Anfrage an Dogity
          läuft zuerst durch das Netz von Cloudflare: Dort wird die verschlüsselte Verbindung zu deinem Gerät
          aufgebaut, Angriffe und massenhafte automatisierte Zugriffe werden abgewehrt, und die Anfrage geht
          verschlüsselt weiter an den Server. Cloudflare verarbeitet dabei deine IP-Adresse und die übrigen
          Verbindungsdaten; weil die Verschlüsselung dort endet und neu aufgebaut wird, laufen auch die Inhalte der
          Anfragen durch dieses Netz. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO – mein berechtigtes Interesse ist
          ein Dienst, der erreichbar bleibt und Angriffe abhält. Mit Cloudflare besteht ein Vertrag zur
          Auftragsverarbeitung nach Art. 28 DSGVO.
        </p>
        <p>
          Cloudflare hat seinen Sitz in den {NETZWERKDIENST.sitz}. Bearbeitet werden Anfragen in der Regel in einem
          Rechenzentrum in deiner Nähe; eine Verarbeitung in den USA lässt sich aber nicht ausschließen. Cloudflare
          ist nach dem EU-US Data Privacy Framework zertifiziert, für das die EU-Kommission ein angemessenes
          Datenschutzniveau festgestellt hat (Art. 45 DSGVO). Außerdem kann Cloudflare deinen Browser bitten,
          fehlgeschlagene Verbindungen direkt an Cloudflare zu melden (Network Error Logging), und E-Mail-Adressen auf
          der Seite in eine verschlüsselte Form bringen, die erst dein Browser wieder lesbar macht – als Schutz vor
          Adresssammlern.
        </p>
        <p>
          Beim Aufruf der Seite fallen technisch notwendige Verbindungsdaten an – IP-Adresse, Zeitpunkt, aufgerufene
          Adresse, Browserkennung. Sie dienen dem Betrieb und der Abwehr von Angriffen (Art. 6 Abs. 1 lit. f DSGVO)
          und werden nicht mit deinem Konto zusammengeführt oder zu Auswertungen verwendet. Um das massenhafte
          Ausprobieren von Passwörtern zu begrenzen, zählt der Server außerdem kurzzeitig Anmeldeversuche je
          IP-Adresse.
        </p>
        <p>
          Meldest du dich an oder wird die Erneuerung deiner Anmeldung abgelehnt, hält der Server das mit der internen
          Kennung deines Kontos und dem Grund im Betriebsprotokoll fest, damit sich Abmeldungen und Fehler
          nachvollziehen lassen (Art. 6 Abs. 1 lit. f DSGVO). Diese Zeilen enthalten weder Passwort noch Token noch
          E-Mail- oder IP-Adresse. Das Protokoll liegt nur auf dem Server, beginnt mit jedem neuen Ausrollen der Anwendung neu und ist auf
          höchstens etwa 30 MB begrenzt; ältere Zeilen werden laufend überschrieben.
        </p>
        <p>
          Von der Datenbank wird täglich eine Sicherung erstellt. Sie wird verschlüsselt, bevor sie den Server
          verlässt – und zwar so, dass auf dem Server nur der Schlüssel zum Verschlüsseln liegt, nicht der zum
          Öffnen. Wer sich Zugang zum Server verschafft, kann die Sicherungen deshalb nicht lesen. Abgelegt werden
          sie auf dem Server selbst und zusätzlich bei {SICHERUNGSSPEICHER.anbieter} in einem Speicher, der fest auf
          die {SICHERUNGSSPEICHER.jurisdiktion} festgelegt ist. Auch mit diesem Anbieter besteht ein Vertrag zur
          Auftragsverarbeitung nach Art. 28 DSGVO.
        </p>
        <p>
          Aufbewahrt wird gestaffelt: {SICHERUNG_AUFBEWAHRUNG.lokal} Tage auf dem Server, ausgelagert{" "}
          {SICHERUNG_AUFBEWAHRUNG.taeglich} Tage für die täglichen Stände, {SICHERUNG_AUFBEWAHRUNG.woechentlich} Tage
          für die wöchentlichen und {SICHERUNG_AUFBEWAHRUNG.monatlich} Tage für die monatlichen. Löschst du etwas,
          ist es sofort aus der laufenden App verschwunden; aus den Sicherungen fällt es mit dem jeweiligen Stand
          heraus, im äußersten Fall also nach gut dreizehn Monaten. Sicherungen werden ausschließlich zur
          Wiederherstellung nach einem Ausfall verwendet.
        </p>
      </Abschnitt>

      <Abschnitt titel="7. Dienste Dritter">
        <p>Dogity bindet keine Analyse-, Werbe- oder Social-Media-Dienste ein. Diese Stellen sind beteiligt:</p>
        <p className="font-medium text-foreground">Karte (in deinem Browser)</p>
        <p>
          Dein Gerät zeichnet die Karte selbst, aus Kartendaten, die es direkt bei der{" "}
          <span className="text-foreground">OpenStreetMap Foundation</span> (Vereinigtes Königreich) abruft. Dabei
          erfährt diese technisch bedingt deine IP-Adresse und den gezeigten Kartenausschnitt. Schriften und Symbole
          der Karte liefert Dogity selbst aus; dafür geht nichts an Dritte. Schaltest du auf das Luftbild um, kommen
          die Bildkacheln von <span className="text-foreground">Esri</span>; dabei werden Daten in die USA übertragen.
          Das Luftbild wird nur geladen, wenn du es selbst auswählst – die Karte startet immer mit OpenStreetMap.
        </p>
        <p className="font-medium text-foreground">Ortssuche und Wetter (vom Server, nicht von deinem Gerät)</p>
        <p>
          Suchst du einen Trainingsort, fragt der Server von Dogity den Dienst{" "}
          <span className="text-foreground">Photon</span> (komoot GmbH, Berlin). Für das Wetter beim Fährtenlegen
          und -suchen und – bei Fährte, Schweißfährte und Trail – für Regen und Temperatur in der Zeit dazwischen fragt er{" "}
          <span className="text-foreground">Open-Meteo</span>. In beiden Fällen geht nur die Anfrage selbst hinaus –
          Suchbegriff beziehungsweise Koordinaten und Zeitpunkt bzw. Zeitraum. Deine IP-Adresse und dein Name
          werden nicht übermittelt; die Dienste sehen nur den Server von Dogity.
        </p>
        <p className="font-medium text-foreground">E-Mails</p>
        <p>
          Sobald der E-Mail-Versand eingerichtet ist, verschickt Dogity E-Mails nur in diesen Fällen: eine Willkommensmail nach der Registrierung, der Link zum
          Zurücksetzen deines Passworts auf Anfrage, und – wenn du es nicht abgeschaltet hast – Einladungen (in einen
          Verein, in eine Gruppe, als Trainer:in einer Gruppe, zum Mitbesitz eines Hundes), Beitrittsanfragen an
          die Verantwortlichen, die Entscheidung darüber und Mitteilungen deines Vereins oder deiner Gruppe, die als
          wichtig markiert sind (nur Titel und Link, nicht der Text). Alles andere erscheint nur in der App oder als Push. Bei der Registrierung wählst du, ob
          du diese Mails bekommst (das Häkchen ist vorausgewählt). Die Sprache, die du dabei eingestellt hast (Deutsch oder
          English), merkt sich Dogity: Mails und Push-Mitteilungen kommen in dieser Sprache, bis du sie im Profil änderst. Die Willkommensmail und jede dieser Mails enthalten
          einen Link zum Abmelden, der ohne Anmeldung wirkt; er enthält nur eine signierte Kennung deines Kontos,
          keine Angaben im Klartext. Die Mail zum
          Zurücksetzen des Passworts hat keinen solchen Link, weil du sie selbst angefordert hast. Versendet wird von einem eigenen
          Mailserver auf dem Server von Dogity bei {HOSTING.anbieter} – ohne Versanddienst, ohne weiteren
          Dienstleister. Er gibt die Mail direkt an deinen E-Mail-Anbieter weiter, verschlüsselt, sofern dieser das
          unterstützt, und behält sie nur, bis sie angenommen ist – ist dein Anbieter nicht erreichbar, höchstens
          zwei Tage. In seinem Protokoll stehen Empfängeradresse, Zeitpunkt und ob die Zustellung geklappt hat, nicht
          der Inhalt; es ist in der Größe begrenzt und wird laufend überschrieben.
        </p>
        <p>
          Schreibst du an {BETREIBER.email}, nimmt {NETZWERKDIENST.anbieter} die Mail an (Email Routing, siehe
          Abschnitt 6) und leitet sie an mein persönliches Postfach weiter, ohne sie selbst zu speichern. Deine
          Nachricht und deine Adresse nutze ich nur, um dir zu antworten (Art. 6 Abs. 1 lit. f DSGVO, geht es um
          dein Konto, lit. b), und lösche sie, wenn die Sache erledigt ist und keine Aufbewahrungspflicht besteht.
        </p>
        <p className="font-medium text-foreground">Erinnerungen (vom Server)</p>
        <p>
          Dogity schickt acht Arten von Erinnerungen und Meldungen von sich aus, als Meldung in der Glocke und – wo du Push
          eingeschaltet hast – als Push: am Vortag an einen Gruppentermin (wenn du Mitglied der Gruppe bist und nicht
          abgesagt hast), an einen Vereinstermin (wenn du nicht abgesagt hast) und an einen Arbeitseinsatz, zu dem du
          zugesagt hast, an eine gelegte Fährte, die noch nicht abgelaufen wurde (etwa drei Stunden nach dem Legen,
          solange der Ablauf noch möglich ist und dein Hund nicht in einer Trainingspause ist), an die Gesundheit
          deines Hundes (14 Tage vor Ablauf einer eingetragenen Frist wie einer Impfung und am Tag selbst, an einen
          Tierarzttermin am Vortag ab 18 Uhr – an dich und die Mitbesitzer:innen), an das, was du auf dem Merkzettel fürs
          nächste Training notiert hast (am Trainingstag, zwei Stunden vorher – an dich und die Mitbesitzer:innen; wann dein Hund trainiert, erkennt Dogity an deinen Gruppenterminen, deiner Angabe oder deinem
          Tagebuch), und – nur bei
          Trainer:innen – eine Zusammenfassung, wie viele Trainings auf eine Rückmeldung warten. An den Tagen, die du
          selbst als Trainingstage deines Hundes angibst, bekommen du und die Mitbesitzer:innen eine Meldung mit bis zu zwei
          Übungen aus eurem Plan (zwei Stunden vor der angegebenen Uhrzeit, sonst um 9 Uhr, höchstens eine am Tag und nur bis
          20 Tage nach dem letzten Training oder dem Angeben der Tage). Sonntags ab 18 Uhr kommt ein Wochenrückblick mit Zahl
          und Dauer eurer Trainings, wenn ihr in der Woche trainiert habt. Außerdem einmalig einen
          Anstoß zum ersten Training: drei Tage nach deinem ersten Hund ab 18 Uhr, wenn bis dahin für keinen deiner Hunde
          ein Training eingetragen ist. Und zwei Nachfragen, ebenfalls ab 18 Uhr: einmal, wenn vier Tage nach deinem ersten
          Trainingstag kein zweiter eingetragen ist, und einmal je Pause, wenn für einen Hund drei Wochen lang kein Training
          eingetragen wurde. Dafür schaut der Server auf die Tage mit eingetragenem Training, auf eingetragene Trainingspausen
          und darauf, ob Trainingstage angegeben sind. Alles außer dem Anstoß zum ersten Training schaltest du einzeln unter
          Profil → Funktionen ab; die beiden Nachfragen gehören zum Schalter „Trainingstage“. Bei der
          Zusammenfassung wählen Trainer:innen außerdem Wochentage und Uhrzeit. Der einmalige Anstoß hat keinen eigenen
          Schalter; als Push lässt er sich über die Push-Einstellung abschalten. Erinnerungen kommen nur zwischen 8 und
          22 Uhr deiner Ortszeit und nie per E-Mail. Damit eine
          Erinnerung nicht doppelt kommt, merkt sich der Server, welche er dir schon geschickt hat: Art, Termin bzw.
          Fährte oder Tag und Zeitpunkt, ohne den Text. Diese Merkzettel werden nach 60 Tagen gelöscht, spätestens mit
          deinem Konto. Ein Dritter erfährt dabei nichts, außer dem Push-Dienst, was für Push ohnehin gilt (siehe
          unten).
        </p>
        <p className="font-medium text-foreground">Push-Dienste der Gerätehersteller (vom Server)</p>
        <p>
          Schaltest du Push-Benachrichtigungen ein, schickt der Server die Nachricht an den Push-Dienst, den dein
          Browser oder dein Gerät dafür vorgibt: <span className="text-foreground">Apple</span> (Safari, auf dem
          iPhone nur für Dogity auf dem Home-Bildschirm), <span className="text-foreground">Google</span> (Chrome,
          Android und andere), <span className="text-foreground">Mozilla</span> (Firefox) oder{" "}
          <span className="text-foreground">Microsoft</span> (Edge unter Windows). Dieser Dienst erfährt die Adresse
          deines Geräts, Zeitpunkt und Größe der Nachricht – den Inhalt dagegen nicht: Er ist Ende-zu-Ende
          verschlüsselt (RFC 8291), nur dein Gerät kann ihn lesen. Je nach Anbieter kann die Verarbeitung auch in den
          USA stattfinden. Die Dienste sind eigene Verantwortliche; sie bekommen nur, was für die Zustellung nötig
          ist.
        </p>
        <p className="font-medium text-foreground">Ko-fi</p>
        <p>
          Die Seite verweist auf eine Spendenseite bei Ko-fi. Das ist ein gewöhnlicher Verweis, kein eingebettetes
          Fenster und kein Skript: Es geht nichts an Ko-fi, solange du nicht selbst darauf tippst. Was dort passiert,
          richtet sich nach den Bestimmungen von Ko-fi.
        </p>
      </Abschnitt>

      <Abschnitt titel="8. Wer deine Daten sonst sieht">
        <p>Innerhalb von Dogity sehen andere Menschen nur, was die Zusammenarbeit erfordert:</p>
        <Liste
          punkte={[
            "Mitbesitzer:innen eines Hundes sehen dessen Tagebuch vollständig. Mitbesitzer:in wird nur, wer eine Einladung annimmt. Bis dahin sieht die einladende Person nur die E-Mail-Adresse, die sie selbst eingegeben hat, und die eingeladene Person nur den Namen des Hundes und wer einlädt. Den eigenen Mitbesitz kannst du jederzeit beenden.",
            "Trainer:innen einer Gruppe, der du selbst beigetreten bist oder deren Einladung du angenommen hast, können deine Hunde betreuen. Sie sehen dann deren Trainings, Ziele und Fährten und können Rückmeldung geben. Du wirst benachrichtigt, sobald jemand einen deiner Hunde betreut; verlässt du die Gruppe, endet die Betreuung. Du kannst sie auch jederzeit selbst beenden: Unter „Verwalten“ beim Hund siehst du, welche Trainer:innen Einblick haben, und beendest die Betreuung dort mit einem Tipp. Die Trainer:in wird benachrichtigt und sieht den Hund danach nicht mehr.",
            "Zusagen zu Gruppenterminen: Die Trainer:innen der Gruppe, Ausbildungswart:in und Verwaltung des Vereins sowie die dem Termin zugeordneten Trainer:innen sehen mit Namen, wer zu- oder abgesagt hat. Die anderen Mitglieder deiner Gruppe sehen nur Zahlen, etwa „5 Zusagen“. Sagst du ab, bekommen die Trainer:innen des Termins eine Benachrichtigung mit deinem Vornamen.",
            "Trainingspausen deines Hundes sehen du und die Mitbesitzer:innen mit Grund, Zeitraum und Notiz. Trainer:innen, die den Hund betreuen, sehen nur, dass er pausiert und bis wann – nicht den Grund und nicht die Notiz. Der Trainingsplan, den sie sehen, hält in dieser Zeit an; deshalb sehen sie darin auch die Zeiträume früherer Pausen, die in den Plan fallen, aber nie den Verlauf mit Gründen. Alle anderen sehen nichts davon. Das stellt der Server sicher, nicht nur die Anzeige.",
            "Gesundheitseinträge deines Hundes (Impfungen, Entwurmung, Parasitenschutz, Tierarzttermine, Gewicht) sehen nur du und die Mitbesitzer:innen. Trainer:innen, die den Hund betreuen, sehen nichts davon – auch nicht, dass es solche Einträge gibt. Alle anderen sehen ebenfalls nichts. Das stellt der Server sicher, nicht nur die Anzeige.",
            "Den Merkzettel fürs nächste Training deines Hundes sehen und ändern nur du und die Mitbesitzer:innen. Trainer:innen, die den Hund betreuen, und alle anderen sehen nichts davon. Das stellt der Server sicher, nicht nur die Anzeige.",
            "Deine Antwort auf das Feedback einer Trainer:in (Danke, Verstanden, Rückfrage) sehen die Trainer:in, die es gegeben hat, und die Besitzer:innen des Hundes; sie löst bei der Trainer:in eine Benachrichtigung aus. Schreibt die Trainer:in neues Feedback, wird deine Antwort zurückgesetzt.",
            "Im Verein sehen die Rollen unterschiedlich viel, nie jedoch dein Trainingstagebuch: Trainer:innen sehen ihre Gruppen und deren Mitglieder. Ausbildungswart:in und Verwaltung sehen alle Gruppen des Vereins und die Meldelisten der Prüfungstage (Abschnitt 10). Die Mitgliederverwaltung und die Verwaltung sehen die Mitgliederliste mit Name und E-Mail-Adresse, die Beitrittsanfragen – darunter, ob sie über den Einladungslink des Vereins kamen – und die Einladungen; die Angaben, die der Verein dort selbst ergänzt, liest auch der Vorstand (Abschnitt 11). Der Vorstand und die Verwaltung sehen Name, Gruppenzugehörigkeit, Rollen und Mitglied-seit-Datum der Mitglieder sowie zusammengefasste Zahlen des Vereins (Mitglieder, Gruppen, Termine, Zusagen und Prüfungen als Summen) – keine Trainingstagebücher und keine E-Mail-Adressen.",
            "Arbeitseinsätze: Die Verwaltung des Vereins trägt ein, wer geholfen hat. Verwaltung und Vorstand sehen die Auswertung mit Namen, du siehst deine eigenen Einsätze, sonst niemand; die Vereinsübersicht zeigt nur Summen. Dieselben sehen die Einsätze der Helfer:innen ohne Konto; diese haben keine eigene Ansicht und wenden sich für Auskunft und Löschung an den Verein oder an die Kontaktadresse der Betreiber.",
            "Der Betreiber sieht in der Verwaltung zusammengezählte Kennzahlen, etwa wie viele der Konten der letzten 30 Tage einen Hund angelegt haben. Das sind Zahlen, keine Personen; dafür wird nichts im Browser gemessen.",
            "Wer dich in einen Verein, in eine Gruppe, als Trainer:in einer Gruppe oder als Mitbesitzer:in eines Hundes einlädt, sieht bis zu deiner Zusage nur die E-Mail-Adresse, die dabei eingegeben wurde – nicht deinen Namen. Lehnst du ab, bleibt es dabei.",
            "Der Betreiber kann aus technischen Gründen auf die Datenbank zugreifen, tut das aber nur zur Fehlersuche und zum Betrieb.",
          ]}
        />
        <p>
          Eine Weitergabe an Dritte zu Werbe- oder Auswertungszwecken findet nicht statt. Ein Verkauf ebenso wenig.
          Herausgabe an Behörden nur, soweit ich gesetzlich dazu verpflichtet bin.
        </p>
      </Abschnitt>

      <Abschnitt titel="9. Anmeldung zu einer Gruppe über ein Anmeldeformular">
        <p>
          Gruppen eines Vereins – etwa eine Welpengruppe – können ein Anmeldeformular mit Link und QR-Code anbieten.
          Wer sich darüber anmeldet, braucht <span className="text-foreground">kein Dogity-Konto</span> und wird auch
          keines – es sei denn, du nimmst später einen persönlichen Link der Trainer:in an (Abschnitt 11). Für diese Anmeldungen gilt:
        </p>
        <p className="font-medium text-foreground">Welche Daten gespeichert werden</p>
        <Liste
          punkte={[
            "Vor- und Nachname, Rufname und Rasse des Hundes, Wurftag und Telefonnummer – das, was du im Formular einträgst",
            "der Zeitpunkt der Anmeldung",
            "was die Trainer:innen dazu festhalten: an welchen Tagen du mit deinem Hund da warst, ob bezahlt ist, und – wenn sie eine anlegen – eine Notiz",
            "bei Anmeldungen, die ein Verein aus einem früheren Formular übernommen hat, der Zeitstempel von damals",
          ]}
        />
        <p className="font-medium text-foreground">Wozu</p>
        <p>
          Allein zur Organisation der Gruppe durch den Verein: damit die Trainer:innen wissen, wer angemeldet ist, dich
          bei Bedarf anrufen können, die Teilnahme festhalten und sehen, wer schon bezahlt hat. Zu anderen Zwecken
          werden die Angaben nicht verwendet, nicht weitergegeben und nicht verkauft.
        </p>
        <p className="font-medium text-foreground">Wer sie sieht</p>
        <p>
          Die Trainer:innen der Gruppe sowie Ausbildungswart:in und Verwaltung des Vereins, zu dem die Gruppe gehört – sonst niemand.
          Auch andere Mitglieder der Gruppe, andere Angemeldete und Besucher:innen der Seite sehen die Angaben nicht.
          Wer das Formular öffnet, sieht nur den Namen des Vereins und der Gruppe. Bei einer neuen Anmeldung erhalten
          die Trainer:innen der Gruppe eine Benachrichtigung in der App, in der Rufname und Rasse des Hundes stehen.
          Wechselt ein Hund in eine andere Gruppe desselben Vereins (etwa von der Welpen- in die Junghundegruppe),
          können die Trainer:innen die Anmeldung dorthin übernehmen. Dann sehen die Trainer:innen der neuen Gruppe die
          Angaben und erhalten eine Benachrichtigung mit Rufname und Rasse; die bisherige Gruppe sieht sie nicht mehr.
          „Bezahlt“ und die Anwesenheiten der bisherigen Gruppe entfallen.
        </p>
        <p className="font-medium text-foreground">Rechtsgrundlage</p>
        <p>
          Art. 6 Abs. 1 lit. b DSGVO: Die Angaben sind nötig, um deine Anmeldung zur Gruppe umzusetzen. Das Häkchen im
          Formular macht das sichtbar; ohne die Angaben ist eine Anmeldung nicht möglich.
        </p>
        <p className="font-medium text-foreground">Löschung</p>
        <Liste
          punkte={[
            "Die Trainer:innen können eine Anmeldung jederzeit löschen. Dabei verschwinden auch die Anwesenheitshaken, endgültig.",
            "Anmeldungen, an denen seit zwölf Monaten nichts mehr passiert ist – keine Anwesenheit, keine Änderung, nichts, das als bezahlt gesetzt wurde –, werden automatisch endgültig gelöscht. Geprüft wird täglich.",
            "Wird die Gruppe aufgelöst, werden ihre Anmeldungen mit gelöscht.",
            "Bis eine Löschung auch aus den Datenbanksicherungen verschwindet, dauert es so lange wie in Abschnitt 6 beschrieben.",
          ]}
        />
        <p>
          Auskunft, Berichtigung oder Löschung kannst du beim Verein verlangen, bei dem du dich angemeldet hast, oder
          per Nachricht an{" "}
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>
          . Die übrigen Rechte aus Abschnitt 13 gelten für dich genauso.
        </p>
      </Abschnitt>

      <Abschnitt titel="10. Prüfungen des Vereins">
        <p>
          Vereine können Prüfungstage planen. Die Prüfungsleitung des Vereins – Ausbildungswart:in und Verwaltung –
          trägt dafür die teilnehmenden Teams selbst ein; Mitglieder melden sich nicht in der App. Ein Team ist
          entweder ein Mitglied des Vereins mit einem seiner Hunde oder ein Gast ohne Dogity-Konto.
        </p>
        <p className="font-medium text-foreground">Welche Daten gespeichert werden</p>
        <Liste
          punkte={[
            "der Prüfungstag: Datum, Uhrzeit, Ort, Name der Richter:in, Meldeschluss und eine Bemerkung",
            "bei einem Mitglied-Team: der Name des Mitglieds, sein Hund (Name, Rasse, Alter), die Prüfungsordnung und die Startreihenfolge",
            "bei einem Gast-Team: Name von Hundeführer:in und Hund und – wenn die Prüfungsleitung sie einträgt – Verein und Rasse. Diese Angaben stammen von der Prüfungsleitung, nicht von den Gästen selbst, und stehen nur in dieser Prüfung",
            "das Ergebnis je Team: bestanden, nicht bestanden oder nicht angetreten, die Punkte, wenn die Ordnung welche hat, auf Wunsch auch je Übung, eine kurze Bemerkung, wer es eingetragen hat und wann",
            "die Prüfungsreife: Hat ein gemeldeter Hund ein laufendes Ziel zur selben Prüfungsordnung, sieht die Prüfungsleitung die Ampel, die Zählung (sicher, wackelig, offen) und die Liste der Übungen, die noch offen oder wackelig sind. Das Trainingstagebuch, Notizen, Bewertungen, Trainingspausen und der Stand im Sachkunde-Fragentrainer sind dabei nie zu sehen",
          ]}
        />
        <p className="font-medium text-foreground">Wozu</p>
        <p>Allein zur Durchführung von Prüfungen durch den Verein: Meldeliste, Starterliste, Ergebnisse.</p>
        <p className="font-medium text-foreground">Wer sie sieht</p>
        <p>
          Die Meldeliste samt Prüfungsreife und Ergebnissen sehen Ausbildungswart:in und Verwaltung des Vereins – sonst
          niemand. Alle anderen im Verein sehen nur, dass es einen Prüfungstag gibt: Datum, Uhrzeit, Ort, Ordnungen und
          Meldeschluss, keine Teams. Für die Auswahl beim Eintragen sieht die Prüfungsleitung die Namen der Vereinsmitglieder und
          deren Hunde (Name, Rasse, Alter) – nur im eigenen Verein und nur von Mitgliedern, deren Mitgliedschaft
          freigegeben ist oder die eine Rolle im Verein haben. Die Vereinsübersicht für Vorstand und Verwaltung enthält je Monat nur Summen (Prüfungen,
          Teams, bestanden), keine Namen.
        </p>
        <p className="font-medium text-foreground">Information der Betroffenen</p>
        <p>
          Weil das Mitglied nichts selbst bestätigt, erfährt es auf anderem Weg davon: Die Besitzer:innen des Hundes
          bekommen eine Benachrichtigung (in der App und, wenn eingeschaltet, als Push), wenn der Hund gemeldet wird,
          wenn die Meldung zurückgenommen oder die Prüfung abgesagt wird und wenn ein Ergebnis eingetragen ist. Auf der
          Hundeseite steht „Gemeldet“, solange die Prüfung ansteht. Ein bestandenes Ergebnis steht sofort als Leistung
          beim Hund; sie gehört dann der Familie, die sie wie jede Leistung ändern oder löschen kann. Wer mit der
          Meldung nicht einverstanden ist, wendet sich an den Verein; die Prüfungsleitung kann das Team austragen.
        </p>
        <p className="font-medium text-foreground">Rechtsgrundlage</p>
        <Liste
          punkte={[
            "Meldung und Ergebnis: Art. 6 Abs. 1 lit. b DSGVO – die Teilnahme an der Prüfung gehört zur Mitgliedschaft im Verein bzw., bei Gästen, zu ihrer Anmeldung zur Prüfung beim Verein.",
            "Prüfungsreife: Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse des Vereins ist, dass die Prüfungsleitung einschätzen kann, ob ein gemeldetes Team vorbereitet ist. Der Eingriff ist gering: Es werden nur Ampel und offene Übungen gezeigt, nie das Tagebuch, und du wirst bei der Meldung benachrichtigt. Du kannst widersprechen (Art. 21); die Prüfungsleitung trägt das Team dann aus, und die Prüfungsreife ist nicht mehr zu sehen.",
          ]}
        />
        <p className="font-medium text-foreground">Löschung</p>
        <Liste
          punkte={[
            "Die Angaben zu Gästen verschwinden endgültig, wenn die Prüfungsleitung das Team austrägt oder die Prüfung löscht.",
            "Verlässt ein Mitglied den Verein, oder wird sein Hund oder sein Konto gelöscht, wird das Team von seiner Person gelöst: Name und Hund sind dann nicht mehr zu sehen, in der Liste steht „Ehemaliges Mitglied“. Das Ergebnis bleibt ohne Personenbezug für die Zahlen des Vereins.",
            "Unter Profil → „Daten & Konto“ enthält „Meine Daten herunterladen“ deine Meldungen (Verein, Datum, Ordnung, Hund, Ergebnis). Die Angaben zu Gästen enthält sie nicht, denn sie gehören den Gästen.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="11. Vereinsleben">
        <p>Mitglieder eines Vereins haben in Dogity gemeinsame Termine, Mitteilungen und eine Mitgliederliste. Dafür gilt:</p>
        <p className="font-medium text-foreground">Vereinstermine und Arbeitseinsätze</p>
        <Liste
          punkte={[
            "Sagst du zu einem Termin deines Vereins zu oder ab, speichert Dogity die Antwort mit dem Zeitpunkt. Die Verwaltung sieht nur Zahlen, keine Namen.",
            "Bei Arbeitseinsätzen sehen Verwaltung und Vorstand, wer zugesagt hat, damit sie planen können. Absagen sehen sie nur als Zahl; alle anderen im Verein sehen nur Zahlen. Gezählt werden nur die Stunden, die die Verwaltung abhakt.",
            "Hat dein Verein ein Soll an Arbeitsstunden festgelegt, sehen du, die Verwaltung und der Vorstand deinen Stand.",
            "Deine Antworten werden gelöscht, wenn du dein Konto löschst. Verlässt du den Verein, verschwinden deine Antworten zu künftigen Terminen und zu allen Arbeitseinsätzen.",
          ]}
        />
        <p className="font-medium text-foreground">Mitteilungen</p>
        <Liste
          punkte={[
            "Mitteilungen an Verein oder Gruppe speichert Dogity mit Titel, Text, Zeitpunkt und Verfasser:in. Lesen können sie die Mitglieder des Vereins oder der Gruppe und die Trainer:innen der Gruppe.",
            "Sie werden nach 365 Tagen gelöscht. Löscht die Verfasser:in ihr Konto, bleibt die Mitteilung bis dahin ohne Namen stehen.",
          ]}
        />
        <p className="font-medium text-foreground">Anwesenheit im Gruppentraining</p>
        <Liste
          punkte={[
            "Die Trainer:innen deiner Gruppe, Ausbildungswart:in und Verwaltung können abhaken, ob du dabei warst, und sehen das. Du bekommst daraus den Vorschlag, das Training in dein Tagebuch zu übernehmen. Ob du das tust, sehen sie nicht.",
            "Mit deinem Konto wird auch die Anwesenheit gelöscht.",
          ]}
        />
        <p className="font-medium text-foreground">Vom Kurs zum Konto</p>
        <Liste
          punkte={[
            "Hast du dich ohne Konto zu einem Kurs angemeldet (Abschnitt 9), kann dir die Trainer:in einen persönlichen Link geben, der einmal und 14 Tage lang gilt. Nimmst du ihn an, wirst du Mitglied der Kursgruppe, und die Trainer:innen erfahren deinen Namen.",
            "Telefonnummer, Notizen sowie Zahlungs- und Anwesenheitsstand aus der Anmeldung bleiben beim Verein. Löschst du dein Konto, wird nur die Verknüpfung mit der Anmeldung aufgehoben.",
          ]}
        />
        <p className="font-medium text-foreground">Mitgliederliste des Vereins</p>
        <Liste
          punkte={[
            "Mitgliederverwaltung und Verwaltung können zu jeder Person Mitgliedsnummer, Ein- und Austritt, Familie, eine Notiz und je Jahr „Beitrag bezahlt“ eintragen (kein Betrag, kein Zahlungsweg), bei Personen ohne Konto zusätzlich den Namen. Der Vorstand kann das lesen.",
            "Für diese Liste ist dein Verein verantwortlich; Dogity speichert sie in seinem Auftrag (Art. 28 DSGVO).",
            "Die Angaben werden gelöscht, wenn du den Verein verlässt oder dein Konto löschst, bei Personen ohne Konto mit dem Ende des zweiten Kalenderjahres nach dem Austritt.",
            "Mit Konto findest du deine Angaben in deinem Datenexport, sonst gibt der Verein Auskunft.",
          ]}
        />
        <p className="font-medium text-foreground">Öffentliche Vereinsseite</p>
        <Liste
          punkte={[
            "Ein Verein kann Trainingszeiten, Kurse, Termine, Prüfungstage und eine Kontaktzeile öffentlich zeigen, auch eingebettet in seine Webseite. Was erscheint, entscheidet die Verwaltung.",
            "Namen von Mitgliedern und Trainer:innen zeigt Dogity dort nicht; ein Name erscheint nur, wenn der Verein ihn selbst in einen der Texte schreibt.",
            "Wer die Seite oder die Einbettung öffnet, verbindet sich mit Dogity. Dabei fallen nur die Verbindungsdaten aus Abschnitt 6 an.",
          ]}
        />
        <p className="font-medium text-foreground">Rechtsgrundlage</p>
        <Liste
          punkte={[
            "Antworten zu Terminen und Einsätzen, Mitteilungen, Anwesenheit und persönlicher Link: Art. 6 Abs. 1 lit. b DSGVO – ohne diese Angaben gibt es die Funktion nicht.",
            "Abgehakte Arbeitsstunden und der Stand zum Soll: Art. 6 Abs. 1 lit. f DSGVO, wie in Abschnitt 4 beschrieben.",
            "Mitgliederliste: Auf welcher Grundlage der Verein sie führt, bestimmt er selbst; in der Regel ist es die Mitgliedschaft.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="12. Wie lange gespeichert wird">
        <Liste
          punkte={[
            "Kontodaten und alles, was daran hängt: bis du das Konto löschst.",
            "Gastzugang („App ausprobieren“) mit allem, was darin angelegt wurde: vier Stunden, dann automatisch endgültig gelöscht.",
            "Einzelne Einträge – Trainings, Fährten, Hunde, Trainingspausen, Gesundheitseinträge, Einträge auf dem Merkzettel: bis du sie löschst.",
            "Gelöschte Fährten samt GPS-Punkten, Abläufen und Halten werden 30 Tage nach dem Löschen endgültig entfernt; Benachrichtigungen in der App 90 Tage nach ihrem Entstehen.",
            "Anmeldungen zu einer Gruppe ohne Konto (Abschnitt 9): bis die Trainer:innen sie löschen, spätestens zwölf Monate nach der letzten Anwesenheit, Änderung oder Anmeldung.",
            "Prüfungstage des Vereins mit Meldelisten (Abschnitt 10): bis die Prüfungsleitung sie löscht; Gastdaten mit der Prüfung bzw. dem Team. Die Ergebnisse bleiben ohne Personenbezug für die Zahlen des Vereins.",
            "Arbeitseinsätze des Vereins: bis die Verwaltung dich austrägt oder den Einsatz löscht, spätestens bis zum Ende des zweiten Kalenderjahres nach dem Einsatz (ältere werden automatisch endgültig gelöscht). Verlässt du den Verein oder löschst du dein Konto, bleiben nur die Stunden, ohne Bezug zu dir. Helfer:innen ohne Konto: bis die Verwaltung sie löscht, spätestens wenn ihr letzter Einsatz gelöscht ist.",
            "Antworten zu Vereinsterminen und Anwesenheit im Gruppentraining: bis du dein Konto löschst. Antworten zu Arbeitseinsätzen: bis du sie zurückziehst, den Verein verlässt oder dein Konto löschst, spätestens mit dem Einsatz (Abschnitt 11).",
            "Mitteilungen an Verein oder Gruppe: 365 Tage.",
            "Mitgliederliste des Vereins: bis du den Verein verlässt oder dein Konto löschst; Personen ohne Konto bis zum Ende des zweiten Kalenderjahres nach dem Austritt, früher, wenn der Verein sie löscht.",
            "Anmelde-Token auf dem Server: der kurzlebige nach einer Stunde, der Erneuerungs-Token spätestens nach 60 Tagen.",
            "Geräte für Push-Benachrichtigungen: bis du Push dort ausschaltest, dich abmeldest oder dein Konto löschst; ein Gerät, das der Push-Dienst nicht mehr kennt, wird beim nächsten Versand entfernt.",
            "Merkzettel „Erinnerung versendet“: 60 Tage, spätestens bis du dein Konto löschst.",
            "Mails von Dogity: Der Mailserver behält sie nur, bis dein E-Mail-Anbieter sie angenommen hat, höchstens zwei Tage; sein Protokoll (Empfänger, Zeitpunkt, Zustellung) ist in der Größe begrenzt und wird laufend überschrieben (Abschnitt 7).",
            `Mails an ${BETREIBER.email}: bis die Sache erledigt ist, sofern keine Aufbewahrungspflicht besteht.`,
            `Sicherungen der Datenbank: ${SICHERUNG_AUFBEWAHRUNG.lokal} Tage auf dem Server; ausgelagert ${SICHERUNG_AUFBEWAHRUNG.taeglich} Tage (tägliche Stände), ${SICHERUNG_AUFBEWAHRUNG.woechentlich} Tage (wöchentliche) und ${SICHERUNG_AUFBEWAHRUNG.monatlich} Tage (monatliche).`,
          ]}
        />
        <p>
          Löschst du dein Konto, werden dein Zugang, deine Hunde samt Trainingspausen, Gesundheitseinträgen und Merkzettel fürs Training, Trainings, Fährten, Ziele, Einstellungen, dein
          Lernfortschritt samt Ergebnissen der Übungsprüfungen, deine Zusagen zu Gruppenterminen, Vereinsterminen und Arbeitseinsätzen, deine Anwesenheiten, deine Angaben in der Mitgliederliste deines Vereins, die Geräte für Push-Benachrichtigungen, die Merkzettel zu versendeten Erinnerungen und deine Vereins- und Gruppenzugehörigkeiten entfernt; in den Meldelisten der Prüfungen deines Vereins bleibt nur das Ergebnis ohne dich und deinen Hund. Hunde, die du dir mit jemandem
          teilst, bleiben bei der anderen Person, samt den Trainings und Fährten, die du mit ihnen eingetragen hast;
          dein Name steht nicht mehr daran. Teilst du den Hund mit mehreren, gehen sie an die Person, die am längsten
          dabei ist. Möchtest du etwas davon nicht weitergeben, lösche es vorher. Wo du als Trainer:in
          Inhalte für einen Verein angelegt hast, bleiben diese Inhalte dem Verein erhalten, die Angabe deiner
          Urheberschaft wird aber entfernt. Anmeldungen zu Gruppen, die du als Trainer:in verwaltet hast, gehören dem
          Verein und bleiben bestehen; nur der Hinweis, dass du „bezahlt“ gesetzt oder jemanden abgehakt hast, wird
          entfernt.
        </p>
      </Abschnitt>

      <Abschnitt titel="13. Deine Rechte">
        <p>Nach der DSGVO stehen dir zu:</p>
        <Liste
          punkte={[
            "Auskunft über die zu dir gespeicherten Daten (Art. 15)",
            "Berichtigung falscher Daten (Art. 16)",
            "Löschung (Art. 17)",
            "Einschränkung der Verarbeitung (Art. 18)",
            "Herausgabe deiner Daten in einem übertragbaren Format (Art. 20)",
            "Widerspruch gegen Verarbeitungen, die auf berechtigtem Interesse beruhen (Art. 21)",
          ]}
        />
        <p className="text-foreground">
          Für Auskunft und Löschung musst du niemandem schreiben: Unter Profil → „Daten & Konto“ findest du „Meine Daten herunterladen“
          – das liefert dir alles Gespeicherte als Datei – und „Konto löschen“, das dein Konto samt Daten sofort
          entfernt.
        </p>
        <p>
          Für alles Übrige genügt eine Nachricht an{" "}
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>
          .
        </p>
        <p>
          Unabhängig davon kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO). Für mich
          zuständig ist:
        </p>
        <p className="text-foreground">
          {AUFSICHTSBEHOERDE.name}
          <br />
          {AUFSICHTSBEHOERDE.strasse}
          <br />
          {AUFSICHTSBEHOERDE.plz} {AUFSICHTSBEHOERDE.ort}
        </p>
      </Abschnitt>

      <Abschnitt titel="14. Sicherheit">
        <p>
          Die Verbindung ist durchgehend mit TLS verschlüsselt, auch zwischen Cloudflare und dem Server. Passwörter
          werden nur als Hash gespeichert. Anmeldungen laufen über kurzlebige Token, die sich serverseitig widerrufen
          lassen; wird ein bereits verbrauchter Token erneut vorgelegt, obwohl sein Nachfolger schon benutzt wurde,
          werden alle Sitzungen des Kontos beendet (ging nur die Antwort einer Erneuerung verloren, läuft die
          Anmeldung weiter), und wer sein Passwort ändert oder zurücksetzt, meldet damit alle anderen Geräte ab. Nach fünf falschen
          Passwörtern in Folge wird das Konto für einige Minuten gesperrt. Der Browser darf Inhalte nur
          aus festgelegten Quellen laden (Content-Security-Policy), und Anmeldeversuche sind je IP-Adresse begrenzt.
        </p>
      </Abschnitt>

      <Abschnitt titel="15. Automatisierte Entscheidungen">
        <p>
          Eine automatisierte Entscheidung mit rechtlicher Wirkung findet nicht statt. Dogity erstellt allerdings aus
          deinen eigenen Bewertungen einen Trainingsvorschlag: Übungen, die du schwächer bewertest, plant es häufiger
          ein. Das ist ein Vorschlag, den du jederzeit ändern oder ignorieren kannst.
        </p>
      </Abschnitt>

      <Abschnitt titel="16. Kinder und Jugendliche">
        <p>
          Dogity richtet sich an Erwachsene. Wer jünger als 16 Jahre ist, sollte ein Konto nur mit Zustimmung der
          Eltern anlegen. Erfahre ich, dass ein Konto ohne diese Zustimmung besteht, lösche ich es.
        </p>
      </Abschnitt>

      <Abschnitt titel="17. Änderungen">
        <p>
          Kommt eine Funktion dazu, die Daten anders verarbeitet, ändert sich dieser Text mit. Über nennenswerte
          Änderungen informiert die Seite{" "}
          <a href="/neuerungen" className="text-primary-text underline underline-offset-4">
            Neuerungen
          </a>
          .
        </p>
      </Abschnitt>

      <p className="border-t border-border/60 py-8 text-xs text-muted-foreground">Stand: {STAND}</p>
    </>
  );
}

/**
 * Die Seite selbst: Server-Komponente, ausgeliefert wird die deutsche
 * (verbindliche) Fassung. Die englische Übersetzung steht daneben bereit und
 * erscheint erst im Browser bei englischer Oberfläche (Fassungswahl).
 */
export default function DatenschutzPage() {
  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4">
        <Fassungswahl deutsch={<DatenschutzDe />} englisch={<DatenschutzEn />} />
      </main>

      <MarketingFooter />
    </div>
  );
}
