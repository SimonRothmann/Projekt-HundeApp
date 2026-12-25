# Berechtigungen

Wer was sehen und ändern darf, und wo das im Code entschieden wird. Gilt, seit
ein zweiter, fremder Verein die App nutzt: Die Vereine müssen voneinander
getrennt sein.

## Grundsatz

**Niemand wird ohne eigene Zustimmung Teil eines Vereins, einer Gruppe oder
Mitbesitzer:in eines Hundes.** Wer einlädt, sieht bis zur Zusage nur die
Adresse, die er selbst eingetippt hat - keinen Namen, nicht die Adresse des
Kontos. Eine Einladung zählt nirgends als Mitgliedschaft; erst das Annehmen
macht daraus eine (oder der eigene Antrag der Person, dann wollen beide Seiten
es).

| Was | Status der Einladung | Antwort der Person |
|---|---|---|
| Verein | `ClubMembershipStatus.Invited` (+ `InvitedEmail`) | `ClubService.RespondToInvitationAsync` |
| Gruppe (Mitglied) | `GroupMemberStatus.Invited` | `GroupService.RespondToInvitationAsync` |
| Gruppe (Trainer:in) | `GroupTrainerStatus.Invited` | `GroupService.RespondToTrainerInvitationAsync` |
| Mitbesitz eines Hundes | `DogOwnerStatus.Invited` | `DogService.RespondToInvitationAsync` |

Ausnahme ist allein der Betreiber (Admin): Er darf einen Verein direkt mit
Mitgliedern und Trainer:innen anlegen (`AddMemberAsync`/`AssignTrainerAsync`
mit `isAdmin`).

## Wer ist wer

- **Betreiber (Admin)**: betreibt die App, sieht Kennzahlen, legt Vereine an.
  Kleine Kompromisse bei den Rechten sind hier okay, weil es nur eine Person ist.
- **Rollen im Verein** (`ClubTrainer`, eine Zeile je Verein und Person mit einer
  *Menge* von Rollen, `ClubRole` als Bitmenge): Die Rollen sind frei
  kombinierbar (etwa Training + Vorstand), die Rechte addieren sich, Verwaltung
  schließt alles ein. Die Tabelle heißt weiter `club_trainers`, auch wenn
  Mitgliederverwaltung und Vorstand keine Trainer:innen sind.
  - *Training* (1): leitet Gruppen, plant deren Termine, pflegt den
    Vereinskatalog - **nur die eigenen Gruppen** (Leitung oder Mit-Betreuung).
  - *Verwaltung* (2): alles - Stammdaten ändern, alle Rollen vergeben und
    entziehen, dazu die Rechte aller anderen Rollen.
  - *Ausbildungswart:in* (4): übergeordnete:r Trainer:in - alle Gruppen und
    Termine des Vereins, Vereinskatalog, Trainer:innen (nur die Rolle Training)
    berufen und abberufen und ihnen Gruppen zuordnen. Vergibt **keine** anderen
    Rollen.
  - *Mitgliederverwaltung* (8): Beitrittsanfragen, Einladungen, Einladungslink,
    Mitglieder hinzufügen und entfernen, Mitgliederliste - **ohne** Trainerrechte
    (keine Gruppen, kein Katalog, keine Termine) und **keine Trainer:in**
    (`IsAnyTrainerAsync` bleibt `false`, keine Identity-Rolle TRAINER).
  - *Vorstand* (16): nur lesen - die **Vereinsübersicht** (`GET
    /api/clubs/{id}/overview` und `/overview/members`, `CanViewClubOverviewAsync`:
    Vorstand, Verwaltung, Admin): Zahlen des Vereins (Mitglieder, offene
    Anfragen und Einladungen, Personen je Rolle, je Gruppe Mitglieder und
    Trainer:innen, Gruppentermine und Zusagen als Summen je Monat der letzten 6
    Monate) und die Mitgliederliste mit Name, Mitglied-seit-Datum, Gruppen und
    Rollen. Nur Vereinsdaten: **keine** E-Mail-Adresse, keine Hunde, keine
    Trainingstagebücher, keine Zusagen einzelner Personen, keine App-Nutzungszeiten.
    Der Vorstand ändert nichts und ist keine Trainer:in (`ClubOverviewTests`
    prüft jede schreibende Vereinsaktion mit reinem Vorstand: abgelehnt).
  - *Wer Rollen vergibt:* Verwaltung und Admin alle. Eine Ausbildungswart:in darf
    nur das Bit Training setzen und löschen - eine Änderung, die sich in einem
    anderen Bit unterscheidet, wird abgewiesen (also auch kein Abberufen
    einer Person, die zusätzlich z. B. Vorstand ist). Die letzte Verwaltung
    kann sich weder entziehen noch abberufen werden (auch nicht durch den Admin).
    Eine leere Rollenmenge entfernt die Zeile. Rollen bekommt nur, wer
    **freigegebenes Mitglied dieses Vereins** ist (der Admin darf davon abweichen).
  - *Nachfolge:* Fällt die letzte Verwaltung eines Vereins durch Kontolöschung
    (`AccountDataService.PurgeAsync`) oder Aufräumen verwaister Daten
    (`CommunityOrphanCleanup`) weg, wird die dienstälteste verbleibende Person
    **mit einer Trainer-Rolle** (früheste Zuweisung, bei Gleichstand nach Id) zur
    Verwaltung und benachrichtigt (`ClubNachfolge`); Mitgliederverwaltung und
    Vorstand behält sie. Bleibt eine zweite Verwaltung, rückt niemand nach; gibt
    es keine Person mit Trainer-Rolle mehr, bleibt der Verein ohne Verwaltung,
    bis ein Admin jemanden einsetzt.
  - *Neue Rolle:* Die Person bekommt eine Benachrichtigung (Training und
    Ausbildungswart:in: „Du bist jetzt Trainer bei ...“, sonst „Du hast im Verein
    ... eine neue Rolle bekommen.“); wer sich selbst Rollen gibt, bekommt keine.
  - *Letzte Verwaltung:* Sie kann weder gehen noch sich herabstufen noch den
    Verein verlassen oder entfernt werden (auch nicht durch den Admin).
  - *Migration der Altwerte:* Die Umrechnung der alten Textwerte in Bitmengen
    (`Training` -> 1, `Verwaltung` -> 2) ist gegen echtes Postgres von Hand
    geprüft; die Tests laufen ohne Postgres und prüfen nur die festen Bitwerte.
