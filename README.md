# Dogity
## Die digitale Plattform für modernen Hundesport

Version: siehe `frontend/src/lib/versionshinweise.ts` (die Neuerungen-Seite der App)

---

# Vision

Dogity ist eine moderne, mobile-first Plattform für Hundesportler,
Trainer, Vereine und Prüfungsorganisationen im deutschsprachigen Raum.

Der Kern: Dogity begleitet das Training selbst und bringt Mensch und Hund bis
zum Prüfungstag. Aus dem Termin wird ein Wochenplan nach der Prüfungsordnung,
[„Training starten“](docs/GEFUEHRTES_TRAINING.md) sagt, was heute dran ist, und
führt durch, das [Laufschema mit Ansage](docs/LAUFSCHEMA.md) läuft auf dem Platz mit.

Die Plattform verbindet:

- Trainingstagebuch
- Prüfungsordnungen
- Trainingsplanung
- Vereinsverwaltung
- Trainerkommunikation
- Gruppenorganisation
- Fortschrittsanalyse
- GPS-basierte Fährtenverwaltung

zu einer zentralen Anwendung.

Das Ziel ist eine digitale Infrastruktur für den Hundesport,
vergleichbar mit Strava für Ausdauersport oder Garmin Connect für Training.

---

# Zielgruppe

## Primär

Hundesportler:

- Gebrauchshundesport
- Begleithundeprüfung
- IBGH
- IGP
- Fährte
- Unterordnung
- weitere VDH/SWHV Sparten

## Sekundär

Trainer:

- Trainingsgruppen
- Mitgliederverwaltung
- Trainingsplanung
- Feedback

## Tertiär

Vereine:

- Mitglieder
- Termine
- Prüfungen
- Organisation

---

# Grundprinzipien

## Mobile First

Die Anwendung wird hauptsächlich auf dem Hundeplatz verwendet.

Daher:

- schnelle Bedienung
- große Touchflächen
- Offlinefähigkeit
- minimale Dateneingabe

---

## Modularität

Jede Hundesparte ist ein eigenes Modul.

Beispiele:

- BH
- IBGH
- IGP
- Fährte
- Agility
- Obedience

Neue Module dürfen keine Änderungen am Kernsystem benötigen.

---

## Datengetriebene Architektur

Prüfungsordnungen, Übungen und Trainingspläne sind Daten.

Keine hartcodierten Abläufe.

---

## Community First

Der Hundesport lebt von:

- Vereinen
- Trainern
- Gruppen
- gemeinsamer Entwicklung

Die Plattform unterstützt diese Strukturen.

---

# Langfristiges Ziel

Dogity soll die zentrale Plattform für Hundesport im deutschsprachigen Raum werden.

Mögliche spätere Funktionen:

- Vereine nutzen die Plattform organisatorisch
- Trainer verwalten Trainingsgruppen
- Prüfungen werden digital dokumentiert
- Nutzer verfolgen komplette Hundebiografien
- Trainingsdaten ermöglichen intelligente Empfehlungen

---

# Entwicklungsphilosophie

Die Anwendung wird entwickelt wie ein professionelles SaaS-Produkt:

- klare Architektur
- automatisierte Tests
- Dokumentation
- sichere Erweiterbarkeit
- niedrige Betriebskosten

Die Prüfungen laufen in GitHub Actions (`.github/workflows/ci.yml`, siehe
[TECH_STACK.md](TECH_STACK.md) "CI/CD"); das Deployment bleibt manuell und
zweistufig (Test, dann Prod), siehe [deploy/README.md](deploy/README.md).

---

# Quickstart (lokale Entwicklung, ohne Docker)

Voraussetzungen: .NET 10 SDK, Node.js LTS, PostgreSQL 17 (lokal installiert,
siehe [DEPLOYMENT.md](DEPLOYMENT.md) "Lokal ohne Docker").

## 1. Datenbank

