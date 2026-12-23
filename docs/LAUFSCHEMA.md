# Laufschema mit Ansage

Status: **umgesetzt** (2026-12-23, Fassung 2.1). Öffentlich unter `/laufschema`, in der App unter
`/lernen/laufschema` (Angemeldete werden wie bei der Sachkunde dorthin geleitet).

## Warum

In Foren kommt vor der ersten Begleithundeprüfung immer wieder dieselbe Frage: Wie lerne ich das Laufschema,
ohne dem Hund die Lust zu nehmen, und wie bleibe ich in der Prüfung ruhig? Skizzen und Videos helfen am
Schreibtisch, auf dem Platz sind die Hände voll. Eine Stimme in der Tasche sagt an, was als Nächstes kommt.
Für Obedience gibt es das schon; für BH/VT, IBGH und IGP haben wir bei der Suche im Dezember 2026 nichts
Vergleichbares auf Deutsch gefunden. Das belegt keine Alleinstellung - in der App behaupten wir sie nicht.

## Was es gibt

| Programm | Übungen |
|---|---|
| BH/VT, IBGH 1–3, IGP 1–3 | die Unterordnung in Prüfungsreihenfolge, einzeln wählbar |
| Überraschungs-Fußarbeit | 1, 2, 3 oder 5 Minuten, zufällige Folge |
| Ablage auf Zeit | 1 bis 10 Minuten mit Zeitansage, auf Wunsch mit Ablenkungen |

- **Mit Ansage:** Jede Wendung, jedes Tempo und jeder Halt kommt kurz vorher.
- **Wie in der Prüfung:** Nur, was die Richter:in sagt (Beginn, Rückkehr, Abrufen, Gruppe verlassen).
- Die Stimme sagt **nie ein Hörzeichen** - der Hund soll auf den Menschen hören, nicht aufs Handy. Ein Test
  hält das fest.
- "An die Trainingsgruppe schicken" (das Teilen-Symbol neben dem Titel) teilt immer die öffentliche Adresse; jede hat ein eigenes Vorschaubild mit dem
  Laufweg (`app/laufschema/[slug]/opengraph-image.tsx`).
- Danach lässt sich der Lauf eintragen (App) bzw. steht dort der Weg zum Konto (öffentlich).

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

## Technik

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

- Auf einem echten iPhone mit gesperrtem Bildschirm, Musik daneben und einem Anruf dazwischen ausprobieren.
- Englische Stimme (die Oberfläche ist übersetzt und sagt, dass die Ansagen deutsch sind).
