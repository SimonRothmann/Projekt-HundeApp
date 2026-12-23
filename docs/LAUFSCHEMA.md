# Laufschema auf der Karte

Status: **umgesetzt** (2026-12-23, Fassung 2.1). Öffentlich unter `/laufschema`, in der App unter
`/lernen/laufschema` (Angemeldete werden wie bei der Sachkunde dorthin geleitet).

## Warum

In Foren kommt vor der ersten Begleithundeprüfung immer wieder dieselbe Frage: Wie lerne ich das Laufschema,
ohne dem Hund die Lust zu nehmen, und wie bleibe ich in der Prüfung ruhig? Skizzen und Videos helfen am
Schreibtisch, auf dem Platz fehlt der Weg. Deshalb liegt das Schema auf der Karte: dorthin ziehen, wo man übt,
und ablaufen.

Die erste Fassung war eine Stimme fürs Ohr. Entscheidung des Betreibers vom 23.12.2026: Kaum jemand steht allein mit
Kopfhörern auf dem Platz. Die Karte ist der Hauptweg, die Ansage bleibt als Schalter und ist aus.

## Was es gibt

| Programm | Übungen |
|---|---|
| BH/VT, IBGH 1–3, IGP 1–3 | die Unterordnung in Prüfungsreihenfolge, einzeln wählbar |
| Überraschungs-Fußarbeit | 1, 2, 3 oder 5 Minuten, zufällige Folge |
| Ablage auf Zeit | 1 bis 10 Minuten mit großer Uhr, auf Wunsch mit Ablenkungen |

- **Auf dem Platz ablaufen:** Der Laufweg erscheint am eigenen Standort, lässt sich mit dem Finger ziehen (oder den Start
  antippen) und mit dem Regler drehen. Beim Ablaufen steht groß, was gerade dran ist und in wie vielen Schritten was
  kommt. Beim Halt läuft die Zeit, „Weiter“ und „Zurück“ gehen immer. Nur Übungen mit mindestens 30 m Weg
  (`lohntKarte`); Sprünge und Bringen stehen in der Vorschau.
- **Vorschau:** Derselbe Weg von oben, gerafft auf den Bildschirm, stumm.

Mit eingeschalteter Ansage (Schalter „Ansage einschalten“):

- **Mit Ansage:** Jede Wendung, jedes Tempo und jeder Halt kommt kurz vorher.
- **Wie in der Prüfung:** Nur, was die Richter:in sagt (Beginn, Rückkehr, Abrufen, Gruppe verlassen).
- Die Stimme sagt **nie ein Hörzeichen** - der Hund soll auf den Menschen hören, nicht aufs Handy. Ein Test
  hält das fest.
- "An die Trainingsgruppe schicken" (das Teilen-Symbol neben dem Titel) teilt immer die öffentliche Adresse; jede hat ein eigenes Vorschaubild mit dem
  Laufweg (`app/laufschema/[slug]/opengraph-image.tsx`).
- Danach lässt sich der Lauf eintragen (App) bzw. steht dort der Weg zum Konto (öffentlich).

## Aus dem Kopf

Den Ablauf lernen, ohne den Hund damit zu langweilen. Schalter bei den festen Übungen (nicht bei Überraschung und
Ablage), Standard aus, gilt nur für die offene Seite. Auf dem Platz steht statt des nächsten Schritts „Was kommt?“ mit
„Nachsehen“, die kommenden Wegstücke fehlen auf der Karte (beim Hinlegen sieht man den ganzen Weg). Am Ende jeder Übung
steht, bei welchen Schritten nachgesehen wurde. Zu Hause sind die Schritte in „Der ganze Ablauf“ verdeckt, bis man sie
antippt oder sie dran waren; „Wieder verdecken“ fängt von vorn an.

## Ablage in Stufen

Zeit, Abstand und Ablenkung einzeln steigern. Daten in `ABLAGE_STUFEN` (`lib/laufschema.ts`), ein Test hält fest, dass
sich je Stufe genau eine Sache ändert. „Frei einstellen“ bleibt daneben. Die Stufen sind ein eigener Vorschlag, nicht
aus der Prüfungsordnung.

| Stufe | Minuten | Abstand | Ablenkung | Sicht |
|---|---|---|---|---|
| 1 | 1 | 5 m | keine | in Sicht |
| 2 | 1 | 10 m | keine | in Sicht |
| 3 | 3 | 10 m | keine | in Sicht |
| 4 | 3 | 20 m | keine | in Sicht |
| 5 | 3 | 20 m | kleine | in Sicht |
| 6 | 5 | 20 m | kleine | in Sicht |
| 7 | 5 | 30 m | kleine | in Sicht |
| 8 | 5 | 30 m | zweites Team | in Sicht |
| 9 | 5 | 30 m | zweites Team | außer Sicht |
| 10 | 10 | 30 m | zweites Team | außer Sicht |

Nach dem Lauf fragt die App „Blieb er liegen?“: Ja geht eine Stufe weiter, Nein eine zurück. Die Stufe merkt sich das
Gerät (nicht je Hund).