- **Gruppentrainer:in**: leitet eine Gruppe (`Group.TrainerId`) oder betreut sie
  mit (`GroupTrainer`, erst nach Annehmen).
- **Mitglied**: freigegebenes Vereinsmitglied (`ClubMembershipStatus.Approved`)
  bzw. aktives Gruppenmitglied (`GroupMemberStatus.Active`). Offene Anfragen und
  Einladungen sind **keine** Mitgliedschaft.
- **Betreuung eines Hundes** (`TrainerAssignment`): Eine Gruppentrainer:in trägt
  sich als Betreuer:in der Hunde eines aktiven Gruppenmitglieds ein und sieht
  dann Trainings, Ziele und Fährten dieser Hunde und darf Rückmeldung geben. Sie
  endet mit dem Austritt aus Gruppe oder Verein, mit der Beendigung durch die
  Besitzer:in oder die Trainer:in selbst - und mit dem Verlust der Rolle, auf der
  sie beruht: Fällt `Ausbildungswart`/`Verwaltung` weg (Herabstufung,
  Abberufung), endet jede Betreuung von Hunden dieses Vereins, die nicht über
  eine Gruppe besteht, die die Person leitet oder mit-betreut. Die Leitung einer
  Gruppe kann jede Betreuung eines Mitglieds ihrer Gruppe durch eine Person
  desselben Vereins beenden; verlässt das Mitglied die Gruppe, enden auch diese
  Betreuungen, sofern keine andere gemeinsame Gruppe sie trägt.
- **Besitzer:in / Mitbesitzer:in** (`DogOwner`): sieht und ändert alles am Hund.
  Löscht eine von ihnen ihr Konto, gehen ihre Trainings und Fährten mit dem Hund an
  die Person über, die am längsten Mitbesitzer:in ist (Entscheidung des Betreibers 2026-12-22).

## Wer sieht was

