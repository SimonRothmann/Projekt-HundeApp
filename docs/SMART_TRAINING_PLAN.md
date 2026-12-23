# Klügerer, adaptiver Trainingsplan-Generator — Umsetzungsplan

Status: **umgesetzt** (P1–P5c, dazu Pausen und Prüfungsreife, siehe Abschnitte 10, 12 und 13).
Entscheidungen mit dem Nutzer abgestimmt. Das Dokument bleibt die Spezifikation; der Quellcode verweist darauf.

## 1. Ausgangslage vor der Umsetzung (historisch)
- Plan wird **einmalig bei Zielerstellung** erzeugt (regulations-/prüfungsbezogen, ≥4 Übungen/Woche, gruppiert nach `weekNumber`).
- Statisch: keine Reaktion auf Trainingsverlauf, keine Schwierigkeits-Sortierung, keine Wiedervorlage, kein Mastery-Tracking.
- Ungenutzte Signale: pro `TrainingExercise` gibt es `rating` (1–5), `success`, `date`, optional `trainerRating` → echte Leistungshistorie je Übung.

## 2. Soll-Zustand
Adaptiver Planer, der pro Woche Übungen wählt aus **Schwierigkeit**, **individueller Leistungshistorie** und **Wiedervorlage-Intervallen**. Gut sitzende Übungen kommen in Intervallen wieder, schwache häufiger, neue/schwerere gestaffelt. Plan wird **wöchentlich automatisch** neu erzeugt und ist **auf Trainingstage** verteilt.

## 3. Entscheidungen des Nutzers (verbindlich)
1. **Wochenumfang**: konfigurierbar pro Ziel **mit** sinnvollem Default (≥4). Zusätzlich **Trainingstage pro Woche** definierbar → Plan ist tages-strukturiert (Woche → Tage → Übungen).
2. **Auto-Regen**: **stabile, persistente Lösung** (kein Wegwerf-MVP). → echter Scheduler + persistenter Zustand.
3. **Mastery**: **persistiert** (folgt aus 2), nicht nur on-the-fly abgeleitet.
4. **Manuelles Editieren**: bleibt erhalten; **manuelle/Trainer-Übungen werden höher gewichtet** (Absprache mit Trainer) und zählen als Teil des bestehenden Plans/der Punkte. Nie von der Auto-Generierung überschrieben.
5. **Aggressivität**: konservativ starten (siehe empfohlene Gewichte, Abschnitt 6).

