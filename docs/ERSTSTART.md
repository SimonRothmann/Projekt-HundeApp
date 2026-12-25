# Geführter Erststart

Status: **umgesetzt** (2026-09-02).

## Warum

Ein leeres Dashboard ist die härteste Hürde der App. Man sieht, dass etwas
fehlt, aber nicht, was als Erstes zu tun wäre — und wer nicht weiterkommt,
kommt nicht wieder.

## Der Weg

**Zuerst der Hund.** Alles Weitere hängt daran: Ziele, Trainings, die Zuordnung
zu einer Gruppe.

**Danach gabelt es sich**, und zwar sichtbar nebeneinander:

| Selbst loslegen | Über den Verein |
|---|---|
| Ziel setzen | Verein beitreten |
| Erstes Training eintragen | Trainingsgruppe beitreten |

**Einer der beiden Wege genügt.** Sie sind Alternativen, keine Reihenfolge —
deshalb steht „oder" dazwischen und nicht „danach". Der Erststart gilt als
erledigt, sobald jemand einen Hund hat **und** entweder ein Training eingetragen
hat **oder** in einer Trainingsgruppe ist.

Beide zu verlangen wäre falsch: Wer über den Verein kommt, trägt sein erstes
Training oft erst nach dem ersten Gruppentraining ein — und wer allein
trainiert, wird nie einem Verein beitreten.

**Wer das entscheidet:** Diese Festlegung führt das Backend
(`OnboardingService`, Feld `isComplete`); sie ist maßgeblich. Die Startseite
(`lib/erststart.ts`) liest das Feld und legt keine eigene Auslegung von
„erledigt" daneben. Eine Regel bleibt im Frontend, weil sie etwas anderes
regelt: **wie lange die Gabelung nach dem Erledigen noch steht**. Sie erscheint
erst nach dem ersten Training, nur solange noch kein Weg gegangen wurde und nur
in den ersten sieben Tagen danach (`GABELUNG_TAGE`) — eine Frage der Anzeige,
nicht des Fortschritts.

## Hund da, aber noch kein Training

Eine Auswertung zeigte: Viele Konten legen den Hund an und tragen nie ein
Training ein; die meisten kommen nach dem Anmeldetag nicht wieder. Deshalb gibt
es einen dritten Zustand, **`erstesTraining`** (`erststartZustand`): Hund da,
noch kein Training, nicht ausgeblendet - **unabhängig davon, ob schon eine Gruppe
besteht** (der Server-Entscheid `isComplete` gilt hier bewusst nicht: Wer nur in
der Gruppe ist, hat sein Training noch nicht eingetragen).

Die Karte (`ErstesTrainingKarte`) hat eine Hauptaktion: das
[geführte Training](GEFUEHRTES_TRAINING.md) des ältesten Hundes. Wer noch nichts
trainiert hat, hat auch nichts einzutragen, deshalb steht "Schon trainiert?
Eintragen" nur darunter; es öffnet das Eintragen-Fenster, in dem die Übungen der
Einstiegsprüfung schon vorgeschlagen sind (`lib/einstieg.ts`). Gleich nach dem
Anlegen des ersten Hundes führt die Startseite direkt ins geführte Training.
Darunter, nur ohne Ziel und mit bekannter
Profil-Sportart, der Vorschlag "{Einstiegsprüfung} als Ziel in 12 Wochen?"
(`zielvorschlag`): ein Tipp legt Ziel und Plan an (Zieldatum heute + 84 Tage,
später änderbar), danach steht der Hinweis "Ziel gesetzt" mit dem Weg zum Plan.
Ausblendbar wie die übrigen Karten; sie verschwindet mit dem ersten Training,
dann folgt (falls zutreffend) die Gabelung.

### Der Anstoß nach drei Tagen

Wer drei Tage nach dem ersten Hund noch kein Training hat, bekommt **einmal**
eine Erinnerung (Glocke und Push, keine Mail): "Zeit fürs erste Training mit
{Hund}? ..." mit Link ins geführte Training. Sie folgt dem Muster der übrigen
Erinnerungen (`ErinnerungService`, `Erinnerungsregeln.ErstesTrainingErinnerungen`,
`sent_reminders`):

