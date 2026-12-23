# Fährte: Aufzeichnung im Vollbild

Nächstes Feature. Vier Wünsche vom Platz — zwei davon sind kleiner als
gedacht, weil die Grundlage schon steht.

Stand der Untersuchung: 2026-09-03, Commit `82d9fc6`.

---

## Was schon da ist

Vor dem Bauen geprüft, damit nichts doppelt entsteht:

| Wunsch | Stand heute |
|---|---|
| Karte in Laufrichtung statt fest nach Norden | **Existiert bereits.** `TrackMap` kennt drei Modi und einen Kompass-Knopf zum Durchschalten. |
| Knöpfe für Gegenstand / Leckerlipot / andere | **Datenmodell und Auswahl existieren.** `GpsMarkerType` = Gegenstand, Leckerlipot, Verleitung, Sonstiges. |
| Start- **und** Endzeit des Legens | **Endzeit wird bereits berechnet**, nur nicht angezeigt. |
| Vollbild beim Aufzeichnen | Fehlt vollständig. |

Das verschiebt den Schwerpunkt: Es geht überwiegend nicht darum, Funktionen
zu bauen, sondern sie **erreichbar** zu machen.

---

## 1. Karte in Laufrichtung

> Überholt (2026-10-13): Es gibt nur noch zwei Ausrichtungen, "Laufrichtung"
> und "Norden" - siehe "Zwei Ausrichtungen statt drei" weiter unten.

`TrackMap` hat drei Ausrichtungen, umschaltbar über den Kompass-Knopf:

- `north-arrow` — Norden oben, Richtungspfeil an der eigenen Position
- `heading` — **Karte dreht sich mit der Laufrichtung** (Navi-Modus)
- `north` — Norden oben, ohne Pfeil

Der Standard beim Aufzeichnen ist `north-arrow`. Der gewünschte Modus ist
also da, nur nicht voreingestellt — und der Kompass-Knopf offenbar nicht
auffindbar genug.

**Vorschlag:** Beim Aufzeichnen `heading` zum Standard machen. Die drei Modi
bleiben, die Wahl wird aber pro Nutzer gemerkt (passt zu den geplanten
`UserPreferences`, siehe [Verbände, Sprachen, Module](VERBAENDE_SPRACHEN_MODULE.md)).

Zu beachten: Die Drehung stützt sich auf die aus GPS abgeleitete
Bewegungsrichtung, geglättet. Beim Fährtelegen geht man langsam — bei sehr
geringer Geschwindigkeit wird die Richtung unruhig. Deshalb: unterhalb einer
Mindestgeschwindigkeit die letzte stabile Richtung halten, statt zu zittern.
Das ist der eigentliche Knackpunkt, nicht die Drehung selbst.

**Nachtrag (2026-09-03):** Beim Start zeigte die Karte ganz Deutschland und
sprang erst nach etlichen Sekunden auf den Standort. Ursache war eine
Vermischung zweier Dinge: Die Karte wartete auf den ersten Punkt, der die
Genauigkeitsprüfung besteht - bei kaltem GPS werden aber genau die ersten
Messungen verworfen (gefordert sind 8 m, gelockert wird erst nach 15 s).
Der Filter gehört zur AUFZEICHNUNG; wohin die Karte schaut, ist eine andere
Frage. Sie holt sich jetzt beim Öffnen eine grobe Position
(`enableHighAccuracy: false`, Cache bis 60 s) und zentriert sofort; der erste
echte Punkt rastet danach genau ein.

### Linienfarben: Bezug vs. Bewertung (2026-09-09)

Die gelegte Fährte war in `#16a34a` gezeichnet — demselben Grün, das die
Auswertung für "bis 3 m Abweichung" benutzt (`DEVIATION_COLORS.green`, siehe
docs/TRACK_EVALUATION.md). Bei einem sauber gelaufenen Ablauf lagen damit zwei
gleich grüne Linien übereinander, und was Legung und was Ablauf war, ließ sich
nicht mehr sagen.

Die Regel dahinter, damit das nicht wiederkommt:

| Was | Darstellung |
|---|---|
| Gelegte Fährte (Bezugslinie) | Magenta `#e11dde`, 7 px, dunkle Fassung 10 px; Start gefüllt mit weißem Ring, Ende weiß mit magenta Ring |
| Ablauf, ausgewertet | Ampel grün/gelb/rot je Abschnitt, 4 px, über der Legung |
| Ablauf, laufend oder nicht ausgewertet | kühle Blau-/Türkistöne je Versuch, gestrichelt |

Die Legung ist **keine Bewertung** und gehört deshalb nicht in die Ampelskala.

**Nachtrag (2026-09-10):** Der erste Anlauf war neutral — dunkler Kern mit
heller Fassung, in der Annahme, die Fassung trage die Sichtbarkeit auf jedem
Untergrund. Auf Test war die Linie trotzdem kaum zu sehen: auf dem Luftbild und
auf den im Dark Mode invertierten Kacheln verschwand der dunkle Kern, übrig
blieb ein dünner heller Doppelrand. Die Sichtbarkeit muss der Kern tragen.
Magenta kommt in keinem Untergrund vor, liegt in keiner Ampel und ist die
übliche Farbe der vorgegebenen Route (Garmin, Luftfahrt). Die Ablauf-Farben
sind dafür auf Blau/Türkis beschränkt: Violett lag zu nah am Magenta, Rot in
der Ampel.

`TrackLegend` unter der Karte benennt die Linien; sie zeigt nur, was auch
wirklich eingezeichnet ist (ohne Ablauf keine Ampel).

### Mehrere Fährten pro Übungsstunde (2026-09-10)

Zwei, drei Fährten in einer Übungsstunde zu legen und abzulaufen ist im
Fährtensport üblich. Die App legte aber pro Aufnahme eine **eigene
Trainingseinheit** an: Der Recorder schickte erst die Einheit mit einer
selbst vergebenen Id und dann die Fährte mit Verweis darauf - nötig, weil
beide Anfragen getrennt in der Offline-Warteschlange liegen konnten. Die
Tages-Zusammenfassung (ein Tag = eine Einheit) war für diese Anfragen
deshalb bewusst abgeschaltet. Folge: „Ort, Zeit & Verfassung" und der
Kommentar standen doppelt, die Statistik zählte zwei Einheiten.

Jetzt schickt der Recorder **eine** Anfrage mit Hund und Datum an
`POST /api/gps-tracks`. Der Server hängt die Fährte an die Einheit des Tages
oder legt eine an und addiert die Aufnahmedauer. Die Fährte trägt eine
selbst vergebene Id: Die Warteschlange darf die Anfrage wiederholen, ohne
dass eine zweite Fährte oder doppelte Dauer entsteht. Der alte Weg
(`trainingSessionId`) bleibt für schon wartende Anfragen und ältere Clients.

Im Tagebuch stehen alle Fährten eines Tages in **einem** Block, nummeriert
in Legereihenfolge - auch für Alt-Tage, deren Fährten noch in getrennten
Einheiten liegen.

### Untergrund zum Antippen statt Tippen (2026-09-10)

Rückmeldung vom Legen mit dem iPhone: Mit dem Telefon in der Tasche erschien
immer wieder „Eingabe widerrufen". Das ist die iOS-Funktion „Schütteln zum
Widerrufen"; sie bezog sich auf das Textfeld „Untergrund", das vor dem Start
ausgefüllt wurde. Eine Web-App kann die Systemfunktion nicht abschalten
(nur jeder selbst unter Einstellungen → Bedienungshilfen → Tippen).

Deshalb Antipp-Knöpfe statt Textfeld (`lib/untergrund.ts`): Wiese, Acker,
Stoppelfeld, Wald, Feldweg, Sand - Mehrfachauswahl für einen
Untergrundwechsel, gespeichert als „Wiese, Acker" in Listenreihenfolge.
Ohne Tastatureingabe gibt es nichts zu widerrufen. Ob der Hinweis damit
tatsächlich ausbleibt, lässt sich nur auf dem Gerät bestätigen.

### Kartenhintergrund: Straße, Luftbild, dunkel (2026-09-03)

Rückmeldung war "Leaflet sieht nicht modern aus". Das Aussehen bestimmt aber
nicht die Bibliothek, sondern die Kachelquelle - der OSM-Standardstil ist
für Kartenzeichner gemacht und zeigt jede Drogerie und jedes
Bekleidungsgeschäft.