## 4. Datenmodell (neu/erweitert) — 1–2 additive Migrationen
- **`Goal`**: `WeeklyExerciseCount` (int, Default z.B. 5), `TrainingDaysPerWeek` (int) **oder** `TrainingWeekdays` (Set von Wochentagen), `LastPlanGeneratedAt` (DateTimeOffset?).
- **`TrainingPlanItem`**: `DayIndex` (welcher Trainingstag der Woche, 1..n), `Source` (`Auto` | `Manual` | `Trainer`), `Reason` (`Schwachstelle` | `Wiederholung` | `Neu`), optional denormalisierte `Difficulty` (Sortierung/Anzeige).
- **Neue Entity `ExerciseMastery`** (persistenter Wiedervorlage-Zustand): `DogId`, `ExerciseId` (bzw. Exercise-Key inkl. Freitext), optional `GoalId`, `Box` (1–5 Leitner), `LastTrainedAt`, `DueAt`, `RecentAvgRating`, `SessionCount`, **`ManualPriority`** (int, Default 0; manueller Score-Einfluss durch Nutzer/Trainer, z.B. −2..+2 „diese Übung mehr/weniger üben"). Eindeutig je (Dog, Exercise[, Goal]).

## 5. Mastery-Modell (Leitner-Boxen — einfach, robust, erklärbar)
Nach **jedem geloggten** `TrainingExercise` (Update in `TrainingService`):
- `success && rating ≥ 4` → `Box = min(5, Box+1)`
- `rating == 3` (oder success mit rating 3) → `Box` unverändert
- `!success || rating ≤ 2` → `Box = max(1, Box−1)`
- Intervall je Box (Tage): **Box1=2, Box2=4, Box3=7, Box4=14, Box5=28** → `DueAt = LastTrainedAt + Intervall[Box]`.
- Effekt: gemeistert (Box5) taucht ~alle 4 Wochen wieder auf (**„sitzt gut → kommt im Intervall wieder"**); schwach (Box1) alle 2 Tage.

## 6. Wochen-Auswahl — **Slot-Budget** (empfohlen, konservativ & vorhersehbar)
Statt reinem Score-Ranking ein festes Budget je Woche (N = `WeeklyExerciseCount`), das Vielfalt garantiert:
- **Zuerst** alle offenen **manuellen/Trainer-Übungen** setzen (Source=Manual/Trainer) — sie belegen Slots vorrangig.
- Restliche Slots nach Budget:
  - **~50 % Schwachstellen / überfällig** (`DueAt` überschritten und/oder `avgRating < 3`, `success=false`),
  - **~30 % Wiederholung** (hohe Mastery, aber `DueAt` fällig → Spaced Repetition),
  - **~20 % Neu** (noch nicht/kaum trainiert), **nach Schwierigkeit gestaffelt** eingeführt und gegated an Mindest-Mastery der leichteren (nicht „alles Schwere sofort").
- Innerhalb jedes Buckets nach **Score** ranken:
  `score = overdue + W_weak·weakness + W_trainer·trainerWeight + W_new·newReady + W_manual·manualPriority`
  - `overdue = max(0, today − DueAt in Tagen)`
  - `weakness = clamp(3 − recentAvgRating, 0, 2) + failureRate`
  - `trainerWeight` = 1 falls Source∈{Manual,Trainer}, sonst 0
  - `newReady` = 1, falls die nächst-schwerere noch nicht gestartete Übung freigeschaltet ist (Prerequisites gemeistert)
  - `manualPriority` = vom Nutzer/Trainer gesetzter Boost je Übung (`ExerciseMastery.ManualPriority`, z.B. −2..+2). Erlaubt gezieltes „diese Übung mehr/weniger üben" unabhängig von der Historie.

**Empfohlene Startgewichte (konservativ, tunebar):**
- `W_weak = 3` (eine schwache Übung ≈ 3–6 Tage überfällig → kommt bald wieder, aber nicht spammy)
- `W_trainer = 4` (Trainer/manuell klar bevorzugt, ohne die Woche zu monopolisieren)
- `W_new = 2` (neue Übungen stetig, aber fällig/schwach hat Vorrang)
- `W_manual = 3` (Nutzer/Trainer-Boost je Übung wirkt spürbar: ManualPriority +1 ≈ „3 Tage überfällig")
- Guardrails: keine Übung > 1× pro Trainingstag; pro Woche mind. 1 „Neu"-Slot solange Kandidaten offen; Budget-Prozente auf Integer runden (Rest zugunsten Schwachstellen).

## 7. Verteilung auf Trainingstage
- Die N Wochen-Übungen auf die definierten Trainingstage verteilen (Round-Robin oder balanciert je Tag).
- **Innerhalb eines Tages nach Schwierigkeit aufsteigend** ordnen (leicht → schwer, Aufwärm-Progression).
- Persistiert via `TrainingPlanItem.DayIndex`.

## 8. Auto-Regenerierung (persistent + Scheduler)
- **`BackgroundService`** (in-process, `PeriodicTimer`, täglich): erzeugt für jedes aktive Ziel die **kommende Woche**, wenn die aktuelle endet bzw. `LastPlanGeneratedAt` fällig ist. (Alternative Quartz/Hangfire nur falls später mehr Jobs nötig — für einen Job überdimensioniert.)
- **Manueller Endpoint** `POST /api/goals/{id}/regenerate-week` + Button „Diese Woche neu generieren".
- **Historie schützen (idempotent):** nur **zukünftige/unbegonnene** Wochen (neu) generieren; bereits geloggte Items und manuelle/Trainer-Items bleiben unangetastet.
- Optional: Benachrichtigung „Neuer Wochenplan für Bello" (bestehendes Notification-System).

## 9. API + Frontend
- API: Ziel-Konfig (WeeklyExerciseCount, Trainingstage) beim Anlegen/Bearbeiten; `regenerate-week`; Generierung lazy als Fallback beim Abruf.
- Frontend (`goal-plan-card`): Konfig-Felder (Übungen/Woche, Trainingstage), **tages-gruppierte** Wochenansicht, **Grund-Badges** (Schwachstelle/Wiederholung/Neu), optional Mastery-Indikator, „Woche neu generieren"-Button.

## 10. Phasen (spätere Umsetzung in Scheiben)
- **P1 – Datenmodell:** ✅ erledigt (Migration `AddAdaptivePlanningModel`). Goal: `WeeklyExerciseCount` (Default 5), `TrainingDaysPerWeek` (Default 2), `LastPlanGeneratedAt`. `TrainingPlanItem`: `DayIndex` (Default 1), `Source` (Default Auto), `Reason`, `Difficulty`. Neue Entity `ExerciseMastery` (inkl. `ManualPriority`) + Unique-Index (Dog, Übung).
- **P2 – Mastery-Update:** ✅ erledigt. `ExerciseMasteryService` (Leitner-Boxen 2/4/7/14/28 Tage + EMA der Bewertungen); Hook in `TrainingService.CreateAsync` (beide Zweige, im selben SaveChanges); einmaliger, idempotenter Backfill (`BackfillIfEmptyAsync`, beim Anwendungsstart nach den Seedern). 5 Unit-Tests.
- **P3 – Generator v2:** ✅ erledigt. `AdaptivePlanGenerator.GenerateWeek(...)` - reine Funktion: Slot-Budget (50/30/20 Schwäche/Wiederholung/Neu) + Score (überfällig + Schwäche + ManualPriority) + Tagesverteilung (Round-Robin) + Schwierigkeits-Ordnung je Tag; Reason/Source/DayIndex/Difficulty gesetzt. 6 Unit-Tests. Noch NICHT verdrahtet (macht P4).
- **P4a – Regenerierung + Endpoint:** ✅ erledigt. `GoalService.RegenerateWeekAsync` verdrahtet den adaptiven Generator: erhält manuelle/Trainer-Items UND Auto-Items mit geloggtem Fortschritt, ersetzt nur fortschrittslose Auto-Items (mastery-basiert), schließt erhaltene Übungen aus, setzt `LastPlanGeneratedAt`. `PUT /api/goals/{id}/regenerate-week`. 3 Unit-Tests. (Wichtig: neue Items über das DbSet adden, nicht die getrackte Navigation.)
- **P4b – Scheduler:** ✅ erledigt. `GoalService.RegenerateDuePlansAsync` (System-Pass) + `PlanRegenerationBackgroundService` (täglicher `PeriodicTimer`). Zeitanker `Goal.CreatedAt`; regeneriert nur die KOMMENDE Woche (currentWeek+1) fälliger Ziele (LastPlanGeneratedAt null oder älter als ~6 Tage), laufende Woche bleibt unberührt. 2 Unit-Tests.
- **P5 – Frontend (Kern):** ✅ erledigt. `reason` gesurfaced; **Grund-Badges** je Übung; **„Neu generieren"-Button** pro Woche.
- **P5b – Frontend (Rest):** ✅ erledigt. `DayIndex` + `WeeklyExerciseCount`/`TrainingDaysPerWeek` in DTOs/Types gesurfaced; **Ziel-Konfig-Editor** (Übungen/Woche, Trainingstage) via `PUT /api/goals/{id}/config`; **tages-gruppierte** Wochenansicht („Tag N", nur wenn eine Woche >1 Trainingstag hat).
- **P5c – Benachrichtigung:** ✅ erledigt. Nur der **automatische** Scheduler-Pfad benachrichtigt die Hundebesitzer („Trainingsplan für <Hund> wurde für Woche X automatisch angepasst.", Link zur Hundeseite); der manuelle „Neu generieren"-Button nicht (Nutzer hat es selbst ausgelöst). 1 Test.

**Damit ist die adaptive Trainingsplan-Reihe (P1–P5c) funktional komplett.**

## 11. Tests (Generator v2 als pure Funktion)
Input: Katalog (Regulations-Übungen + Schwierigkeit) + Mastery/Historie + `today` + Ziel-Konfig → deterministisch.
Fälle: schwache Übung nächste Woche wieder · gemeisterte Übung nach Intervall wieder · Sortierung nach Schwierigkeit je Tag · genau N/Woche über Tage verteilt · Trainer/manuell bevorzugt & geschützt · „nicht alles Schwere sofort" · idempotent (kein Überschreiben geloggter/vergangener Wochen).

## 12. Pausen (Trainingspause des Hundes: verletzt, krank, läufig)

Eingeführt mit Paket P1 (2026-10-22, Version 0.36). Entscheidung des Betreibers: **Der Plan pausiert mit.**
Wochen in der Pause zählen nicht als „nicht geschafft“; danach läuft der Plan dort weiter, wo er stand. Reicht
die Zeit bis zur Prüfung dadurch nicht mehr, erscheint ein Hinweis, das Zieldatum zu verschieben - verschoben
wird nie von selbst.

**Die Regel** (reine Funktionen in `Trainingspausen.cs`, Frontend gespiegelt in `lib/trainingsplan.ts`):

- Die Planwoche zählt nur Tage OHNE Pause: `Planwoche = 1 + (Tage seit Planbeginn - Pausentage) / 7`, ganze Tage,
  abgerundet. Planbeginn ist `Goal.CreatedAt` (Vereinszeit), im Frontend der Zeitpunkt der Plan-Erstellung.
- Teilwochen werden nicht gerundet, sondern tagegenau gezählt: Beginnt die Pause am dritten Tag der Woche 4,
  steht der Plan währenddessen am dritten Tag der Woche 4 und macht danach mit dem vierten weiter. Eine Rundung
  auf ganze Pausenwochen ließe bei neun Tagen Pause entweder zwei Tage Plan verfallen oder erfände zwei hinzu.
- Pausen vor dem Planbeginn und nach dem betrachteten Tag haben keine Wirkung. Eine Pause „bis auf Weiteres“
  gilt bis heute.
- `GoalDto.PlanPausen` liefert dem Frontend die Zeiträume (ohne Grund und Notiz), damit es dieselbe Woche rechnet
  wie der Server - auch für Trainer:innen, die den Plan sehen.

**Wirkung im Server:**

- `RegenerateDuePlansAsync` (täglicher Scheduler) lässt Ziele aus, deren Hund heute pausiert: keine Anpassung,
  die aus einem Rückstand folgte, keine Benachrichtigung. Die „kommende Woche“ wird mit der pausierten Planwoche
  berechnet.
- Wiedervorlage: Die Fälligkeit einer Übung (`ExerciseMastery.DueAt`) rückt um die Pausentage seither nach hinten
  (`FaelligkeitNachPausen`). Sonst wäre nach drei Wochen Verletzung jede Übung „drei Wochen überfällig“.
- Zieldatum verschieben: `PUT /api/goals/{id}/target-date` (nur aktive Ziele, Datum in der Zukunft); der Plan wird
  wie bei „nicht bestanden“ um die fehlenden Wochen verlängert (`MoveTargetDateAsync`, höchstens 12).
- **Hinweis „Zieldatum verschieben?“** (`GoalDto.ZieldatumZuKnapp`): Am Zieldatum hätte der Plan seine letzte
  Woche noch nicht erreicht (`Planwoche(Zieldatum) < letzte Planwoche`). Nur mit wirksamer Pause, nur bei Plänen,
  die der Generator aufbaut (nicht bei individuellen Zielen). Eine offene Pause zählt nur bis heute, ihr weiteres
  Ende ist unbekannt.

Training eintragen bleibt während einer Pause möglich (leichtes Training, Physio); die Oberfläche weist nur
dezent darauf hin.

## 13. Prüfungsreife (je Ziel)

Eingeführt mit Paket PR1 (2026-10-26, Fassung 0.40). Auftrag des Betreibers (2026-10-23): „pro Ziel aus vorhandenen
Daten ableiten - je Übung sicher/wackelig/offen, Gesamtampel, was bis zum Prüfungstermin noch fehlt.“ Es ist eine
**Faustregel aus dem Tagebuch, kein Urteil der Richter:in** - die Oberfläche sagt das (aufklappbares „Wie wird das
berechnet?“). Die Prüfungsreife wird **berechnet, nicht gespeichert** (keine Tabelle): reine Regel in
`Application/Planning/Pruefungsreife.cs`, Laden in `PruefungsreifeLader.cs`.

**Je Übung der Prüfungsordnung** (neueste Fassung der Ordnung) aus der Mastery des Hundes (siehe Abschnitt 5):

| Zustand | Bedingung |
| --- | --- |
| offen | nie trainiert (keine Mastery-Zeile oder `SessionCount` 0) |
| sicher | Box ≥ 4 **und** gewichteter Bewertungsschnitt ≥ 4,0 **und** zuletzt vor höchstens 28 Tagen trainiert - Pausentage zählen nicht mit |
| wackelig | alles dazwischen; Grund als Kennung: `SchwacheBewertung`, `SeltenTrainiert` (Box zu niedrig), `LangeHer` (früher sicher, eingerostet) |

Schwellen und Begründung (Konstanten in `Pruefungsreife`): Box 4 heißt netto drei Stufen (jeder
Start liegt in Box 1, die Box steigt bei Erfolg und Bewertung 4/5 um eins und sinkt bei Misserfolg oder Bewertung ≤ 2
um eins; Box 4 sind also drei gute Einheiten mehr als schwache, nicht drei am Stück) - ein guter Tag macht nichts sicher. 4,0 ist
im Bewertungsschema „gut“; die Box allein würde eine mittelmäßig laufende Übung noch sicher nennen. 28 Tage ist das
längste Wiedervorlage-Intervall des Planers (Box 5): Wer eine Übung länger ruhen lässt, als der Plan sie je ruhen
lässt, hat sie nicht mehr sicher. Pausentage werden abgezogen (wie bei der Planwoche, Abschnitt 12): Wer verletzt war,
verliert seine sicheren Übungen nicht. Der Schnitt wird auf eine Stelle **abgerundet** angezeigt (3,96 steht nie als
4,0 neben „wackelig“).

**Rot erst, wenn es eng wird (seit 2.1):** Mehr als sechs Wochen vor der Prüfung zeigt die Oberfläche statt Rot den
Fortschritt ("Prüfungsreife: 2 von 8 Übungen sitzen, 3 in Arbeit", `istNochZeit`). So lange vorher fehlt bei jedem
Team noch viel, und ein neues Ziel begann bisher mit einer Warnung. Die Berechnung und die Meldeliste des Vereins
bleiben unverändert.

**Gewicht:** Höchstpunkte der Übung; Ordnungen ganz ohne Punkte (Agility, Hoopers, Rally Obedience) zählen jede Übung
gleich; eine Übung ohne Punkte in einer Ordnung mit Punkten (BH Teil B, Freifolge) bekommt das Gewicht der kleinsten
bewerteten, damit sie nicht unsichtbar wird. **Wahlübungen** (`IsMandatory = false`) zählen mit halbem Gewicht: Im
Katalog heißt das „freiwillig“ bzw. „kann im Parcours vorkommen“ (ÖKV-Freifolge, Mehrschildübung) - man sollte sie
können, die Prüfung hängt nicht an ihnen; ganz weglassen wäre falsch, sie sollen unter „was noch fehlt“ stehen. Sie
lösen nie „rot“ durch Offenheit aus.

**Gesamtampel:** grün = keine Pflichtübung offen und ≥ 80 % des Gewichts sicher (und, falls die Ordnung Theorie
hat und die Person sie sieht, die Theorie sicher); rot = eine Pflichtübung offen **oder** < 50 % sicher; sonst gelb.
Verglichen wird mit ganzen Zahlen (79/80 %, 49/50 % exakt an der Kante). Ordnungen ohne Übungen, eigene Ziele
(`IsCustom`), Ziele ohne Ordnung und erreichte oder beendete Ziele haben keine Prüfungsreife (`null`/404).

**Zeit:** Trainingswochen bis zum Zieldatum (aufgerundet, ohne bekannte Pausentage; eine offene Pause gilt bis
heute). Rot und höchstens 3 Wochen (`VerschiebenBisWochen`), Prüfungstag noch nicht erreicht: der vorhandene Hinweis
„Zieldatum verschieben?“ aus Abschnitt 12 (`ZieldatumHinweis` mit `anlass="pruefungsreife"`, dasselbe Fenster). Bei
aktiver Pause zeigt die Ampel trotzdem, dazu ein Satz zur Pause.

**Theorie** (nur BH/VT, `Regulation.TheoryCatalogCode`, siehe docs/SACHKUNDE.md): sicher = die letzten 2
Übungsprüfungen bestanden, wackelig = mindestens eine abgelegt, aber nicht beide letzten bestanden, offen = keine.
Aus Erwachsenen- und Jugendkatalog (gleicher Code bis auf die Endung). Die Theorie sind Lerndaten der **Person**: Der
Server liefert sie nur, wer den Hund besitzt oder mitbesitzt (und dann die **eigenen** Ergebnisse); betreuende
Trainer:innen bekommen weder die Zeile noch eine Ampel, die von ihr abhängt.
Auch wer die Sachkunde nicht nutzen kann (Geltungsbereich nicht Deutschland, Modul abgeschaltet), bekommt keine Zeile
und keine Theorieforderung: Er könnte nie eine Übungsprüfung ablegen, seine Ampel bliebe sonst dauerhaft höchstens gelb
(dieselbe Regel wie `moduleEnabled` im Frontend).

**API:** `GoalDto.Pruefungsreife` (Ampel, Zahlen, `ZieldatumVerschieben`) für die Zielkarten - alle Ziele eines
Aufrufs werden gesammelt geladen (Ordnungsfassungen, Übungen, Mastery aller Hunde, Theorie je Katalog), kein N+1.
`GET /api/goals/{id}/readiness` liefert die Einzelheiten mit den Rechten des Ziels (Besitzer:innen, Mitbesitzer:innen,
betreuende Trainer:innen; Fremde 404). Oberfläche: Chip „Prüfungsreife: gelb · 2 offen, 3 wackelig“ auf der Zielkarte
der Startseite und im Plan der Hundeseite (dort sehen sie auch Trainer:innen); Tipp öffnet das Fenster
(`PruefungsreifeKarte`).

**Immer am selben Ort:** Steht bei allen Trainings mit Ort der letzten acht Wochen derselbe (mindestens fünf,
`Pruefungsreife.EinzigerOrt`), sagt das Fenster es und rät zu einem Training auf fremdem Platz. "Zu Hause klappt es, dort
nicht" ist eines der häufigsten Themen in den Foren. Die Ampel ändert das nicht, und Trainings ohne Ort zählen nicht mit.