- ab dem dritten Kalendertag nach dem ersten Hund (früheste aktive
  `dog_owners`-Zeile), ab 18 Uhr Ortszeit der Person, Ruhezeit 8-22 Uhr;
- nur einmal je Konto (Kennung ohne Bezug und Tag); längstens bis zum 30. Tag -
  so greift der Anstoß beim ersten Lauf nach dem Deploy auch für Konten, deren
  erster Hund 3 bis 30 Tage alt ist, ältere nicht;
- "kein Training" gilt über alle eigenen, nicht gelöschten und nicht archivierten
  Hunde, Einträge von Mitbesitzer:innen zählen mit;
- nicht an Tagen, an denen der Hund pausiert; nie für Gastkonten;
- kein eigener Schalter; Push lässt sich wie bisher insgesamt abschalten.

## Nach dem ersten Training: Erinnerungen

Damit nach dem ersten Eintrag ein Anlass zum Zurückkommen bleibt (Glocke und
Push, nie Mail; kein Vorwurf, keine Serien):

| Erinnerung | Wann | Schalter |
|---|---|---|
| Trainingstag | laut selbst angegebenem Rhythmus, zwei Stunden vorher bzw. um 9 Uhr, je Person höchstens eine am Tag; nicht nach Merkzettel oder Gruppentermin und nur bis 20 Tage nach dem letzten Training oder dem Speichern der Tage | Trainingstage |
| Zweites Training | einmal je Konto, 4 bis 30 Tage nach dem einzigen Trainingstag, ab 18 Uhr; nicht mit gespeichertem Rhythmus und nicht am Abend des Wochenrückblicks | Trainingstage |
| Pause | einmal je Pause, 21 bis 45 Tage nach dem letzten Training (mindestens zwei Trainingstage), ab 18 Uhr; nicht, wer mit einem anderen Hund aktiv ist oder noch Trainingstag-Erinnerungen bekommt | Trainingstage |
| Wochenrückblick | Sonntag ab 18 Uhr, nur mit Training in der Woche | Wochenrückblick |

Gastkonten bekommen die Meldungen am Abend nicht; pausierte und archivierte
Hunde zählen nicht. Die Regeln stehen in `Erinnerungsregeln`.

## Installieren erst nach dem ersten Eintrag

Der Hinweis "Als App installieren" erscheint nicht mehr beim Ansehen der Seite, sondern fünf Sekunden nach dem
ersten gespeicherten Training oder der ersten gespeicherten Fährte eines Besuchs (`lib/installations-moment.ts`).
Weggeklickt bleibt er weg, Gäste sehen ihn nicht.

## Nach dem ersten Training auf der Startseite

Damit die Startseite nach dem ersten Training nicht leer steht, gibt es zwei Karten (Regeln in
`lib/trainingstage.ts`, beide für den Hund mit dem jüngsten Training):

- **"Wann trainiert ihr wieder?"** fragt die Trainingstage ab: höchstens 14 Tage nach dem Training, ohne
  gespeicherte Tage, ohne Pause, ohne Gruppentermine und nur mit eingeschalteter Erinnerung "Trainingstage". "Erinnere mich" schaltet dabei Push ein, wenn möglich.
  Geht das nicht, bietet die Karte "In den Kalender" an: zwölf Wochen lang die gewählten Tage als Serie im
  Gerätekalender, mit Erinnerung und Link zu "Training starten" (`trainingstageIcs` in `lib/kalender.ts`);
  "Nicht jetzt" wird je Hund im Gerät gemerkt. Solange sie steht, fehlt der Push-Hinweis. In der Gabelung steht
  sie anstelle des Leitfadens. Ändern und Entfernen: "Verwalten" auf der Hundeseite
  (`GET`/`PUT`/`DELETE /api/dogs/{id}/trainingsrhythmus`).
  Gewählt, steht der Tag in der Zeile "Training starten" (`naechsterTrainingstag`): am Tag selbst "Heute ist Trainingstag mit ..."
  für genau diesen Hund, sonst der nächste Tag.