```bash
# Einmalig: App-Rolle und Dev-Datenbank anlegen. Eigenes Passwort wählen
# und in der (gitignored) backend/src/Dogity.Api/appsettings.Development.json
# unter ConnectionStrings:Default eintragen - NICHT hier oder anderswo im
# Repo im Klartext speichern.
psql -U postgres -c "CREATE ROLE dogity LOGIN PASSWORD '<eigenes-passwort>';"
psql -U postgres -c "CREATE DATABASE dogity_dev OWNER dogity;"
```

## 2. Backend

```bash
cd backend
dotnet tool install --global dotnet-ef   # einmalig
dotnet ef database update --project src/Dogity.Infrastructure --startup-project src/Dogity.Api
cd src/Dogity.Api
dotnet run   # läuft auf http://localhost:5080, Swagger unter /swagger
```

Migrationen und Stammdaten (Rollen, Sportarten-Katalog) werden beim Start
in der Development-Umgebung automatisch angewendet/eingespielt.

Dazu kommen in Development Demo-Konten (Passwort `Demo1234!`) samt Szenarien für
alle Funktionen: siehe [docs/DEMO_DATEN.md](docs/DEMO_DATEN.md).

## 3. Frontend

```bash
cd frontend
cp .env.local.example .env.local   # einmalig - zeigt auf das lokale Backend
npm install
npm run dev   # läuft auf http://localhost:3000
```

Login/Registrierung unter `/login` bzw. `/register`, danach Dashboard,
Hunde-Verwaltung und Sportarten-Katalog unter `/dashboard`, `/dogs`, `/sports`.

> **Wichtig - Backend und Frontend immer mit demselben Schema starten.**
> Es gibt zwei gültige Kombinationen, niemals mischen:
> - **HTTP (Standard/einfachster Fall):** Backend `dotnet run` (Profil `http`,
>   Port `5080`) + Frontend `npm run dev` (Port `3000`).
> - **HTTPS (siehe Abschnitt 4, z.B. für GPS-Tests):** Backend
>   `dotnet run --launch-profile https` (Port `7297`+`5080`) + Frontend
>   `npm run dev:https` (Port `3000`).
>
> Grund: Ruft man die Seite einmal über `https://localhost:3000` auf, merkt
> sich der Browser das per HSTS für den **Host** `localhost` - unabhängig vom
> Port - und erzwingt bei jedem späteren Aufruf HTTPS, auch wenn nur noch
> ein HTTP-Dev-Server läuft. Folge: `SSL_ERROR_RX_RECORD_TOO_LONG` beim
> Frontend, dazu (weil `lib/api.ts` bei `https:` automatisch Port `7297`
> ansteuert) ein wie CORS aussehender Fehler, falls der Backend-https-Profil
> nicht mitläuft. Abhilfe falls es doch passiert: im Browser die Site-Daten
> für `localhost` löschen (Cookies/Site-Settings, nicht nur Cache) und danach
> konsequent nur eine der beiden Kombinationen oben verwenden.

## 4. Von einem anderen Gerät im selben Netzwerk testen (z.B. Smartphone)

Backend (`launchSettings.json`, Profil `http`) bindet bereits an `0.0.0.0:5080`
und ist damit im LAN erreichbar; CORS ist in Development bewusst permissiv
(siehe `Program.cs`). Lediglich `NEXT_PUBLIC_API_URL` in `frontend/.env.local`
nicht auf eine feste, abweichende Adresse setzen - bleibt sie leer oder auf
`localhost`, ermittelt das Frontend die Backend-Adresse automatisch passend
zum aufgerufenen Host (siehe `lib/api.ts`). `next.config.ts` enthält außerdem
`allowedDevOrigins` (LAN-Subnetz) - ohne das blockt Next.js 15+ standardmäßig
Cross-Origin-Zugriffe auf Dev-Server-Assets, die Seite lädt zwar, React
hydratisiert aber nie (Formulare lösen dann nur einen Browser-Reload aus).

```bash
# Rechner-IP im lokalen Netz ermitteln (Windows):
ipconfig   # IPv4-Adresse, z.B. 192.168.1.50

# Frontend mit Netzwerkzugriff starten (statt "npm run dev"):
npm run dev -- -H 0.0.0.0
```

Auf dem Smartphone (im selben WLAN) `http://<Rechner-IP>:3000` aufrufen.

