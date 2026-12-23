# Geführtes Training ("Training starten")

Status: **umgesetzt** (2026-12-23, Fassung 2.1). Seite: `/dogs/{id}/training`.

## Warum

Dogity war bis 2.0 ein Tagebuch: Man musste schon wissen, was man übt, und danach eintragen. Wer neu ist, weiß
beides nicht. Das geführte Training dreht die Reihenfolge um: Die App sagt, was heute dran ist und warum, führt
durch, hilft, wenn etwas hakt, und füllt den Eintrag aus.

## Der Ablauf

1. **Vorschlag:** Zeit wählen (10, 15, 20 oder 30 Minuten, das sind 3 bis 6 Übungen). Jede Übung nennt ihren
   Grund. Streichen und Dazunehmen geht mit einem Tipp. Darunter der Weg für alle, die schon trainiert haben,
   und das Laufschema, wenn es zum Ziel eines gibt.
2. **Übung für Übung:** Name, Zeit, Notiz vom letzten Mal, worauf es ankommt, Hilfe zum Aufklappen. Bewertet
   wird mit Mäßig, Gut oder Top. Nach "Mäßig" steht da, wie es leichter wird, und "Noch einmal, leichter".
3. **Eintrag:** Das Eintragen-Fenster ist ausgefüllt (Übungen, Bewertung je Übung, Dauer, Planbezug) und zeigt nur
   das Gemachte. Weitere Übungen kommen über "Andere Übung" dazu.

Zwischen 1 und 2 liegt "Aufwärmen", nach der letzten Übung die Kette und "Abkühlen" (beides unten).

Der Bildschirm bleibt an, solange das Training läuft. Es übersteht ein Neuladen: Der Stand liegt im
Zwischenspeicher des Geräts (`training-lauf-<Hund>`), gilt sechs Stunden und verschwindet mit dem Speichern,
Verwerfen oder Abmelden. Die Startseite zeigt so lange "Training fortsetzen".

## Was vorgeschlagen wird

`kandidaten` in `lib/training-vorschlag.ts`, das Wichtigste zuerst:

1. was fürs heutige Training auf dem Merkzettel steht,
2. bis zu zwei Übungen, bei denen in der letzten Prüfung (zwölf Monate) weniger als 80 % der Punkte herauskamen,
   das Schwächste zuerst - bis sie seit der Prüfung zweimal hintereinander gut liefen. Dafür müssen beim Ergebnis
   die Punkte je Übung eingetragen sein; im Wochenplan zählen sie schon länger mit,
3. offene Übungen der laufenden Planwoche, davon zuerst, was zuletzt mäßig lief,
4. Mäßiges aus dem Tagebuch,
5. lange nicht Geübtes,
6. ohne Ziel und in den ersten fünf Trainings Neues aus der Einstiegsprüfung der gewählten Sportart
   (`lib/einstieg.ts`), das Leichte zuerst,
7. zuletzt Geübtes,
8. reicht das nicht: vier einfache Grundübungen.

Am Schluss steht, wenn es so etwas gibt, eine Übung, die beim letzten Mal gut lief. Fährte, Schutzdienst, Revier,
Verkehr und Gruppenübungen schlägt die App nicht von sich aus vor (`NICHT_ZWISCHENDURCH`), sie bleiben wählbar.
Ausnahme: "Gegenstände verweisen" geht auch zu Hause ohne Fährte. Wer mit
Grundübungen anfängt, bekommt in den ersten fünf Trainings (`EINSTIEG_BIS`) zuerst die übrigen, damit das zweite
Training nicht das erste wiederholt.

## Hintereinander ohne Belohnung

In der Prüfung kommt minutenlang keine Belohnung. Die Strecke bis dahin wird deshalb langsam länger, die Belohnung
kommt immer, nur später (`lib/belohnungs-kette.ts`).

- Zur Wahl stehen die Übungen des ersten aktiven Ziels mit Punkten, in Prüfungsreihenfolge: nur, was beim letzten Mal
  gut lief und zwischendurch geht (`gehtZwischendurch`). Unter zwei passenden gibt es keinen Vorschlag.
- Beim ersten Mal sind es zwei, sonst eine mehr als zuletzt geschafft, höchstens alle passenden.
- Geschafft wird als `TrainingSession.RewardFreeExercises` (1 bis 50) gespeichert; bei zwei Trainings am Tag zählt
  die höhere Zahl. "Gar nicht" und "Überspringen" speichern nichts.
- Geschaffte Übungen ohne eigene Zeile kommen als "gut" in den Eintrag.
- Die Prüfungsreife zeigt das Beste der letzten acht Wochen; die Ampel ändert sich dadurch nicht.

## Aufwärmen und Abkühlen

In der Vorschau an- und abwählbar (das Gerät merkt sich die Wahl). Aufwärmen 3 Minuten beim 10-Minuten-Training,
sonst 5; Abkühlen 3 Minuten. Bewertet wird nichts, die Zeit zählt zur Trainingsdauer.

## Hilfe, wenn es hakt

`lib/uebungs-tipps.ts` ordnet den deutschen Katalognamen je drei kurze Schritte zu, sonst allgemeine. Es ist das
übliche Vorgehen ohne Druck: in Teile zerlegen, nur eine Schwierigkeit steigern, belohnen, was klappt. Keine
Ferndiagnose, kein Ersatz für die Trainer:in. Die Texte sind selbst geschrieben und nicht von einer
Trainer:in gegengelesen.

## Eine Stufe schwerer

Lief eine Übung zuletzt mindestens zweimal hintereinander gut (Bewertung 4 oder 5, `gutInFolge`), steht im Training
"Heute eine Stufe schwerer" mit genau einer neuen Schwierigkeit: Dauer, Abstand, Ablenkung oder Ort. Mit jedem
weiteren guten Mal kommt der nächste Schritt (`steigerungZu`), beim Erreichen sagt es die Meldung nach dem Speichern
(`speicherErgebnis`). Nach einem mäßigen beginnt die Zählung neu. Sprünge werden nie höher vorgeschlagen.
Lief eine Übung beim letzten Mal nicht gut und heute schon, sagt die Meldung das ebenfalls, sonst nennt sie die Woche.

## Laufschema

Gehört die laufende Übung zu einem [Laufschema](LAUFSCHEMA.md) der eigenen Prüfung (erst die Ziele, dann die
Sportarten des Hundes, `uebungImLaufschema`), öffnet "Laufschema" es in einem Fenster über dem Training, für
"Ablegen unter Ablenkung" die Ablage auf Zeit. Gibt es kein passendes Schema, steht dort nichts: Eine Freifolge im
THS läuft anders als in der BH.

## Wo es losgeht

Startseite (erste Zeile), Hundeseite, die Karte vor dem ersten Training und gleich nach dem Anlegen des ersten
Hundes ([ERSTSTART.md](ERSTSTART.md)). Die Meldung am Trainingstag und der Anstoß zum ersten Training führen
ebenfalls hierher.

## Bewusst nicht

- keine Serien, Abzeichen oder Punkte fürs Dranbleiben
- keine KI: Die Auswahl sind Regeln, die sich begründen lassen
- keine Stimme fürs ganze Training: Auf dem Platz sagt sonst die Trainer:in an