- **"Weitermachen"** (höchstens 30 Tage, nur ohne aktives Ziel): letztes Training und der Zielvorschlag.
  Womit es weitergeht, sagt "Training starten" direkt darüber. Der Hund fehlt dann in den Zeilen "Prüfungsziel setzen".

Dazu der Schnellzugriff am App-Symbol: "Training eintragen" und "Fährte legen" (`/dashboard?eintragen=…`).

## Trainer:innen gehören dazu

Wer einem Verein als Trainer:in zugewiesen wird, bekommt **keine
Mitgliedschaftszeile** — `ClubTrainer` ist eine eigene Tabelle
(`ClubService.AssignTrainerAsync`). Dasselbe gilt für Gruppen: Wer eine leitet,
steht in `Group.TrainerId` oder `GroupTrainers`, nicht in `GroupMembers`.

Der erste Wurf schaute nur auf Mitgliedschaften — und forderte eine
Vereinstrainerin auf, dem Verein beizutreten, den sie leitet, und einer
Gruppe, die sie führt. `OnboardingService` fragt deshalb beides ab: Verein
(freigegebenes Mitglied ODER eine Rolle im Verein) und Gruppe (aktives Mitglied
ODER Leitung/Mit-Betreuung), in je einer Abfrage.

Dieselbe Falle steckte in der Dashboard-Karte „Tritt einem Verein bei": Sie
las `/api/clubs/my-memberships` und hielt Trainer:innen für vereinslos. Sie
richtet sich jetzt nach demselben Erststart-Status.

## Zwei Zustände, die leicht verwechselt werden

**Angefragt ≠ offen.** Eine gestellte Beitrittsanfrage wartet auf die Freigabe
durch den Verein. Der Nutzer hat getan, was er tun konnte. Der Schritt zeigt
deshalb „Anfrage gestellt – warte auf Freigabe" statt weiter als offene Aufgabe
dazustehen.

**Weggeklickt ≠ erledigt.** Wer sich erst umsehen will, blendet den Erststart
aus. Das wird **am Nutzer** gespeichert (`users.onboarding_dismissed_at`), nicht
im Browser: Wer den Hinweis auf dem Telefon wegklickt, will ihn auch am Rechner
nicht wiedersehen.

## API

| Endpunkt | |
|---|---|
| `GET /api/onboarding/status` | Woran der Erststart steht |
| `POST /api/onboarding/dismiss` | Wegklicken |

Ein einzelner Aufruf statt fünf: Das Dashboard müsste sonst Hunde, Ziele,
Trainings, Vereins- und Gruppenmitgliedschaften einzeln abfragen, nur um zu
wissen, was als Nächstes dran ist.

`firstDogId` trägt die Verweise der beiden Folgeschritte — der **älteste** Hund,
damit der Erststart nicht auf einen zeigt, den jemand später nebenbei angelegt
hat.

## Zusammenspiel mit dem Dashboard

Das Dashboard hatte schon eine eigene Karte „Tritt einem Verein bei". Solange
der Erststart läuft, spricht er den Vereinsbeitritt bereits an — die zweite
Karte bleibt dann zurück. Zwei Kacheln mit derselben Botschaft wären Lärm.

Fällt der Statusabruf aus, rendert der Erststart einfach nicht. Er ist eine
Hilfe, kein Kernstück; eine Fehlermeldung über etwas, das der Nutzer gar nicht
angefordert hat, wäre schlimmer als sein Fehlen.

## Offen

- **Gruppen, die ein gelöschter Nutzer geleitet hat**, bleiben stehen. Was mit
  ihnen passieren soll, ist eine Entscheidung, keine Aufräumarbeit — deshalb
  fasst die Kontolöschung (`AccountDataService.PurgeAsync`) sie bewusst nicht an.
- **Ein zweiter Hund** startet den Erststart nicht neu — richtig so, aber wer
  Jahre später einen Welpen bekommt, bekäme die Anleitung vielleicht gern noch
  einmal. Bisher nur über das Ausblenden-Rücknehmen möglich, das es nicht gibt.
- **Der Sachkunde-Trainer** wäre ein dritter Weg für Einsteiger ohne Hund
  (siehe `docs/SACHKUNDE.md`) — bewusst nicht aufgenommen, damit die Gabelung
  zweiteilig und lesbar bleibt.