### GPS/Fährtenaufzeichnung vom iPhone testen: HTTPS nötig

iOS Safari erlaubt `navigator.geolocation` nur in einem Secure Context
(HTTPS), außerhalb von `localhost` ohne Ausnahme - ohne HTTPS verweigert es
den Zugriff sofort, **ohne den Systemdialog überhaupt anzuzeigen** (wirkt wie
"keine Berechtigung", obwohl nie gefragt wurde). Einmaliges Setup über
[mkcert](https://github.com/FiloSottile/mkcert) (kostenlos, komplett lokal):

```bash
brew install mkcert
mkcert -install                       # installiert die lokale CA im macOS-Schlüsselbund
mkdir -p certs && cd certs
mkcert -cert-file lan-cert.pem -key-file lan-key.pem <Rechner-IP> localhost 127.0.0.1 ::1
```

Backend: `appsettings.Development.json` um einen `Kestrel:Certificates:Default`-
Block mit `Path`/`KeyPath` auf die beiden Dateien ergänzen, dann mit dem
`https`-Profil starten: `dotnet run --launch-profile https` (Port `7297`).

Frontend: `npm run dev:https` statt `npm run dev` (nutzt
`--experimental-https-key`/`-cert` mit denselben Dateien, Port bleibt `3000`).

Auf dem iPhone einmalig der lokalen CA vertrauen (`certs/mkcert-rootCA.pem`,
Kopie von `$(mkcert -CAROOT)/rootCA.pem`): per AirDrop aufs iPhone schicken →
Profil installieren (**Einstellungen → Allgemein → VPN & Geräteverwaltung**)
→ **Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen** →
Schalter für die mkcert-CA aktivieren. Danach `https://<Rechner-IP>:3000`
aufrufen (Schema **explizit** eintippen, sonst kann der Browser auf eine
vorher besuchte `http://`-Adresse zurückfallen).

Das Zertifikat ist an die aktuelle LAN-IP gebunden - vergibt der Router per
DHCP eine andere Adresse, muss es mit der neuen IP neu erzeugt werden
(`certs/` ist gitignored, da `lan-key.pem` ein privater Schlüssel ist).

### Offline-Verhalten testen

**Aktueller Stand: teilweise offline-fähig, nicht vollständig.** Es gibt zwei
unabhängige Bausteine:

- **App-Shell/Navigation** (`public/sw.js`): cached die Build-Assets und
  liefert bei Verbindungsverlust eine Fallback-Seite (`/offline`) statt eines
  Browser-Fehlers. Bereits geladene Seiteninhalte bleiben sichtbar, solange
  der Tab offen bleibt; ein erneuter Seitenaufruf ohne Verbindung zeigt aber
  nur die Offline-Seite, da API-Antworten **bewusst nicht** gecacht werden
  (siehe Kommentar in `sw.js`).
- **Schreib-Warteschlange** (`lib/offline-queue.ts`, IndexedDB): puffert
  Schreibvorgänge offline und synchronisiert automatisch beim Reconnect
  (`offline-sync-listener.tsx`). Das ist aktuell **nur für zwei Funktionen
  verdrahtet**: Trainingstagebuch-Einträge (`POST /api/trainings`,
  `components/dogs/eintragen-sheet.tsx`) und GPS-Aufzeichnungen (Fährte/Spaziergang/Lauf,
  `components/tracking/*`). Eingereiht wird auch bei 502/503 (Server startet
  bei einem Update kurz neu, `istVoruebergehendUnerreichbar` in `lib/api.ts`);
  der Listener gleicht dann alle 30 Sekunden und beim Zurückkehren in die App
  ab, solange etwas in der Warteschlange liegt. 500 und 504 gehören bewusst
  nicht dazu - dort kann der Server den Eintrag schon verarbeitet haben.

**Nicht offline-fähig** sind alle anderen Schreibvorgänge - sie schlagen
ohne Verbindung mit einer Fehlermeldung fehl, statt zu queuen: Ziele/
Trainingsplan anlegen/bearbeiten, Hund-Mitbesitzer verwalten, Vereins-/
Gruppenbeitritt und -freigabe, Profil bearbeiten, Admin-Aktionen. Wer eine
dieser Funktionen ebenfalls offline-fest braucht, muss sie analog zu
`eintragen-sheet.tsx` über `enqueueRequest` an dieselbe Warteschlange
anschließen.

Der Service Worker (`public/sw.js`) registriert sich in Dev und Production
gleichermaßen (siehe Kommentar dort) - Navigation übersteht Verbindungsverlust
in beiden Modi (Fallback auf `/offline`), ebenso die IndexedDB-Schreib-
warteschlange (`lib/offline-queue.ts`) für offline erfasste Trainings/Fährten.
Ein Unterschied bleibt bewusst bestehen: `npm run dev`/`dev:https` hält für
Hot-Reload eine WebSocket-Verbindung zum Dev-Server offen und versucht bei
Verbindungsverlust ständig neu zu verbinden - das kann sich wie ein
hängender Reload anfühlen, ist aber reines Dev-Tooling-Rauschen und hat mit
der eigentlichen Offline-Fähigkeit der App nichts zu tun. Außerdem cacht der
Service Worker im Dev-Modus die `/_next/`-Build-Assets bewusst nicht (dort
nicht inhaltsbasiert-stabil wie im Production-Build - cache-first würde
veraltete Chunks ausliefern und Hot Reload kaputt machen).

Für einen Test, der dem späteren echten Deployment am nächsten kommt (kein
Dev-Tooling-Rauschen, vollständig gecachte App-Shell inkl. `/_next/`-Assets):

```bash
cd frontend
npm run build
npm run start:https   # HTTPS-Server für den Produktions-Build, Port 3000
```

`start:https` ist ein kleiner Custom-Server (`server.mjs`), da `next start`
anders als `next dev` kein `--experimental-https` kennt; nutzt dieselben
mkcert-Zertifikate wie `dev:https`. In beiden Fällen (Dev wie Production)
gilt: Seite einmal regulär online aufrufen, damit der Service Worker etwas
zum Ausliefern hat, erst danach die Verbindung trennen (WLAN aus/Flugmodus)
und testen - ein komplett kalter Start ganz ohne vorherigen Online-Besuch
scheitert in beiden Modi.

## 5. Besonderheiten auf macOS (Homebrew)

- **PostgreSQL@17 startet ggf. nicht** mit `FATAL: postmaster became
  multithreaded during startup`, wenn `LC_ALL`/`LANG` nicht gesetzt sind.
  Workaround: [`scripts/db-start.sh`](scripts/db-start.sh) /
  [`scripts/db-stop.sh`](scripts/db-stop.sh) verwenden (setzt `LC_ALL`
  nur für den Postgres-Prozess, ohne die Shell-Konfiguration global zu
  ändern). `brew services start` funktioniert zudem nicht, falls
  `~/Library/LaunchAgents` nicht für den eigenen Nutzer beschreibbar ist
  (root-owned auf manchen Systemen) - die Skripte starten Postgres daher
  direkt über `pg_ctl`, ohne launchd.
- **Zwei .NET-Kniffe sind seit dem Wechsel auf `net10.0` entfallen** (2026-09-09):
  Solange das Backend `net9.0` anvisierte, `brew install dotnet` aber nur die
  neueste Major-Version liefert, brauchte es ein zusätzliches `dotnet@9`, einen
  vorangestellten `PATH` und ein gesetztes `DOTNET_ROOT` für `dotnet ef`.
  Beides ist hinfällig: Zielframework und installiertes SDK sind jetzt dieselbe
  Version, `dotnet build`/`run`/`ef` funktionieren ohne Vorbereitung. Falls in
  einer alten Shell-Konfiguration noch `PATH`- oder `DOTNET_ROOT`-Einträge auf
  `dotnet@9` zeigen, gehören die entfernt - sie zwingen die Befehle sonst
  weiterhin auf ein SDK, das das Zielframework gar nicht mehr kennt.
  Betrifft auch `dotnet run`/`dotnet build`, wenn diese über den global
  installierten `dotnet`-Befehl (statt direkt `/opt/homebrew/opt/dotnet@9/bin/dotnet`)
  aufgerufen werden.