Geprüft wurde an der echten Fährtenkarte, nicht an Beschreibungen:

| Quelle | Ergebnis |
|---|---|
| OSM Standard | Funktioniert, aber überfrachtet und grellweiß unter dunkler App |
| CARTO (Positron/Dark/Voyager) | Sieht deutlich moderner aus - liefert aber **"API KEY REQUIRED"** quer über der Karte. Achtung: mit **HTTP 200**, der Statuscode verrät es nicht, nur das Bild |
| Esri World Imagery | Funktioniert ohne Schlüssel, bis in hohe Zoomstufen. Für Fährten fachlich das Beste: Man sieht den Schlag, nicht Ladenlokale |
| Esri Dark Gray Canvas | Fällt aus - meldet in den nötigen Zoomstufen "Map data not yet available" |

Umgesetzt: Umschalter Straße/Luftbild auf der Karte, Auswahl im
localStorage gemerkt (Anzeigevorliebe des Geräts, nicht des Kontos), und
ein dunkler Modus für die Straßenkarte.

Der dunkle Modus entsteht per Filter aus derselben, schon geladenen Kachel
(`invert` + `hue-rotate` + `saturate(0.45)`) statt aus einer zweiten Quelle:
kein Schlüssel, keine zusätzlichen Abrufe. Das `saturate` ist dabei nicht
Geschmack - ohne es macht die Farbtondrehung aus OSMs bunten Ladensymbolen
grelles Magenta.

**Zwei Fallen, beide beim Ansehen gefunden, nicht beim Messen:**

1. Der Filter lag zuerst als seitenweite Regel `.leaflet-tile-pane` vor. Auf
   einer Seite liegen aber mehrere Karten - das Vollbild und die Karten der
   bisherigen Fährten. Die Regel der einen invertierte das Luftbild der
   anderen, das dann aussah wie ein Negativ. Beide Stilregeln sind jetzt
   über eine Kennung je Karte begrenzt.
2. Jede Karte las die Auswahl nur beim Einhängen. Wer im Vollbild wechselte
   und es schloss, sah darunter weiter die alte Ebene. Die Karten stimmen
   sich jetzt über ein Ereignis ab.