| | Sieht | Sieht nicht |
|---|---|---|
| Mitgliederverwaltung, Verwaltung | Mitglieder (Name, E-Mail), offene Anfragen, offene Einladungen (nur die eingegebene Adresse) **des eigenen Vereins**, den Einladungslink | alles von anderen Vereinen; Tagebuch der Mitglieder (nur über eine Betreuung) |
| Ausbildungswart:in, Verwaltung | alle Gruppen und Termine **des eigenen Vereins** (mit Mitgliedern, Anmeldungen), die Liste der Rollen im Verein - mit Name und Rollen; die **E-Mail-Adresse** der Rolleninhaber:innen (und der Trainer:innen in der Auswahl für die Gruppenleitung) nur mit Mitgliederverwaltung/Verwaltung bzw. als Admin (`GetRoleHoldersAsync`, `GetAssignableTrainersAsync`) | die Mitgliederliste und Anfragen des Vereins (nur mit Mitgliederverwaltung bzw. Verwaltung); alles von anderen Vereinen |
| Ausbildungswart:in, Verwaltung (Prüfungen) | die **Prüfungstage des eigenen Vereins** (`ClubExamService`, `CanManageExamsAsync`): die Meldeliste mit Name und Hund jedes Teams (Gäste mit den Angaben, die die Prüfungsleitung selbst eingetragen hat), je Mitglied-Team ohne Ergebnis die **Prüfungsreife** (Ampel, Zählung sicher/wackelig/offen und die offenen/wackeligen Übungen - über `PruefungsreifeLader` ohne Betrachter, also ohne Theoriezeile) und die Ergebnisse. Beim Eintragen eines Teams außerdem die **Vereinsmitglieder** (Name; freigegebene Mitglieder und Rolleninhaber:innen) mit ihren aktiven, nicht archivierten **Hunden** (Name, Rasse, Alter) - nur dort, nur im eigenen Verein | Tagebuch, Notizen, Bewertungen, Pausen und die Theorie (Sachkunde) der Hunde; Gast-Daten anderer Vereine; die Prüfungen anderer Vereine |
| Training | die eigenen Gruppen (Leitung, Mit-Betreuung), deren Termine, Anfragen und Anmeldungen, den Vereinskatalog; die Gruppen des Vereins in der Vereinsliste (wie jedes Mitglied); in der Vereinsliste außerdem die Zeile „Nächste Prüfung: BH am 14.3.“ (`ClubDto.NextExam`: Datum, Ort, Ordnungen) | fremde Gruppen und deren Termine, Mitgliederliste, Vereinsanfragen, die **Meldeliste** der Prüfungen |
| Vorstand (die Verwaltung sieht dieselbe Übersicht, dazu alles aus den Zeilen oben) | die Vereinsübersicht: Zahlen des Vereins (Mitglieder, Anfragen, Einladungen, Rollen, Gruppen, Termine und Zusagen als Summen) und die Mitgliederliste mit Name, Gruppen und Rollen; dazu die Gruppen des Vereins in der Vereinsliste (wie jedes Mitglied) und die Zeile „Nächste Prüfung“; je Monat Summen der Prüfungen (Prüfungstage, Teams, bestanden) und der Arbeitseinsätze (Zahl, Minuten); **lesend** die Arbeitseinsätze mit Namen und die Jahresauswertung (`ClubWorkService`, `CanViewWorkEventsAsync`) | E-Mail-Adressen, Hunde, Trainingstagebücher, Zusagen einzelner Personen, Anfragen und Einladungen einzeln; alles von anderen Vereinen |
| Gruppentrainer:in | die eigene Gruppe, deren aktive Mitglieder, die Hunde, die sie betreut | andere Gruppen, offene Einladungen mit Namen |
| Mitglied | die eigenen Hunde, Gruppen und Vereine, offene Einladungen an sich selbst (mit Namen des Vereins) | andere Mitglieder |
| Besitzer:in / Mitbesitzer:in eines Hundes (Prüfungen) | wofür der Hund bei einer Vereinsprüfung gemeldet ist („Gemeldet: ...“ auf der Hundeseite, `GET /api/dogs/{id}/club-exams`), Benachrichtigungen (Glocke und Push) bei Meldung, Rücknahme, Verschiebung (Datum oder Uhrzeit), Absage und Ergebnis; ein bestandenes Ergebnis steht sofort als Leistung am Hund und gehört der Familie (hat sie die Leistung geändert und die Prüfungsleitung stellt das Ergebnis später auf „nicht bestanden“ und wieder auf „bestanden“, entsteht eine zweite Leistung - die Familie kann sie löschen) | betreuende Trainer:innen sehen die Meldungen nicht (404) |
| Verwaltung (Arbeitseinsätze) | die **Arbeitseinsätze des eigenen Vereins** (`ClubWorkService`, `CanManageWorkEventsAsync`): anlegen, ändern, löschen, Helfer:innen abhaken und deren Minuten ändern, **Personen ohne Dogity-Konto** anlegen, umbenennen, löschen und einem Mitglied zuordnen (Paket A2, `ClubWorkGuest`; sie haben keine eigene Ansicht), dazu die Jahresauswertung mit Namen und die Auswahl der Personen (Name; freigegebene Mitglieder und Rolleninhaber:innen). Nur die Verwaltung schreibt - der Vorstand liest die Auswertung (Dank und Ehrungen sind Vorstandssache, eingetragen wird bei der Verwaltung) | alles von anderen Vereinen; Mitglieder tragen keine Stunden selbst ein, sie sagen nur zu oder ab (Planung); ein Soll je Jahr ist freiwillig und wird von der Verwaltung gesetzt; keine Benachrichtigung beim Abhaken |
| Mitglied (Arbeitseinsätze) | die **eigenen** Einsätze des Vereins (Datum, Titel, Minuten) und die Jahressumme (`GET /api/clubs/{id}/work-events/mine`, Karte „Meine Arbeitseinsätze“ auf der Vereinsseite) | die Einsätze und Stunden anderer; alle übrigen Rollen (Training, Ausbildungswart:in, Mitgliederverwaltung) sehen die Liste und die Auswertung nicht (404) |
| Wer zum Verein gehört (Vereinskalender, nur mit Vorschau-Schalter „Vereinsleben“) | im Kalender des Vereins (`ClubCalendarService`, `GehoertZumVereinAsync`): Prüfungstage (Datum, Beginn, Ort, Ordnungen, Meldeschluss), Arbeitseinsätze (Datum, Titel, Notiz), Vereinstermine; Gruppentermine nur der Gruppen, in denen man Mitglied oder Trainer:in ist; die eigene Zu-/Absage zu Vereinsterminen | Meldelisten, Richter:in, Helfer:innen, Zu- und Absagen anderer, Gruppentermine fremder Gruppen; alles von anderen Vereinen |
| Verwaltung (Vereinstermine, Vorschau) | Vereinstermine anlegen, ändern, absagen, löschen (`CanManageClubEventsAsync`); je Termin die **Zahl** der Zu- und Absagen | wer zu- oder abgesagt hat |
| Eingeladene Person | nur den Vereins-/Gruppen-/Hundenamen und wer einlädt | - |
| Besitzer:in / Mitbesitzer:in eines Hundes | Trainingspausen mit Grund (verletzt, krank, läufig), Zeitraum und Notiz; trägt sie ein, ändert und löscht sie | - |
| Besitzer:in / Mitbesitzer:in eines Hundes | Merkzettel fürs nächste Training (gemeinsam: alle sehen, ändern, haken ab, löschen alles) samt Trainingsrhythmus des Hundes und die Erinnerung davor; Gesundheitseinträge (Impfungen, Entwurmung, Parasitenschutz, Tierarzttermine) und den Gesundheitsstand am Hund; trägt sie ein, ändert und löscht sie; bekommt die Erinnerungen dazu | - |
| Betreuende Trainer:in (`TrainerAssignment`) | Trainingspausen nur als Zeitraum („pausiert bis …“); die Pausenliste nur mit laufenden und kommenden Pausen, im Plan zusätzlich die Zeiträume vergangener Pausen im Planfenster | Grund und Notiz (Gesundheitsangaben gehören der Familie); kann keine Pause eintragen. Der Server baut dafür ein eigenes DTO ohne diese Felder (`DogPauseQueries.ToDto`). |
| Besitzer:in / Mitbesitzer:in eines Hundes | Trainings, Bewertungen, Notizen und Fährten des Hundes: ändert und löscht alles, auch Einträge der Betreuenden | - |
| Betreuende Trainer:in (`TrainerAssignment`), zu Trainings | alle Trainings, Bewertungen, Notizen und Fährten des betreuten Hundes; gibt auf allen Feedback und Trainer-Bewertung | ändert und löscht nur Einträge, die sie selbst eingetragen hat (Training löschen, Datum, Tagesnotiz, Ort/Zeit/Verfassung, Übungsbewertung und -notiz, Fährte löschen); bei Einträgen der Familie antwortet der Server mit 404. Abläufe auf Fährten sind davon bewusst ausgenommen. |
| Betreuende Trainer:in, zum Merkzettel fürs nächste Training | nichts: 404 auf `/api/dogs/{id}/merkzettel`, `/naechstes-training` und `/trainingsrhythmus` (persönliche Notizen der Familie) | alles |
| Betreuende Trainer:in, zu Gesundheitseinträgen | nichts: 404 auf `/api/dogs/{id}/gesundheit`, am Hund kein Gesundheitsstand (docs/GESUNDHEIT.md) | alles |
| Trainer:in ohne Betreuung, Fremde | nichts (404) | alles |