## Der Prüfungstag

`/pruefungstag/bh`, `/ibgh`, `/igp` (in der App `/lernen/pruefungstag/...`): was mitkommt, wie der Tag abläuft, was ein
Fehler kostet, wann gelobt wird. Nervosität vor der Prüfung ist das häufigste Thema in den Foren, und die Ordnung ist
milder, als viele glauben: Eine vergessene Übung kostet nichts, eine ganz verpatzte noch nicht die Prüfung. Das steht
deshalb oben. Die Texte stehen in `lib/pruefungstag.ts`, je Satz mit der Seite der FCI-Prüfungsordnung 2025. Ab 14 Tagen
vor der Prüfung steht der Link in der Zielkarte der Startseite, sonst bei den Laufschemata. Für österreichische und
schweizerische Ordnungen gibt es ihn nicht: Deren Regeln zum Ablauf haben wir dafür nicht gelesen.

Die drei Tipps gegen das Lampenfieber kommen aus Foren, nicht aus der Ordnung.

## Woher die Abläufe kommen

FCI-Prüfungsordnung 2025 (deutsche Fassung), in eigenen Worten. Festgehalten in `lib/laufschema.ts`, geprüft
in `lib/laufschema.test.ts`: mindestens 50 Schritte auf der ersten Geraden, 10 bis 15 Schritte je Tempo und
Entwicklung, mindestens 15 Schritte beim Entfernen und 30 beim Abrufen, zwei Schüsse nur bei IGP. Die Pausen
sind Richtwerte. Bei IBGH 3 lost die Prüfung die Reihenfolge aus; das Programm nimmt eine feste. Nach dem Abrufen und
Bringen sitzt der Hund bei BH/VT und IGP erst vor, in der IBGH darf er gleich in die Grundstellung kommen.

Eine neue Prüfungsordnung heißt: Schritte in `lib/laufschema.ts` ändern, Tests anpassen, Stand im Text der
Seite nachziehen.

## Wo bin ich im Schema?

Das GPS ist auf ein paar Meter genau, Hin- und Rückweg liegen nach einer Kehrtwendung aber nur 3 m auseinander. Der
nächstgelegene Punkt wäre deshalb oft der falsche. `folgeWeg` (`lib/schema-karte.ts`) hält alle Stellen des Wegs im
Rennen und bewertet jede danach, wie gut sie zum gemessenen Ort **und** zur gelaufenen Strecke passt (Viterbi), nie
rückwärts. In der Simulation mit 2,5 m wanderndem Fehler liegen neun von zehn Messungen im Mittel keine 5 m daneben
(`lib/laufschema-weg.test.ts`). Für „was kommt als Nächstes“ reicht das, für eine Bewertung nicht - deshalb gibt es keine.

Der Standort wird dafür nur im Speicher gehalten, nicht auf dem Gerät abgelegt und nicht an den Server geschickt. Die
Karte lädt wie sonst auch den gezeigten Ausschnitt bei OpenStreetMap (bzw. Esri beim Luftbild).

## Technik

- `components/tracking/schema-platzieren.tsx` - ein Schema an seinen Platz legen; auch für die
  [Fährtenform](FAEHRTE_AUFZEICHNUNG.md). `components/laufschema/laufschema-ablaufen.tsx` - das Ablaufen.
- `lib/laufschema-weg.ts` - der Weg in Metern mit der eigenen Schrittlänge.
- `lib/laufschema.ts` - Übungen als Daten, `baueAblauf` macht daraus einen Zeitplan (Schritte, Ansagen, Takt).
- `lib/ansagen.ts` - setzt aus dem Zeitplan auf dem Gerät **eine** fertige Tondatei (WAV, 16 kHz) zusammen.
  Nur so läuft der Ton bei gesperrtem Bildschirm weiter; einzelne Clips oder die Sprachausgabe des Browsers
  verstummen dort.
- `components/laufschema/` - Karte von oben, Player, Seiteninhalt für beide Wege.
- Die Sicherheitsrichtlinie erlaubt dafür `media-src 'self' blob:`; der Service Worker behält `/ansagen/*`,
  damit es ohne Netz geht (nach dem ersten Mal).

## Die Stimme

Offene Stimme „Thorsten“ (CC0), gesprochen mit Piper auf dem eigenen Rechner; kein Dienst von außen, nichts
verlässt das Gerät. `scripts/ansagen.py` spricht alle Texte aus `lib/ansagen.json` neu. Die Zieldatei braucht
jedes Mal einen neuen Namen, weil der Service Worker die alte sonst behält.

## Noch offen

- Auf einem echten Platz ablaufen: Wie gut passt die Stelle unter Bäumen und neben Gebäuden?
- Mit Ansage auf einem echten iPhone mit gesperrtem Bildschirm, Musik daneben und einem Anruf dazwischen ausprobieren.
- Englische Stimme (die Oberfläche ist übersetzt und sagt, dass die Ansagen deutsch sind).