*Überholt seit 2026-10-12:* Der Filter ist durch einen echten dunklen
Kartenstil ersetzt, siehe
[Umstieg auf MapLibre GL](#umstieg-auf-maplibre-gl-2026-10-12). Umschalter,
Merken im localStorage und das Ereignis zwischen den Karten gelten weiter.

---

### Gibt es einen Standard für drehbare Karten? (geprüft 2026-09-03)

Ja - und wir nutzen ihn bewusst NICHT. Die Prüfung, damit die Frage nicht
wiederkehrt:

| Bibliothek | Stand | Größe (gzip) | Drehung |
|---|---|---|---|
| Leaflet 1.9.4 (heute) | Mai 2023 | **42 KB** | kennt keine |
| MapLibre GL 6.7.0 | September 2026 | **283 KB** | `setBearing`, nativ |
| leaflet-rotate 0.2.8 | Juli 2023 | ~20 KB | Plugin, seit 3 Jahren still |

MapLibre GL ist der Standard: WebGL-Kamera, Drehung ist erste Klasse,
Zeigerkoordinaten und Ziehen stimmen dabei. Es kostet aber **rund 240 KB
gzip mehr** - und zwar genau auf dem Bildschirm, der auf dem Hundeplatz bei
schlechtem Netz geöffnet wird. Dazu käme CSP-Anpassung (`worker-src blob:`,
Kachelhost in `connect-src`).

Dagegen steht: Die bekannten Schwächen der CSS-Drehung treffen HIER nicht
zu. Sie betreffen Ziehen und Klicken auf der gedrehten Karte - beim
Aufzeichnen folgt die Karte aber jede Sekunde der eigenen Position und
überschreibt jedes Verschieben ohnehin, und die historische Karte dreht
gar nicht. Was blieb, war eine Bedienung, die beim Ziehen schräg läuft;
deshalb ist Ziehen im Drehmodus jetzt abgeschaltet, mit dem Kompass kommt
man auf "Nord oben".

### Gegenprobe: MapLibre lokal eingebaut (2026-09-03)

Nicht bei der Schätzung belassen, sondern eingebaut und gemessen. Ergebnis:

**Was zutrifft**

| Vermutung | Gemessen |
|---|---|
| Deutlich größer | **+255 KB gzip** (976 KB roh, eigener Chunk). Alle Chunks zusammen: 478 → 734 KB gzip |
| CSP muss angepasst werden | Bestätigt: Kacheln laufen über `connect-src` statt `img-src` - jede einzelne meldete einen Verstoß. Zusätzlich `worker-src blob:`, der Worker wird per `URL.createObjectURL` aus einem Blob erzeugt |
| Kachelquelle nutzbar | Ja - OSM liefert `access-control-allow-origin: *`, MapLibre kann die Kacheln per fetch holen |

**Was zusätzlich auftrat und vorher niemand auf dem Zettel hatte**

MapLibre lief in diesem Aufbau überhaupt nicht an. Es leitet die Adresse
seines Web Workers aus `import.meta.url` ab:

```js
function Gi(){ let e = import.meta.url; if(!/^https?:/.test(e)) return ``; … }
```

Unter dem Bundler dieses Projekts ist das keine `http`-Adresse. MapLibre
liefert dann einen leeren Pfad, der Worker startet nie - und die Karte
bleibt leer, **ohne dass ein Fehler ausgelöst wird**: Weder `load` noch
`error` feuert, das Modul lädt in 25 ms, das Map-Objekt entsteht, und dann
passiert nichts mehr. Der dokumentierte Ausweg `setWorkerUrl` samt
Auslieferung der Worker-Dateien aus `public/` hat es in mehreren Anläufen
nicht behoben.

**Schluss**

MapLibre ist die technisch richtige Antwort auf "drehbare Karte" - aber in
diesem Aufbau kein Austausch, sondern ein eigenes Vorhaben: 255 KB mehr auf
dem Bildschirm mit dem schlechtesten Netz, zwei CSP-Änderungen, und eine
Bundler-Integration, die erst zum Laufen gebracht werden muss.

Sollte die Karte einmal echte Interaktion im gedrehten Zustand brauchen -
oder Vektorkacheln, Neigung, Beschriftungen, die sich mitdrehen -, lohnt
sich dieser Aufwand. Für das Fährtelegen, wo die Karte ohnehin der eigenen
Position folgt, nicht.

*Überholt seit 2026-10-12:* Der Worker-Fehlschlag ist gelöst, der Aufwand
wurde betrieben - siehe den folgenden Abschnitt.

---

### Umstieg auf MapLibre GL (2026-10-12)

Die Gegenprobe oben endete mit "lohnt sich, sobald die Karte echte
Interaktion im gedrehten Zustand oder Vektorkacheln braucht". Beides war der
Fall: Beim Fährtelegen soll sich die Karte mitdrehen UND verschiebbar bleiben,
und der Filter-Dunkelmodus sah nur mäßig aus. Die Fährtenkarte läuft deshalb
seit diesem Tag vollständig auf MapLibre GL; Leaflet (und `leaflet.css`) ist
raus.

**Was sich ändert**

- Vektorkarte aus den Shortbread-Vektorkacheln der OpenStreetMap Foundation:
  gestochen scharf bei jeder Zoomstufe, beim Hineinzoomen kaum Nachladen.
- Zwei eigene Stile (hell/dunkel) statt Invertier-Filter - ein echter
  Dunkelstil, abgestimmt auf den App-Hintergrund.
- Drehung in Laufrichtung nativ per `bearing`. Ziehen und Zoomen bleiben in
  allen Ausrichtungen aktiv; das abgeschaltete Ziehen entfällt. Die Kompassnadel
  zeigt jetzt in jedem Modus nach Norden (sie drehte vorher fälschlich auch im
  Nord-Modus mit der Peilung).
- Eingebettete Karten (Hundeseite) nutzen *kooperative Gesten*: Ein Finger
  scrollt die Seite, die Karte verschiebt und zoomt man mit zwei Fingern. Im
  Vollbild der Aufzeichnung ist das aus. Die Hinweistexte sind übersetzt.
- Antippen einer Linie oder eines Punkts zeigt ein Popup (`Popup.setText`,
  nie `setHTML` - `html-senken.test.ts` verbietet es). Trefferfläche ±12 px.
- Maßstab in Metern unten links, daneben Zoomknöpfe. Die Namensnennung bleibt
  ausgeschrieben (Lizenzpflicht).
- Ohne WebGL2, oder wenn die Karte nicht erzeugt werden kann, steht ein ruhiger
  Hinweis in der Kartenfläche. Die Aufzeichnung selbst hängt nicht an der
  Karte und läuft weiter.

**Größe:** rund +250 KB gzip, aber nur auf Seiten mit Karte. Danach liegen
Worker, Schriften und Symbole im Service-Worker-Cache (cache-first für
`/karte/maplibre-`, `/karte/schriften/`, `/karte/symbole/`; wer Schriften oder
Symbole austauscht, erhöht `CACHE_NAME` in `public/sw.js`).

**Wie der Worker jetzt läuft.** Der Grund des alten Fehlschlags war die leere
Worker-Adresse: MapLibre leitet sie aus `import.meta.url` ab, und die ist unter
dem Bundler keine http-Adresse. Das Rezept, im Produktionsbau in Chromium und
iOS-Safari (Simulator) nachgewiesen:

1. `scripts/maplibre-worker.mjs` kopiert `maplibre-gl-worker.mjs` und
   `maplibre-gl-shared.mjs` aus `node_modules/maplibre-gl/dist` nach
   `public/karte/maplibre-<Version>/` (und löscht andere `maplibre-*`-Ordner).
   Die Dateien sind eingecheckt, es gibt keinen `prebuild`-Hook.
2. Vor dem ersten `new Map` ruft die Karte einmal je Seite
   `setWorkerUrl(location.origin + "/karte/maplibre-" + getVersion() + "/maplibre-gl-worker.mjs")`.
   Absolut und vom eigenen Ursprung: MapLibre startet ihn dann als
   Modul-Worker ohne Blob. Deshalb bleibt `worker-src 'self'`, ein `blob:` ist
   nicht nötig.
3. `src/lib/karte/karten-dateien.test.ts` scheitert, wenn die Kopien nicht zur
   installierten Version passen - nach einem Update von `maplibre-gl` also
   `npm run maplibre-worker` ausführen.

**CSP.** `connect-src` kennt `vector.openstreetmap.org` und
`server.arcgisonline.com` (MapLibre holt Kacheln per `fetch` im Worker, auch das
Esri-Luftbild; beide senden `access-control-allow-origin: *`).
`style-src 'unsafe-inline'` gilt jetzt wegen MapLibres Inline-Styles an
Markern, Popups und Canvas; `img-src https:` bleibt wegen der Avatare.

**Stile und Paletten.** `scripts/karten-stile.mjs` erzeugt
`public/karte/stil-hell.json` und `stil-dunkel.json` aus `@versatiles/style`
(nur Entwicklungsabhängigkeit; `npm run karten-stile`, `--pruefen` scheitert bei
veralteten Dateien und läuft im Test mit). Die Paletten sind eigene: Die fertigen
von VersaTiles - und damit die von Home Assistant - zeichnen Acker, Wiese und
Feldweg in fast demselben Hellbeige. In der Stadt ruhig, auf dem Übungsgelände
aber genau das, was man sehen will, verschwunden. Hier sind Acker, Wiese und
Wald klar getrennt und Feldwege sichtbar. Die Stile verweisen auf das TileJSON
der OSMF; wohin Kacheln gehen, ist damit eine Zeile im Skript.

**Schriften und Symbole** liefert Dogity selbst aus (`public/karte/schriften/`,
Noto Sans, OFL; `public/karte/symbole/`, CC0; Herkunft in
`public/karte/HERKUNFT.txt`). Kein weiterer Dienst sieht IP-Adressen, und
offline reicht der Cache.

**Aufbau im Code.** Die Komponente `track-map.tsx` bleibt dünn, die Logik liegt
testbar unter `src/lib/karte/`: `stil.ts` (Stilauswahl, Laden, absolute
Adressen, Luftbild-Stil), `spur-daten.ts` (Fährte als GeoJSON, Farben und
Texte), `spur-ebenen.ts` (Quellen und Ebenen), `peilung.ts` (Mindestabstand,
Glättung). Live-Takt: nur `setData` auf die betroffenen Quellen,
die Karte wird nie neu erzeugt. Nach jedem Stilwechsel (`style.load`) legt sie
ihre Quellen und Ebenen idempotent neu an, mit dem aktuellen Stand.

**Peilung unverändert:** Die Berechnung ist 1:1 die frühere: vom jüngsten
früheren Punkt, der mindestens 3 m entfernt liegt, zum neuesten; danach
exponentielle Glättung. Die frühere Konstante für ein Fenster von fünf Punkten
hatte nie eine Wirkung (die Rückwärtssuche überschrieb den Startwert sofort)
und ist entfallen.

**Zwei Ausrichtungen statt drei (2026-10-13):** Rückmeldung vom Handy: "Der
Knopf lässt sich nicht klicken." Er ließ sich klicken - nur änderte sich nichts
Sichtbares. Beim Legen zeigte auch "Nord + Pfeil" keinen Pfeil (den gab es nur
beim Ablaufen), "Nord ohne Pfeil" sah also genauso aus; und wer steht, hat
keine Laufrichtung, die Karte bleibt auch im Laufrichtungs-Modus nach Norden
ausgerichtet. Drei Tipps, dreimal dasselbe Bild. Jetzt:

- zwei Modi, `heading` ("Laufrichtung", Standard) und `north` ("Norden" -
  mit Richtungspfeil am Ende der Legung bzw. des laufenden Ablaufs, sobald
  eine Richtung bekannt ist),
- der Knopf trägt den aktuellen Modus als Beschriftung, wie der
  Ebenen-Umschalter daneben,
- wer ohne bekannte Richtung auf "Laufrichtung" schaltet, bekommt den Hinweis
  "Die Karte dreht sich, sobald du ein paar Schritte gehst."

---

## 2. Vollbild beim Aufzeichnen

Heute steckt die Karte mit `h-64` (256 px) in einer Karte auf der Hundeseite,
zwischen Kopfzeile, Zielen und Trainingsformular. Auf einem 375-px-Handy
bleibt davon wenig — und darunter drängeln sich Eingabefelder und Knöpfe.

**Vorschlag:** „Aufzeichnen" öffnet eine eigene Vollbildansicht.

- Karte über die volle Höhe, alles andere darüber gelegt.
- Große, mit dem Daumen erreichbare Knöpfe im unteren Drittel — dort, wo die
  Hand beim einhändigen Halten ohnehin ist. Die andere Hand hält die Leine.
- Deutlich über der Mindestgröße für Touch (das Projekt nutzt dafür bereits
  `coarse:min-h-11`).
- Verlassen nur bewusst: Ein versehentliches Zurück darf die laufende
  Aufzeichnung nicht abbrechen.

Der Bildschirm wird wachgehalten (`useWakeLock`). Wichtig dabei: Das System
nimmt die Sperre von sich aus zurück, sobald der Tab in den Hintergrund
gerät - etwa bei einem Anruf. Der Haken fordert sie deshalb beim
Sichtbarwerden erneut an, sonst schläft das Display mitten in der
Aufzeichnung ein.

**Beim Bauen aufgefallen:** Das Vollbild muss per Portal am `body` hängen,
nicht an seiner Stelle im Baum. Der Inhaltsbereich der App-Hülle trägt
`relative z-10` und bildet einen eigenen Stapelkontext - ein `z-50` darin
bleibt trotzdem unter der Kopfzeile (`z-30`) und der unteren Navigation
(`z-40`), weil beide Geschwister des Inhaltsbereichs sind und gegen dessen
`z-10` verglichen werden. Ohne Portal lag das Vollbild zwischen den beiden,
und der Abschluss-Knopf war verdeckt.

### Abgebrochene Aufzeichnung (2026-09-21)

Rückmeldung vom Legen: Beim Herausziehen des Handys aus der Tasche, um den
ersten Gegenstand zu markieren, war die Aufzeichnung weg. Welcher Weg es
genau war, ließ sich im Nachhinein nicht feststellen - die Aufzeichnung lebte
nur im Arbeitsspeicher der Seite, und mehrere Wege führten zum selben
Ergebnis:

| Weg | Warum er in der Tasche wahrscheinlich ist |
|---|---|
| „Legen beenden" berührt | Der Bildschirm bleibt absichtlich an (Wake Lock). Der Knopf war der größte, unten, volle Breite, ein Tipp genügte |
| Seite neu geladen | Wischen nach unten beim Herausziehen = „Ziehen zum Aktualisieren" |
| App vom System beendet | iOS beendet Web-Apps im Hintergrund, etwa nach versehentlichem Sperren |
| Weiterleitung zur Anmeldung | Die Glocke fragt jede Minute beim Server; lief dabei die Sitzung ab, ging es zur Anmeldeseite |
| Speichern abgelehnt | Nach einer Fehlermeldung des Servers wurden die Punkte verworfen |

Deshalb nicht ein einzelner Riegel, sondern:

- **Sicherung auf dem Gerät** (`lib/aufzeichnung-sicherung.ts`): Jeder
  Punkt geht sofort synchron in den localStorage. Gelöscht wird erst, wenn
  der Server die Aufzeichnung hat, sie in der Offline-Warteschlange liegt
  oder jemand sie ausdrücklich verwirft - und beim Abmelden, weil sie
  Standorte enthält. Nach einem Abbruch zeigt der Recorder „Unterbrochene
  Fährte" mit *Weiter aufzeichnen*, *So speichern* und *Verwerfen*. Die Id
  der Fährte wird beim Start vergeben und mitgesichert; ein zweiter
  Speicherversuch legt deshalb keine zweite Fährte an.
- **Hinweis in der App-Hülle** für Sicherungen, die gerade kein Recorder
  zeigt - eine vom System beendete App startet auf der Startseite, nicht
  auf der Hundeseite.
- **Beenden per Gedrückthalten** (`HalteKnopf`, 1 s mit Fortschritt). Ein
  Dialog hätte einen zweiten gezielten Tipp gekostet und erscheint dort,
  wo die nächste zufällige Berührung ihn bestätigt. Per Tastatur fragt
  stattdessen der Dialog.
- **Kein Ziehen zum Aktualisieren** im Vollbild
  (`overscroll-behavior: none`).
- **Abmeldung wartet**: Läuft die Sitzung während einer Aufzeichnung ab,
  leitet `api.ts` erst nach dem Beenden zur Anmeldung weiter.

Bewusst noch nicht gebaut: eine **Taschensperre**, die alle Knöpfe bis zu
einer Entsperrgeste abschaltet. Sie würde auch versehentliche Marker in der
Tasche verhindern, kostet aber bei jedem Gegenstand einen Schritt mehr -
genau den, den die Marker-Knöpfe eingespart haben. Erst entscheiden, wenn
versehentliche Marker tatsächlich auftreten.

---

## 3. Marker direkt setzen

Heute: ein Auswahlfeld für den Markertyp, daneben ein Knopf „Punkt setzen".
Das sind zwei Bedienschritte und ein kleines Ziel — mit Hund an der Leine,
im Stehen, auf dem Acker.

**Vorschlag:** je ein großer Knopf pro Markertyp, direkt auf der
Vollbildansicht. Ein Tipp = ein Marker an der aktuellen Position.

Die vier Typen gibt es schon, sie brauchen nur je einen Knopf mit Symbol.
Das Textfeld für eine Beschriftung entfällt im Vollbild — nachträgliches
Benennen ist in der Übersicht möglich, unterwegs stört es.

---

## 4. Start- und Endzeit

Die Übersicht zeigt heute `Gelegt 14:32 · Dauer 12:40`. Die Endzeit wird in
`trackTimes()` bereits berechnet und dann zugunsten der Dauer verworfen.

**Vorschlag:** `Gelegt 14:32–14:45 · 12:40`. Eine Zeile Anzeige, keine
Datenbankänderung.

Warum das fachlich zählt: Für das Fährtenalter ist der Zeitpunkt maßgeblich,
an dem das Legen **endet** — von da an altert der letzte Abschnitt. Bei einer
Fährte über 20 Minuten ist der Unterschied zwischen Anfang und Ende
erheblich, und das Alter ist die wichtigste Größe für die Schwierigkeit.

Eine Einschränkung, die man kennen sollte: Beide Zeiten leiten sich aus dem
ersten und letzten automatischen Trackpunkt ab. Wer die Aufzeichnung nach dem
Legen weiterlaufen lässt, verschiebt damit die Endzeit. Solange
„Aufzeichnung beenden" und „Legen beendet" dasselbe sind, stimmt es — das
Vollbild sollte deshalb einen klaren Abschluss haben, keinen beiläufigen.

---

## Reihenfolge

1. **Endzeit anzeigen** — eine Zeile, sofort erledigt.
2. **Vollbildansicht** mit großer Karte und Marker-Knöpfen — das Hauptstück.
3. **`heading` als Standard** samt Richtungsglättung bei langsamem Gehen —
   sinnvollerweise im Vollbild, wo die Karte groß genug ist, dass die
   Drehung überhaupt etwas bringt.

Punkt 1 lässt sich vorab ausliefern, 2 und 3 gehören zusammen.

---

## Entschieden (2026-09-03, Auftraggeber)

1. **Bildschirm wird wachgehalten** während der Aufzeichnung. Zuverlässigkeit
   vor Akku - eine abgebrochene Fährte ist verloren, ein leerer Akku nicht.
   Umsetzung über die Wake-Lock-API, mit Freigabe beim Verlassen der Ansicht.
2. **Vollbild gilt für beides** - Legen und Suchen. Auch wenn beim Suchen
   der Hund führt: Wer doch aufs Display schaut, soll dasselbe sehen, und
   zwei getrennte Ansichten wären zwei Stellen zum Pflegen.
3. Die Ausrichtung wird **pro Nutzer gemerkt** (`UserPreferences`).

## Filter: Legen und Ablaufen (2026-10-31)

Das Legen filtert streng (8 m, bis 20 m gelockert, Kalman-Glättung), der
Ablauf läuft bewusst mit den Standardwerten (25 m, ohne Glättung), bis ein
Feldtest anderes zeigt: strengere Filter könnten bei schlechtem Empfang leere
Läufe ergeben. Beide Profile stehen mit den Farbgrenzen der Genauigkeitsanzeige
in `frontend/src/lib/gps-profil.ts`.

Die Glättung rechnet seit 2026-12-22 mit 2 m Bewegung je Sekunde und dem
echten Abstand der Messungen (vorher fest 0,5 m je Messung): Die gelegte Linie
hinkte beim Gehen rund 10 m hinterher (±5 m Genauigkeit) und schnitt Winkel ab,
nach einer Lücke noch viel länger. Nachgerechnet sind es jetzt etwa 2 m; ein
Feldtest steht aus.

## Fährtenform zum Nachlegen (2026-12-23)

Vor dem Legen schlägt „Form auf der Karte vorschlagen“ eine Fährte vor: passend zum gewählten Leitfaden, ohne Leitfaden
eine kurze mit einem Winkel. Man zieht und dreht sie auf der Karte (`schema-platzieren.tsx`, auch fürs
[Laufschema](LAUFSCHEMA.md)), geht zum Start und legt daran entlang. Abgelaufen wird danach wie jede andere Fährte.

- **Regeln** (`lib/faehrten-form.ts`): Schenkel, Winkel und Gegenstände nach dem Leitfaden der Stufe, dazu die Abstände
  aus der FCI-Prüfungsordnung 2025 (S. 36–37 und 69–70), etwa Gegenstände nicht in der Nähe eines Winkels, spitze Winkel
  bei IFH und der Halbkreis bei IFH 3. Schenkel kreuzen sich nie. Verleitungen gehören nicht dazu, die legt jemand anderes.
- **Beim Legen** liegt die Form gestrichelt unter der gelegten Linie, darüber steht, in wie vielen Schritten der nächste
  Winkel oder Gegenstand kommt. Gegenstände markiert man wie immer selbst: Gewertet wird, was wirklich liegt.
- **Gespeichert** wird nur die gelegte Fährte. Die Form (Stufe, Startwert, Schrittlänge, Platz) steht während des Legens
  in der Sicherung auf dem Gerät, damit sie ein Neuladen übersteht, und geht nicht an den Server.
- Nicht für Trail und Schweißfährte.