## Wo man als Vereinsrolle hinkommt

Jedes Recht braucht einen Einstieg in der Oberfläche; die Seiten blenden aus, was der Server der Rolle
verweigern würde, statt einen Fehler zu zeigen. Ohne Trainer-Rolle gibt es kein Trainer-Menü: Dann führen
„Mein Verein“ (Profil) und die Zeile „Zu erledigen“ auf der Startseite weiter, und „Zurück“ von den
Seiten unter `/trainer` geht zu den Vereinen (`lib/zurueck.ts`).

| Recht | Einstieg | Rolle |
|---|---|---|
| Beitrittsanfragen entscheiden | Startseite „Zu erledigen“ (nach Recht gezählt, unabhängig vom Modul Gruppentraining); Abschnitt „Beitrittsanfragen“ auf `/trainer/verein` (mit Hinweis bei 0); Benachrichtigung | Mitgliederverwaltung, Verwaltung |
| Einladungslink, Aushang, Einladungen, Mitgliederliste | `/trainer/verein` (Abschnitte); Aushang über den Link-Abschnitt | Mitgliederverwaltung, Verwaltung |
| Rollen im Verein, Trainer:innen berufen | `/trainer/verein`, Abschnitt „Rollen im Verein“ | Ausbildungswart:in (nur Training), Verwaltung (alle) |
| Stammdaten | `/trainer/verein`, Abschnitt „Stammdaten“ | Verwaltung |
| Vereinsübersicht | `/trainer/verein` über „Vereinsübersicht“ bei den Vereinen | Vorstand, Verwaltung |
| Eigene Gruppen, Termine, Katalog | Trainer-Menü; „Terminplanung“ bietet „Neuer Termin“ nur, wenn man eine Gruppe leitet oder betreut | Training |
| Alle Gruppen und Termine des Vereins | Trainer-Menü („Meine Gruppen“, „Terminplanung“) | Ausbildungswart:in, Verwaltung |
| Prüfungstage anlegen, Teams eintragen, Meldeliste und Prüfungsreife sehen, Ergebnisse eintragen, Starterliste drucken | Trainer-Menü → Werkzeuge „Prüfungen“ (`/trainer/pruefungen`, Kachel nur mit `canManageExams`) | Ausbildungswart:in, Verwaltung |
| Arbeitseinsätze anlegen, Helfer:innen abhaken, Jahresauswertung (CSV) | Trainer-Menü → Werkzeuge „Arbeitseinsätze“ (`/trainer/arbeitseinsaetze`, Kachel mit `canViewWork`) und `/trainer/verein` (für den Vorstand ohne Trainer-Rolle); Anlegen und Abhaken nur mit `canManageWork` | Verwaltung (schreiben), Vorstand (lesen) |
| „Meine Arbeitseinsätze“ | Vereinsliste (`/clubs`), bei jedem Verein, in dem man Mitglied ist, sobald es Einsätze gibt | jedes Mitglied |
| Vereinskalender, Vereinstermine anlegen (Vorschau „Vereinsleben“) | Reiter „Verein“ → „Ganzer Kalender“ (`/verein/kalender`); „Vereinstermin anlegen“ nur mit `canManage` | jede:r im Verein; anlegen: Verwaltung |
| „Nächste Prüfung“ (nur Datum, Ort, Ordnungen - kein Link zur Meldeliste) | Vereinsliste (`/clubs`), bei den eigenen Rollen | Training, Vorstand (und die Prüfungsleitung) |

