# Vierkampf-Rechner

Öffentlich unter `/vierkampf-rechner`, in der App unter `/lernen/vierkampf-rechner`. Nur Frontend, kein Datenfeld.

## Regeln

VDH-Prüfungsordnung Turnierhundsport, gültig ab 01.01.2025 (Seitenzahlen der PDF, die gedruckten liegen um zwei darunter).

| Regel | Seite |
| --- | --- |
| Fehlstart 1 Punkt, je Disziplin nur einer | 13 |
| "Ohne Bewertung" nur bei unter 42 Gehorsamspunkten und über 18 Fehlerpunkten (VK1 bis VK3) | 17 |
| Gehorsam höchstens 60, halbe Punkte möglich | 18 |
| Fehlerpunkte Hürden-, Slalom-, Hindernislauf | 24-27, 44-46 |
| VK1: 250 + Gehorsam - Zeiten - Fehler, kaufmännisch auf zwei Stellen | 29 |
| Aufstieg VK1 → VK2 (Gehorsam ab 48 und Gesamtpunkte in derselben Prüfung) | 29 |
| VK2: Ausgangspunkte 255 | 38 |
| Aufstieg VK2 → VK3 | 38 |
| VK3: Ausgangspunkte 265 | 48 |
| S-VK: 265 + 75 - Sprints - Fehler - (Sekunden × 1000 / Länge) / 10, Lauf in ganzen Sekunden | 48/49 |

Altersklassen beim Aufstieg: Jugend bis zum Jahr des 18. Geburtstags, Aktive ab 19, Senioren ab 50.
VK3 und S-VK haben keinen Aufstieg.

Nicht gerechnet: die 10 Strafsekunden für den Frühstart im Verfolgungsrennen (dort zählt der Zieleinlauf),
Abbruch und Disqualifikation.

## Aufbau

- `frontend/src/lib/vierkampf.ts`: Regeln, Rechnung, Entwurf fürs Eintragen-Fenster, Zwischenstand im Gerät (Tests daneben).
- `frontend/src/components/vierkampf/`: Oberfläche für beide Adressen.
- Die Eingaben liegen im `localStorage` und gelten nur am selben Tag; Altersklasse und Wertung bleiben.
- `?stufe=vk1|vk2|vk3|s-vk` wählt die Stufe, `?hund=<id>` den Hund beim Eintragen.
