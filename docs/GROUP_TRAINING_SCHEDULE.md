# Gruppentraining-Terminplanung

Baut auf der Vereins-Trainingsbibliothek (`GROUP_TRAINING_LIBRARY.md`) auf.
Entscheidungen im Grilling-Interview 2026-07-29.

## Idee

Trainer planen **Termine** fürs Gruppentraining: **wann** (Gruppe + Datum/
Uhrzeit) und **was** (Inhalt = geordnete Mischung aus **Bausteinen** + Freitext).
Mitglieder sehen die Termine ihrer Gruppen **read-only**.

## Modell

- `GroupTrainingSession`: ClubId, GroupId, Category (Welpen/Junghunde/Basis),
  StartsAt, DurationMinutes, Location? (z.B. Wald/Parkplatz/Biergarten), Notes?,
  Status (Planned/Cancelled), CreatedByUserId.
- `GroupTrainingSessionItem`: Referenz auf einen `GroupTrainingExercise`
  (Baustein) **ODER** FreeText, + SortOrder.
- `GroupTrainingSessionTrainer`: mehrere zuständige Trainer:innen je Termin.

Migration `AddGroupTrainingSchedule` (rein additiv, 3 neue Tabellen).

## Rechte & Sichtbarkeit

- **Jede:r ClubTrainer** plant/bearbeitet/sagt ab/löscht Termine des Vereins
  (gemeinsames Planen/Vertretung); **keine formalen Sub-Rollen** – der
  persönliche Kalender entsteht über Gruppe + Trainer-Zuweisung + Filter
  (Gruppe/Kategorie/„nur meine").
- **Mitglieder** sehen die Termine der Gruppen, in denen sie aktives Mitglied
  sind (read-only), inkl. Inhalt/Ort/Absage.

## Serien-Generator

Das Frontend rechnet „Wochentag + Uhrzeit + Zeitraum" (zeitzonen-korrekt im
Browser) in konkrete Zeitpunkte um und postet sie; der Server materialisiert
**eigenständige** Einzeltermine (danach einzeln editier-/absagbar) – bewusst
**keine** abstrakte Wiederholungsregel mit Ausnahmen-Handling.

## Mix-Generator (Inhalt)

`GroupTrainingMixGenerator` komponiert einen Inhalts-Entwurf aus den Bausteinen
des Vereins nach Kategorie:

- **Welpen**: Ankommen → Entspannen → Futterhand → 1+ wechselnde Übung(en) →
  Spielen zum Abschluss.
- **Junghunde/Basis**: **Leinenführigkeit** zuerst + Zusatz aus **Ablenkung /
  Ablage / Hinterhand** (wechselnd).

Auswahl nach **Fokus** (mit Fallback-Priorität); fehlt ein Fokus im Pool, wird
der Slot übersprungen. Ergebnis ist immer ein **editierbarer Entwurf** – der
Trainer generiert, übernimmt eine Bibliotheks-Einheit oder mischt manuell und
passt Reihenfolge/Inhalt frei an. Der Starter-Katalog deckt die Struktur-Slots
mit passenden Fokus-Labels ab (Futterhand/Spielen/Ablage/Ablenkung …).

## API (`api/group-training/schedule`)

- `GET clubs/{clubId}?from&to&groupId&category&mineOnly` – Vereins-Kalender (Trainer).
- `GET mine?from` – Termine der eigenen Gruppen (Mitglieder).
- `PUT sessions/{id}/response` `{ attending }` – Zu-/Absage eines aktiven Gruppenmitglieds
  (nur geplante, noch nicht begonnene Termine; eine zweite Antwort ändert die erste).
  Die Termin-DTOs tragen `myResponse`, die Zählung (`attendingCount`, `decliningCount`,
  `openCount`) und – nur für Trainer:innen des Vereins/Termins – `responses` mit Namen.
  Eine Absage benachrichtigt die Trainer:innen des Termins (ohne: die der Gruppe), die
  Absage eines Termins alle, die zugesagt hatten.
- `POST clubs/{clubId}/sessions` · `PUT sessions/{id}` · `POST sessions/{id}/cancel` · `DELETE sessions/{id}`.
- `POST clubs/{clubId}/series` – Serie materialisieren.
- `GET clubs/{clubId}/generate-content?category` – Mix-Generator-Entwurf.

## Frontend

- Trainer: `/trainer/schedule` (Agenda + Filter, Termin/Serie anlegen/bearbeiten,
  Inhalt generieren/aus Bibliothek/manuell, Ort, Absage/Löschen).
- Mitglieder: „Nächste Gruppentrainings"-Sektion auf dem Dashboard mit „Ich komme" /
  „Kann nicht" und „Zum Kalender" (iCalendar-Datei aus `lib/kalender.ts`, ohne Personendaten).
- Trainer:innen: Karte „Nächster Termin" mit Zählung oben auf `/trainer` (unter „Zu erledigen", falls etwas offen ist).

## Zurückgestellt (Follow-up)

- **Co-Trainer-Auswahl** im UI (Backend unterstützt mehrere zuständige
  Trainer:innen; v1 weist den planenden Trainer automatisch zu). Braucht einen
  sicheren „Vereinstrainer auflisten"-Endpoint.
- **Automatische Hinweise** bei Terminen gibt es für Absagen und Mitglieder-Absagen seit
  2026-09-30. Neue Termine, eine Serie (ein Hinweis je Mitglied) und verschobene Termine
  bzw. ein neuer Ort (nicht bei Änderung von Inhalt, Trainer:innen oder Kategorie; nicht an
  Mitglieder, die abgesagt haben) melden Glocke und Push an die aktiven Gruppenmitglieder
  mit Link auf den Vereinskalender - nie an die handelnde Person, nur für künftige Termine
  und nur hinter dem Vorschau-Schalter Vereinsleben. Dasselbe gilt für
  Vereinstermine, neue Prüfungstage und Arbeitseinsätze, und die Erinnerung am Vortag
  deckt Vereinstermine mit ab. Die Seeder legen ihre Demo-Termine ohne Hinweise an.