## Wo die Prüfungen liegen

Die Entscheidung steht **im Service**, nie nur am Controller: Dieselbe Aktion
hängt oft an mehreren Routen (Verein, Admin), und eine Regel an der Route geht
beim Hinzufügen der zweiten verloren.

- `ClubAccessQueries` (`Dogity.Application/Abstractions`):
  - Eine Definition je Recht, aus Rollenmengen (`ClubRollen`):
    `IsClubTrainerAsync` (Training, Ausbildungswart:in, Verwaltung: Katalog,
    Gruppen anlegen, Bibliothek), `CanManageAllGroupsAsync` (Ausbildungswart:in,
    Verwaltung), `CanManageMembersAsync` (Mitgliederverwaltung, Verwaltung),
    `CanAppointTrainersAsync` (Ausbildungswart:in, Verwaltung),
    `CanViewClubOverviewAsync` (Vorstand, Verwaltung; `ClubOverviewService`),
    `CanManageExamsAsync` (Ausbildungswart:in, Verwaltung: Prüfungstage des Vereins, `ClubExamService`),
    `CanManageWorkEventsAsync` (Verwaltung) und `CanViewWorkEventsAsync` (Verwaltung, Vorstand: Arbeitseinsätze, `ClubWorkService`),
    `CanManageClubAsync` (Verwaltung). `MitRolle` filtert Abfragen über viele
    Zeilen nach derselben Menge. Services vergleichen keine Rollen selbst.
  - `GruppenTrainerinnen` / `GruppenIdsDerTrainerin` - die EINE Definition von
    "Trainer:in dieser Gruppe" (Leitung, Mit-Betreuung, oder alle Gruppen des
    Vereins der Gruppe), einbettbar in andere Abfragen; darauf beruhen
    `GetManageableGroupAsync` (die Gruppe, wenn man sie verwalten darf),
    Gruppenliste, Terminlisten und die Betreuungen
  - `GehoertZumVereinAsync` / `VereinsPersonenIds` - Zugehörigkeit zu einem
    Verein: mit irgendeiner Rolle oder als freigegebenes Mitglied
  - `GetVisibleClubIdsAsync` - Sichtbarkeit von Vereinsübungen (nur Personen mit
    Trainer-Rolle und **aktive** Gruppenmitglieder; Mitgliederverwaltung und
    Vorstand allein sehen den Katalog des Vereins nicht)
  - `IsAnyTrainerAsync` - Trainer:in irgendwo (Perspektive). Die Zugehörigkeit des
    Erststarts rechnet `OnboardingService` selbst (Mitglied oder Rolle im Verein,
    Gruppenmitglied oder Trainer:in einer Gruppe), ohne Helfer in dieser Klasse.
- `DogAccessQueries`: die einzige Stelle der Hundezugriffsregel. Zwei Stufen,
  beide nur für Hunde, die es noch gibt (zu einem weich gelöschten Hund hat
  niemand Zugriff, es gibt 404 statt einer leeren Liste):
  - **Besitzer:in** - aktive Zeile in `DogOwners`, auch Mitbesitzer:innen
    (`IstBesitzerAsync`, einbettbar `EigeneHundeIds`; `BesitzerIds` fragt
    umgekehrt nach den Besitzer:innen eines Hundes).
  - **Zugriff** - Besitzer:in ODER betreuende Trainer:in über eine
    `TrainerAssignment` (`HasDogAccessAsync`, einbettbar `ZugaenglicheHundeIds`).
    Training, Ziele und Fährten fragen darüber - das gilt für das **Lesen**.
  Wer einen Hund in einer Abfrage über viele Zeilen prüft, bettet die
  `...Ids`-Abfrage ein (`.Where(s => db.ZugaenglicheHundeIds(userId).Contains(s.DogId))`)
  und schreibt für die Prüfung keinen eigenen Ausdruck auf `DogOwners`/`TrainerAssignments`.
  Bewusst anders und deshalb nicht darüber: "Hauptbesitzer:in" (`Role == Owner`,
  Mitbesitzer:innen einladen/entfernen) und die Frage "ist diese Person die
  zugewiesene Trainer:in" (Feedback, Bewertung, Trainerübersicht).
- `TrainingsRechte` (`Dogity.Application/Training`): **Ändern und Löschen** von
  Trainings samt Übungen, Bewertungen, Notizen, Ort/Zeit und Fährten. Besitzer:innen
  dürfen alles am Hund, betreuende Trainer:innen nur Einträge, die sie selbst
  eingetragen haben (`TrainingSession.UserId`); Feedback und Trainer-Bewertung
  auf Einträgen der Familie bleiben ihnen. Der Server liefert die Auskunft als
  `darfBearbeiten` an Trainings und Protokolleinträgen der Plan-Ziele, die
  Oberfläche blendet danach die Bearbeiten-Knöpfe aus. Die Tageseinheit wird
  getrennt geführt (`EinheitDesTagesAsync`): ein Eintrag der Trainer:in landet
  nie in der Einheit der Familie, sondern in einer eigenen am selben Tag; bei
  mehreren Einheiten gilt die älteste zuerst. Das Tagebuch zeigt beide
  weiterhin auf einer Tageskarte. Abläufe auf Fährten (walk runs) sind bewusst
  nicht eingeschränkt. `TrainerRechteTests` prüft die Regel.
- Verweigert wird verdeckt: "nicht gefunden" (404) statt "darfst du nicht", damit
  niemand erfährt, dass es einen Verein, eine Gruppe oder einen Hund gibt. Das
  gilt für die Vereins-, Hunde-, Training- und Zieldienste. Ausnahme sind ältere
  Dienste (Gruppenmitglieder-Hunde, Betreuung eines Hundes über die Gruppe,
  Terminplanung, Übungsbibliothek): Sie antworten mit einem fachlichen Fehler
  ("Keine Trainer-Berechtigung ..."), geben dabei nichts heraus und ändern
  nichts. `VereinsgrenzenTests` prüft beide Formen.

## Erneutes Einladen nach einem Nein

Nach einer abgelehnten Einladung kann derselbe Verein dieselbe Adresse
**30 Tage lang nicht erneut einladen** (`ClubService.EinladungsSperreNachNein`;
der Betreiber ist ausgenommen). Selbst beitreten kann die Person jederzeit, per
Anfrage oder über den Einladungslink. Die Sperre schützt davor, dass ein Verein -
auch ein fremder, dem nur die Adresse bekannt ist - eine Person nach jedem Nein
sofort wieder einlädt und sie mit Benachrichtigungen zuschüttet. Nach Ablauf der
Frist darf der Verein wieder einladen: Die Person wird dadurch nie Mitglied (sie
muss jedes Mal selbst zusagen), erhält aber eine Benachrichtigung.

## Wächter

`backend/tests/Dogity.Application.Tests/Community/VereinsgrenzenTests.cs` baut
zwei Vereine mit je einer Verwaltung auf und prüft, dass die Verwaltung von
Verein B von Verein A, dessen Gruppe, Mitgliedern, Hunden und Tagebüchern
nichts sieht und nichts ändert - und niemanden ohne Zustimmung in Verein B holt.
`VereinsrollenTests.cs` prüft je Rolle, was sie darf (Matrix Rolle x Recht), die
Kombinationen, die Grenzen der Ausbildungswart:in und die letzte Verwaltung.
`ClubEinladungTests.cs` deckt den Einladungsablauf ab. Wer eine neue Abfrage oder
Aktion rund um Vereine, Gruppen oder Hunde einführt, ergänzt sie dort.

Für neue Einladungswege gilt dasselbe wie oben: eingegebene Adresse speichern
(nicht den Namen preisgeben), Antwort der Person abwarten, Status `Invited` an
**keiner** Stelle als Mitgliedschaft zählen, Adresse mit der Antwort löschen und
die Daten im Kontoexport und beim Löschen des Kontos berücksichtigen
(`AccountDataService`).
