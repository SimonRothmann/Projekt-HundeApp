# Betrieb der VPS

Was von selbst läuft, was von Hand bleibt, und woran man merkt, dass etwas
klemmt. Die Sicherung der Datenbank hat eine eigene Seite:
[BACKUP.md](BACKUP.md).

## Läuft automatisch

| Wann | Was | Nachsehen |
|---|---|---|
| täglich, früh | `unattended-upgrades` spielt Sicherheits- **und** Fehlerkorrektur-Updates ein | `systemctl status unattended-upgrades` |
| 03:00 täglich | Sicherung der Prod-Datenbank nach R2 | `cat /var/backups/dogity/LETZTER_LAUF` |
| 04:30, nur wenn nötig | Neustart, falls ein Kernel-Update darauf wartet | `uptime`, `uname -r` |
| 04:00 sonntags | Build-Cache auf 20 GB beschneiden, verwaiste Images entfernen | `docker system df` |
| alle 30 min | Erreichbarkeit von dogity.net und api.dogity.net (GitHub Actions, Mail bei Ausfall) | Reiter Actions im Repo |
| laufend | Livepatch schließt Kernel-Lücken ohne Neustart (Ubuntu Pro, seit 2026-09-09) | `canonical-livepatch status` |

Die Konfiguration für Updates und Neustart steht in
`/etc/apt/apt.conf.d/52unattended-upgrades-lokal` - eine eigene Datei, damit
ein Paket-Update die Ubuntu-Vorgabe in `50unattended-upgrades` überschreiben
darf, ohne diese Einstellungen mitzunehmen.

## Bleibt von Hand: die Monatsrunde

Zwei Dinge werden bewusst nicht automatisiert, weil beide laufende Container
neu starten. Das gehört an einen Zeitpunkt, den man sich aussucht.

**1. Docker-Engine.** Ein Update startet den Daemon neu und damit alles:

```bash
ssh dogity 'sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin'
```

**Ein geänderter `deploy/caddy/Caddyfile` braucht keinen Handgriff mehr.**
Beide Deploy-Skripte rufen gleich nach dem `git`-Abgleich - vor jedem
Container-Neustart - `scripts/caddy-neu-laden.sh` auf: Caddy prüft die neue
Datei und tauscht sie ohne Unterbrechung aus; ist sie fehlerhaft, läuft er mit
der alten weiter und der Deploy bricht ab, bevor etwas neu startet. Zuerst,
damit die Wartungsseite für die Neustart-Sekunden schon beim selben Deploy
greift (bis 2026-11-12 lief das Neuladen am Ende). Das geht, weil der Ordner `deploy/caddy` eingebunden ist und
nicht die einzelne Datei - die hinge nach `git pull` an der alten Fassung.
Achtung: Der Caddyfile gilt für alle vier Domains, schon der Test-Deploy
bringt eine Änderung also auch auf Prod.

Von Hand, etwa nach einer Änderung direkt auf dem Server:

```bash
ssh dogity '/opt/dogity/scripts/caddy-neu-laden.sh'
```

**2. Postgres und Caddy nachziehen.** Die beiden fasst kein Deploy an - sie
sind fertige Images, und `docker compose up` benutzt ein lokal vorhandenes
Image ohne Rückfrage. Erst nach einer frischen Sicherung:

```bash
ssh dogity 'cd /opt/dogity && docker compose pull postgres caddy && docker compose up -d postgres caddy'
```

⚠️ **Das Tag muss auf `postgres:17` stehen bleiben.** 17.10 → 17.11 ist ein
Fehlerkorrektur-Update, das Datenverzeichnis bleibt lesbar. Ein Sprung auf
`postgres:18` macht das Volume unbrauchbar und verlangt Dump und Restore.

Danach kurz nachsehen, dass alles wieder oben ist:

```bash
ssh dogity 'cd /opt/dogity && docker compose ps && curl -sS -o /dev/null -w "prod: HTTP %{http_code}\n" https://dogity.net/'
```

## Basis-Images der Anwendung

`deploy-test.sh` baut mit `--pull`, `deploy-prod.sh` bewusst ohne. Damit
taucht ein neues .NET-, Node- oder Debian-Image immer zuerst auf Test auf
und wandert erst beim Promote nach Prod - dieselbe Zwei-Stufen-Logik wie
beim Anwendungscode.

Ohne `--pull` löst BuildKit `FROM …:9.0` beliebig lange gegen den lokalen
Cache auf. Die Laufzeitumgebung altert dann still, während der eigene Code
bei jedem Deploy frisch ist.

## Wenn etwas klemmt

**Läuft die Sicherung?**

```bash
ssh dogity 'cat /var/backups/dogity/LETZTER_LAUF; systemctl list-timers dogity-backup.timer --no-pager'
```

**Wächst die Platte?**

```bash
ssh dogity 'df -h /; docker system df'
```

Der Build-Cache ist mit Abstand der größte Posten - er war am 2026-09-09 auf
47 GB gewachsen, bei 58 GB Gesamtbelegung. Deshalb der wöchentliche Timer.

**Nach jedem Deploy: blockiert die CSP etwas?**

Die Content-Security-Policy ist seit 2026-09-09 durchsetzend, nicht mehr nur
meldend. Verstöße gehen weiterhin an `/csp-report` und landen im
Frontend-Log - aber ein Deploy erzeugt den Container neu und wirft sie weg.
Der Blick lohnt sich also in den Tagen NACH einem Deploy, nicht davor:

```bash
ssh dogity 'cd /opt/dogity && docker compose logs frontend-prod | grep CSP-Report | head -20'
```

Leer ist der Normalfall. Etwas gefunden heißt: der Browser hat eine
Ressource blockiert, die die Seite braucht - dann gehört die Regel in
`next.config.ts` angepasst und neu ausgerollt.

**Wo die Anmelde-Schlüssel liegen**

Die Anmeldung läuft über zwei Cookies, die die API setzt (`AnmeldeCookies`, ohne
Domain-Attribut, also je Host getrennt; Secure immer außer in Development):

| Cookie | Inhalt | Attribute |
| --- | --- | --- |
| `dogity_at` | Access-Token (JWT) | HttpOnly, SameSite=Lax, Path=/, Laufzeit wie das JWT |
| `dogity_rt` | Refresh-Token | HttpOnly, SameSite=Strict, Path=/api/auth, Laufzeit wie der Refresh-Token |

Der Antwort-Rumpf von Anmeldung, Registrierung, Gastzugang und Erneuerung enthält
keine Schlüssel, nur die Nutzerdaten und `accessExpiresAt` (fürs Vorab-Erneuern
im Frontend). Das Frontend schickt jeden Aufruf mit `credentials: "include"` und
dem Kopf `X-Dogity: 1`; ändernde Anfragen mit Cookie und ohne diesen Kopf (und
ohne Authorization-Kopf) beantwortet die API mit 403. Ein Authorization-Kopf
bleibt erlaubt. Im localStorage stehen nur noch `dogity_user` und die Ablaufzeit.

Übergang: Sitzungen aus der Zeit davor (`dogity_refresh` im localStorage) werden
bei der ersten Anfrage übernommen - `refresh` nimmt den Token einmal im Rumpf an,
setzt die Cookies, das Frontend löscht die alten Schlüssel. Dieser Weg kann nach
einigen Wochen entfallen (TODO.md).

**Abmeldungen nachvollziehen**

Seit Fassung 0.49 schreibt das Backend jede Anmeldung und jede abgelehnte
Sitzungserneuerung mit festem Präfix `Sitzung:`, Grund und Konto-Id ins Log
(nie Token, Hash oder E-Mail; Erneuerungen, die klappen, stehen nicht drin).
Mit `-t` ergänzt Docker den Zeitpunkt je Zeile, der Logger selbst schreibt keinen:

```bash
ssh dogity 'docker logs -t dogity-backend-prod-1 2>&1 | grep "Sitzung:"'
```

Gründe: `unbekannter Token`, `abgelaufen`, `abgemeldet (widerrufen ohne
Nachfolger)`, `Wiederverwendung – alle Sitzungen widerrufen` (Warnung: Der
Token war schon benutzt, alle Sitzungen des Kontos enden), `verlorene Antwort
toleriert` (kein Fehler, die Sitzung läuft weiter) und `Konto gesperrt/gelöscht`.
Die Container-Logs beginnen mit jedem Deploy neu und reichen höchstens
30 MB zurück - wer eine Abmeldung klären will, schaut vor dem nächsten Deploy
nach.

**Abgelehnte Anfragen der Drossel (429)**

Seit Fassung 1.0 schreibt das Backend jede von der Drossel abgelehnte Anfrage
mit festem Präfix `Drossel:`, Methode und Route-Muster ins Log (nie IP, Pfad mit
Einladungscode, Query-String oder Token). So lässt sich sehen, ob echte
Nutzer:innen im Vereinsheim-WLAN getroffen werden:

```bash
ssh dogity 'docker logs -t dogity-backend-prod-1 2>&1 | grep "Drossel:"'
```

Die Anmeldung hat zwei Grenzen: 30 Versuche je Minute und IP-Adresse (viele hinter
einem Vereins-WLAN) und 10 je Minute und E-Mail-Adresse (schützt das einzelne Konto).
Die zweite steht im Log als `Drossel: POST api/auth/login abgelehnt (je E-Mail-Adresse)`,
nie mit der Adresse. Registrieren, „Passwort vergessen“ und „Passwort zurücksetzen“
bleiben bei 10 je Minute und IP.

**Aufräumen nach den Aufbewahrungsfristen**

Jede Nacht um 03:30 Uhr Vereinszeit entfernt das Backend gelöschte Fährten (samt
Punkten und Abläufen) 30 Tage nach dem Löschen und Benachrichtigungen 90 Tage nach
dem Anlegen endgültig. Das Ergebnis steht mit festem Präfix `Aufräumen:` im Log
(auch bei 0); einen Lauf beim Start gibt es nicht:

```bash
ssh dogity 'docker logs -t dogity-backend-prod-1 2>&1 | grep "Aufräumen:"'
```

**Stehen Updates an, die niemand einspielt?**

```bash
ssh dogity 'apt list --upgradable 2>/dev/null | tail -n +2 | wc -l; test -f /var/run/reboot-required && cat /var/run/reboot-required || echo "kein Neustart nötig"'
```

## Einrichtung des Cache-Timers

Einmalig, nach dem ersten Deploy dieser Dateien:

```bash
ssh dogity 'sudo cp /opt/dogity/deploy/systemd/dogity-build-cache.* /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now dogity-build-cache.timer'
```

Der Cache wird dabei nicht sofort beschnitten - der Timer läuft erst am
Sonntag. Einmal von Hand anstoßen:

```bash
ssh dogity 'sudo systemctl start dogity-build-cache.service && docker system df'
```

## Grundeinrichtung der Maschine

Einmalig gesetzt, hier festgehalten, damit ein neu aufgesetzter Server
denselben Stand bekommt.

**Ubuntu Pro** (kostenlose Privatlizenz, bis zu fünf Rechner):

```bash
sudo pro attach <token>
```

Aktiviert `esm-apps`, `esm-infra` und `livepatch`. Nachkonfigurieren ist
nichts nötig - `unattended-upgrades` hat die beiden ESM-Herkünfte in seiner
Liste erlaubter Quellen ohnehin stehen (Ubuntu-Vorgabe), sie waren bis dahin
nur leer. `esm-apps` wirkt sofort und deckt `universe` ab, das regulär keine
zugesicherten Sicherheitsupdates bekommt (betrifft hier z.B. rclone).
`esm-infra` wird erst 2029 relevant, wenn der Standardsupport für 24.04
endet.

**Journal deckeln.** Ohne Vorgabe nimmt journald bis zu 10 % der Platte,
hier also rund 19 GB. Als eigene Datei, damit ein Paket-Update die
Ubuntu-Vorgabe ersetzen darf, ohne diese Einstellung mitzunehmen:

```bash
sudo install -d /etc/systemd/journald.conf.d
printf "[Journal]\nSystemMaxUse=500M\n" | sudo tee /etc/systemd/journald.conf.d/50-dogity.conf
sudo systemctl restart systemd-journald
```

**Swap.** Die Maschine hat 11 GB RAM und lief ohne Swap. Im Normalbetrieb
reicht das, aber der Next-Build ist der speicherhungrigste Schritt (siehe
deploy/README.md), und ohne Swap gibt es bei einer Spitze keinen Puffer -
der OOM-Killer sucht sich dann ein Opfer, und das kann Postgres sein.
2 GB als Versicherung:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab
```

Dazu `vm.swappiness=10` in `/etc/sysctl.d/99-dogity-swap.conf`: mit der
Vorgabe 60 lagert der Kernel auch ohne Not aus, was bei einer Datenbank
unnötig Tempo kostet. 10 heißt: Swap erst, wenn es eng wird - genau der
Zweck hier.

## E-Mail und Push aktivieren

Beides ist im Code fertig und wird allein über die `.env` auf dem Server
eingeschaltet - ohne Codewechsel. Solange nichts eingetragen ist, passiert
nichts Neues: Mails werden nur protokolliert, Push ist aus, die Glocke in der
App bleibt der einzige Weg.

Per Mail kommt nur Wichtiges: die Willkommensmail, die Mail zum Zurücksetzen
des Passworts, Einladungen (Verein, Gruppe, Mit-Trainer:in, Mitbesitz eines
Hundes) und die Entscheidung über eine Beitrittsanfrage (Verein, Gruppe). Alles
andere bleibt Glocke und Push. Wichtiges per Mail lässt sich je Person unter
Profil → Funktionen abschalten; Willkommens- und Passwort-Mail nicht.

**Abmelden ohne Anmeldung (seit 2026-10-16):** Bei der Registrierung wählt die
Person, ob sie diese Mails will (Häkchen, vorausgewählt). Jede Benachrichtigungs-
und die Willkommensmail enthält einen Abmelde-Link (`/email-abmelden?t=…`), der
ohne Anmeldung `EmailNotifications = false` setzt; die Passwort- und die Testmail
enthalten keinen. Das Token im Link ist eine DataProtection-Nutzlast - die
Schlüssel liegen im Volume `*-dp-keys`; gehen sie verloren, werden alte
Abmelde-Links ungültig (die Person stellt es dann unter Profil → Funktionen ein).

Bewusst **ohne** die Kopfzeilen `List-Unsubscribe`/`List-Unsubscribe-Post`
(RFC 8058, „Abbestellen“ im Mailprogramm): Mit ihnen sortierte Gmail die
Willkommensmail unter „Werbung“ (Test, 2026-10-16). Sie kennzeichnen Massen-
und Werbemail; für Mails zum eigenen Konto verlangt sie niemand. Sollte Dogity
je einen Newsletter verschicken, gehören sie dort hinein.

### E-Mail über den eigenen Versandserver

Entschieden 2026-10-15: kein Versanddienst, sondern ein eigener, reiner
Versandserver - kostenlos, Standort Deutschland (Contabo), kein
Auftragsverarbeiter für Mails. Brevo wurde verworfen. Ausweg, falls die
Zustellung trotz allem schlecht bleibt: ein externer SMTP-Relay (etwa
Lettermint, NL, 300 Mails/Monat frei) - nur `.env`, kein Code.

**Aufbau:** Container `mail` (`deploy/mail`: Postfix + OpenDKIM auf Alpine).
Er nimmt Mails NUR aus dem Compose-Netz an (kein veröffentlichter Port), nur
mit Absender `@dogity.net`, verschickt nur über IPv4 und signiert jede Mail
mit DKIM. Warteschlange und DKIM-Schlüssel liegen in den Volumes `mail-spool`
und `mail-dkim`. Das Backend übergibt ohne Anmeldung an `mail:25`. Absender ist
`noreply@dogity.net`, Antworten gehen an `info@dogity.net`.

**Empfang** läuft getrennt davon über Cloudflare Email Routing:
`info@dogity.net` → Postfach des Betreibers. Die MX-Einträge gehören
Cloudflare und bleiben unverändert.

**Einrichtung, in dieser Reihenfolge:**

1. **DNS bei Cloudflare** (`dogity.net` → DNS → Records):
   - `A`-Eintrag `mail` → `<Server-IP>`, **"DNS only"** (graue Wolke).
     Mails können nicht durch den Cloudflare-Proxy.
   - Den bestehenden SPF-Eintrag (TXT auf `@`) **ändern**, keinen zweiten
     anlegen - es darf nur einen geben:
     `v=spf1 ip4:<Server-IP> include:_spf.mx.cloudflare.net ~all`
     (der Cloudflare-Teil gehört zur Weiterleitung von info@).
   - DMARC: TXT `_dmarc` → `v=DMARC1; p=none; rua=mailto:info@dogity.net; fo=1`.
     Nach der Testphase auf `p=quarantine` stellen.
2. **Reverse DNS bei Contabo** (Kundenbereich → Reverse DNS) für
   `<Server-IP>`: `mail.dogity.net`. Viele Empfänger prüfen, dass IP, Name
   und HELO zusammenpassen; ohne das landen Mails im Spam.
3. **Deploy** (Test genügt): Die Deploy-Skripte bauen und starten den Dienst
   `mail` mit. Beim allerersten Mal, falls das laufende Skript noch die alte
   Fassung las: `docker compose up -d --build mail` von Hand.
4. **DKIM-Eintrag setzen.** Den Schlüssel erzeugt der Container beim ersten
   Start selbst; der private Teil verlässt das Volume nie. Den DNS-Wert zeigt
   jedes Startprotokoll:

   ```bash
   docker compose logs mail | grep "DKIM-Eintrag"
   ```

   In Cloudflare: TXT, Name `mail._domainkey`, Inhalt = der ausgegebene Wert
   (`v=DKIM1; h=sha256; k=rsa; p=…`).
5. **Testphase auf Test:** in der Server-`.env` `TEST_SMTP_HOST=mail`, Test
   neu deployen, dann im Adminbereich "Testmail senden" an eigene Adressen
   (Gmail, GMX/Web.de, Outlook, iCloud, T-Online) und an eine Adresse von
   mail-tester.com (Ziel: 10/10). Prüfen: Posteingang oder Spam? In den
   Kopfzeilen `spf=pass`, `dkim=pass`, `dmarc=pass`?
6. **T-Online freischalten lassen.** T-Online lehnt unbekannte Server ab
   (Antwort `554 … None/bad reputation … (NOWL)`, gemessen 2026-10-15). Eine
   kurze Mail an `tobr@rx.t-online.de` mit IP, Hostname `mail.dogity.net` und
   Verweis auf das Impressum unter https://dogity.net/impressum - T-Online
   verlangt ein erreichbares Impressum auf der Domain.
7. **Prod einschalten:** `SMTP_HOST=mail` in die Server-`.env`, Prod deployen.
   Danach `TEST_SMTP_HOST` wieder leeren, wenn Test nicht mehr senden soll.

**Laufend im Blick behalten:** Sperrlisten (z. B. mxtoolbox.com
"Blacklist Check" für die IP), DMARC-Berichte im info@-Postfach, die
Warteschlange (`docker compose exec mail mailq`). Hängende Mails stehen mit
Grund im Log (`docker compose logs mail | grep -i "status=deferred\|status=bounced"`).

**Sicherung:** Das Volume `mail-dkim` ist nicht im Datenbank-Backup. Geht es
verloren, entsteht beim nächsten Start ein neuer Schlüssel - dann den
DKIM-Eintrag in Cloudflare neu setzen (Schritt 4). Mehr nicht.

### Push-Benachrichtigungen

Web Push mit VAPID: Jede Meldung der Glocke geht zusätzlich an die Geräte, die
Push eingeschaltet haben (Profil → Funktionen → "Push-Benachrichtigungen auf
diesem Gerät", je Gerät).

1. **Schlüsselpaar erzeugen** - lokal, nur mit `openssl`:

   ```bash
   scripts/vapid-schluessel.sh PROD .env      # oder TEST
   ```

   hängt `PROD_VAPID_PUBLIC_KEY`, `PROD_VAPID_PRIVATE_KEY` und
   `PROD_VAPID_SUBJECT` an die angegebene Datei an; auf dem Bildschirm erscheint
   nur der öffentliche Schlüssel. Wer die Zeilen sehen will, lässt die Datei weg
   (`scripts/vapid-schluessel.sh PROD >> .env` tut dasselbe). Der Kontakt
   (`mailto:info@dogity.net`) ist änderbar mit `VAPID_SUBJECT=mailto:… `
   vor dem Aufruf.
2. **Auf den Server:** die drei Zeilen in die `.env` dort übernehmen. Prod und
   Test bekommen bewusst verschiedene Paare.
3. **Ein einmal erzeugtes Paar nie ersetzen.** Mit einem neuen Schlüssel sind
   alle angemeldeten Geräte ungültig; jede Person müsste Push neu einschalten.
   Das Skript weigert sich deshalb, in eine Datei zu schreiben, in der der
   private Schlüssel schon einen Wert hat. Leere Platzhalter aus `.env.example`
   (`PROD_VAPID_PRIVATE_KEY=`) ersetzt es. Die Ausgabe nach stdout
   (`… >> .env`) prüft nichts - dort vorher selbst nachsehen.

Auf dem iPhone/iPad funktioniert Web Push nur, wenn Dogity **zum
Home-Bildschirm hinzugefügt** ist (Teilen → "Zum Home-Bildschirm"; iOS/iPadOS
16.4 oder neuer, auch in der EU). Im normalen Safari-Tab gibt es keine
Push-Nachrichten; die App zeigt dort einen entsprechenden Hinweis statt des
Knopfes. Die Nachricht ist Ende-zu-Ende verschlüsselt (RFC 8291): Apple, Google
und Mozilla leiten sie nur weiter und können sie nicht lesen. Ein Gerät, das der
Push-Dienst nicht mehr kennt (App gelöscht, Erlaubnis entzogen), wird beim
nächsten Versand automatisch vergessen.

### Nach dem Einschalten prüfen

```bash
curl -s https://<PROD_API_DOMAIN>/api/system/features
# {"email":true,"pushPublicKey":"B…"}   - "email":false / null = nicht eingerichtet
```

Die Antwort nennt nur Wahrheitswerte und den öffentlichen Schlüssel, keine
Geheimnisse. Danach:

- **Mail:** "Passwort vergessen" mit dem eigenen Konto anfordern; die Mail
  sollte in Minuten da sein (sonst `docker compose logs mail`). Der Link
  beginnt mit `https://<PROD_DOMAIN>/reset-password`.
- **Push:** auf dem Handy Dogity zum Home-Bildschirm hinzufügen, anmelden,
  Profil → Funktionen → "Einschalten"; dann lässt man sich von einem zweiten
  Konto zum Mitbesitzer eines Hundes einladen - die Einladung kommt als Push.
- Fehler beim Versand stehen ohne Inhalt im Backend-Log
  (`docker compose logs backend-prod | grep -i "versand\|push"`).

## Belastbarkeit (Lasttest 2026-10-16)

Gemessen lokal mit einem Release-Build im Production-Modus gegen eine eigene
Datenbank (500 Konten mit Hund, Ziel und 5.000 Trainings). Jede simulierte
Sitzung lädt Startseite und Hundeseite, speichert in 30 % der Runden ein
Training und in 5 % eine Fährte mit 400 Punkten, sonst die Statistik, und
macht dazwischen Pausen von 2-8 Sekunden wie ein Mensch.

| Gleichzeitige Sitzungen | Anfragen/s | Fehler | Startseite p95 | Fährte speichern p95 |
|---|---|---|---|---|
| 500 | ~470 | 0 | 28 ms | 251 ms |
| 1.000 | ~1.010 | 0 | 25 ms | 55 ms |

Bei 1.000 Sitzungen brauchte das Backend knapp 3 Kerne und 330 MB, Postgres
gut einen Kern. Die VPS hat 6 vCPU und 12 GB - Luft ist da, auch wenn ein
VPS-Kern langsamer ist als einer am Entwicklungsrechner.

Zwei Funde sind behoben:
- **Jede SQL-Abfrage landete im Protokoll** (EF-Core-Kategorie
  `Database.Command` auf Information): 367 MB in fünf Minuten. Bei der
  Obergrenze von 30 MB je Dienst wären die Protokolle nach Sekunden
  überschrieben worden und hätten im Fehlerfall nichts mehr gezeigt. Steht
  jetzt in `appsettings.json` auf Warning; lokal zeigt eine eigene
  `appsettings.Development.json` die Abfragen weiter.
- **Die Verbindungsvorräte waren unbegrenzt** (Npgsql-Vorgabe 100 je
  Backend gegen `max_connections = 100` der gemeinsamen Postgres). Jetzt
  `Maximum Pool Size` 50 (Prod) und 20 (Test) in `docker-compose.yml`; der
  Wiederholungslauf mit 50 Verbindungen lief ohne Fehler.

Was offen bleibt, steht in `TODO.md` unter Performance.

**Speicher der Datenbank.** Seit 2026-10-16 bekommt Postgres 2 GB Puffer
(`shared_buffers`) statt 128 MB, dazu mehr Arbeitsspeicher je Sortierung
und für Wartung - im ungünstigsten Fall (alle 70 Verbindungen sortieren
gleichzeitig) zusammen rund 4 GB, im Alltag deutlich weniger. Die Werte stehen beim Dienst
`postgres` in `docker-compose.yml`. Die Puffer füllen sich erst mit den
Daten - bei damals 12 bzw. 14 MB pro Datenbank zeigt `docker stats` also
weiterhin wenig, das ist kein Fehler.

Geänderte Werte greifen erst nach einem Neustart der Datenbank - Prod und
Test sind dabei rund eine halbe Minute weg. Die Deploy-Skripte starten
Postgres nicht gezielt neu. Weil die Backends von Postgres abhängen, kann
Compose die Datenbank beim Deploy aber mit neu erstellen, sobald sich ihre
Einstellungen geändert haben - dann behält das jeweils andere Backend tote
Verbindungen, und seine ersten Anfragen scheitern daran. Deshalb nach einer
Änderung an diesen Werten: Test wie gewohnt deployen (das bringt die neue
`docker-compose.yml` auf den Server), danach einmal:

```bash
ssh dogity 'cd /opt/dogity && docker compose up -d --wait postgres && docker compose restart backend-prod backend-test'
```

Prüfen: `SHOW shared_buffers;` liefert `2GB`.

## Speichergrenzen und Frontend-Image

**Grenzen.** `docker-compose.yml` setzt `mem_limit` für die App-Container:
Backend prod 1,5 GB, Backend test 1 GB, Frontend prod 1 GB, Frontend test
768 MB, Mail 256 MB. Gemessen wurde weit weniger (Backend 330 MB bei 1.000
gleichzeitigen Sitzungen, Next-Server 100-200 MB); die Grenzen sind Leitplanken,
damit ein außer Kontrolle geratener Container sich selbst beendet und neu
startet, statt dass der Kernel ein beliebiges Opfer wählt - womöglich Postgres.
Alle Grenzen zusammen plus Postgres im ungünstigsten Fall (rund 4 GB) bleiben
bei etwa 8,5 GB der 11 GB. Postgres hat bewusst keine. Nach dem ersten Deploy
mit den Grenzen: `ssh dogity 'docker stats --no-stream'` ansehen; ein
Container, der oft neu startet (`docker compose ps`), braucht mehr. Beim
Test-Deploy wird der Mail-Container einmal neu erzeugt (neue Grenze) - Mails
warten dabei Sekunden in der Warteschlange.

**Frontend-Image.** Next baut mit `output: "standalone"`; das Image enthält
`server.js`, die dafür nötigen Pakete, `.next/static` und `public/` und startet
mit `node server.js` statt `npm run start`. Das Image trägt dadurch rund 68 MB
Anwendungsdateien statt rund 830 MB (vollständiges `node_modules`, `.next`
samt Build-Zwischenspeicher). Der Service Worker (`public/sw.js`) und die
Build-Kennung (`NEXT_PUBLIC_BUILD_COMMIT`, im Bundle) sind davon unberührt.
Lokal bleibt `npm run preview` (`next build && next start`) wie gehabt.

## Fertige Images aus der CI (geprüft, nicht umgesetzt)

Die Idee: die CI baut die Images, legt sie mit Commit-Tag in ghcr.io ab, der
Deploy zieht sie, und Zurückrollen heißt, einen älteren Commit zu deployen.
Geprüft am 2026-11-16 und **bewusst gelassen**:

- **Das Frontend lässt sich nicht vorab bauen.** `next build` holt den
  Prüfungsordnungs-Katalog über `NEXT_PUBLIC_API_URL` von der laufenden API und
  backt daraus Seiten und Sitemap. Deshalb startet jeder Deploy zuerst das neue
  Backend und baut erst dann das Frontend (Lehre vom 2026-08-23, siehe
  `deploy-test.sh`). Ein in der CI gebautes Frontend sähe das Backend von
  irgendeinem früheren Zeitpunkt - oder es müsste gegen Test beziehungsweise
  Prod bauen, bevor dort das neue Backend läuft. Beides bricht genau die
  Reihenfolge, die den Fehler verhindert. Dazu kommt ein Image je Umgebung
  (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ENV_LABEL` im Bundle).
- **Zurückrollen des Backends ist nicht sofort möglich.** Das Backend wendet
  seine Migrationen beim Start an; ein älteres Image läuft gegen das neuere
  Schema, das nur die neue Fassung kennt. „Sofort zurück“ stimmte nur ohne
  Migration im Deploy - ein Versprechen, das man nicht blind geben kann.
- **Der Gewinn ist klein.** Der Backend-Build ist durch den Docker-Cache auf
  der VPS meist kurz; die rund 22 Sekunden Ausfall kommen vom Neustart, nicht
  vom Bauen. Dem stehen eine Registry, ein Einmalschritt auf dem Server
  (Paket öffentlich stellen oder Anmeldung) und ein zweiter Weg im Deploy
  gegenüber - mehr bewegliche Teile in der Schicht, die man im Notfall braucht.
- **Prod-Basis-Images:** `deploy-prod.sh` baut bewusst ohne `--pull` gegen das,
  was Test gezogen hat. Ein CI-Image hätte seinen eigenen Stand und höbe diese
  Zwei-Stufen-Logik auf.

Wer es später doch will, beginnt beim Backend allein (ohne Katalog-Abhängigkeit)
und lässt `deploy-*.sh` das Image zum Commit ziehen und nur bei Fehlen wie heute
bauen.

## Vorschau-Schalter

Dogity 2.0 ("Vereinsleben") entsteht in vielen Paketen auf master. Damit Prod
dazwischen unverändert bleibt, hängt alles Neue an der Einstellung
`Vorschau:Vereinsleben` (Umgebungsvariable `Vorschau__Vereinsleben`, Standard
`false`):

- **Test** schaltet ihn in `docker-compose.yml` an, **Prod** nicht (das Prod-
  Backend bekommt die Variable nicht). Lokal schaltet ihn das Startprofil
  `http` in `backend/src/Dogity.Api/Properties/launchSettings.json` an.
- Aus: Neue Endpunkte antworten mit 404 (Attribut `[VorschauVereinsleben]`),
  `GET /api/system/features` meldet `vorschauVereinsleben: false`, und das
  Frontend blendet die neuen Einstiege aus.
- **Migrationen nur additiv** (neue Spalte nullable oder mit Vorgabe, neue
  Tabelle): Sie laufen bei jedem Deploy auch auf Prod, ohne dass dort etwas
  zu sehen wäre.
- Beim Release 2.0 den Schalter für Prod einschalten oder samt Attribut und
  Frontend-Abfragen entfernen.

## Wartung

Dogity ist bei jedem Deploy rund 22 Sekunden nicht erreichbar. Wird eine
Wartung länger (Server-Update, Umzug, Datenbank), gibt es zwei Teile, die
zusammen arbeiten:

**1. Vorher ankündigen: Admin → System → Wartungshinweis.** Beginn (und
optional Ende) eintragen, den Schalter „Hinweis anzeigen“ einschalten,
speichern. Alle sehen dann ein Banner: in der App oben, auf der Startseite und
auf der Anmeldeseite. Ohne eigenen Text steht dort der Standardsatz („Wartungsarbeiten
am … von … bis … Uhr – Dogity ist in dieser Zeit kurz nicht erreichbar …“); die
Vorschau im Formular zeigt ihn. Das Banner lässt sich wegklicken, nach einer
Änderung des Hinweises erscheint es wieder. Nach dem Ende (oder mit dem Knopf
„Hinweis ausschalten“) verschwindet es. Bis zu 30 Sekunden darf es dauern, bis
eine Änderung auf frisch geladenen Seiten ankommt (Zwischenspeicher); bereits
geöffnete Seiten fragen nur alle 5 Minuten nach, dort kann es entsprechend
länger dauern - auch bis das Banner nach dem Ende verschwindet.

**2. Währenddessen: Caddy springt von selbst ein.** Ist das Frontend oder das
Backend nicht erreichbar (Caddy bekommt 502, 503 oder 504 – also auch bei
jedem Deploy), antwortet Caddy statt der nackten Fehlermeldung:

| Wer | Antwort |
|---|---|
| Frontend-Domains (Prod und Test) | Wartungsseite `deploy/caddy/wartung/wartung.html`, Status 503, lädt alle 30 Sekunden neu |
| API-Domains (Prod und Test) | `{"wartung":true}`, Status 503, Kopfzeile `X-Dogity-Wartung: 1`, mit CORS-Freigabe für das zugehörige Frontend (auch für die Vorab-Anfrage) |

Die App erkennt die Kopfzeile, zeigt das Banner „Wartungsarbeiten laufen“ (nicht
wegklickbar) und nimmt es bei der nächsten erfolgreichen Antwort zurück. Einträge,
die in dieser Zeit auf dem Handy entstehen, gehen wie bei jedem Netzausfall in die
Warteschlange und werden danach nachgeschickt.

Dafür ist nichts einzuschalten: Die Wartungsseite braucht keinen Handgriff und
gilt für alle vier Domains. Ändert man `deploy/caddy/Caddyfile` oder die Seite,
prüft `caddy validate --config deploy/caddy/Caddyfile` die Datei vor dem Deploy
(mit gesetzten Umgebungsvariablen `ACME_EMAIL`, `PROD_DOMAIN`, `PROD_API_DOMAIN`,
`TEST_DOMAIN`, `TEST_API_DOMAIN`, Dummy-Werte genügen). Die CORS-Domain im
Snippet `wartung_api` muss zu `Cors__AllowedOrigins__0` der jeweiligen Umgebung
passen (docker-compose.yml).

Antwortet die Anwendung selbst mit einem Fehler (auch ein 503 des Backends),
reicht Caddy ihn unverändert durch – die Wartungsseite erscheint nur, wenn
Caddy den Upstream nicht erreicht.

## Deploy per GitHub Action

Neben `ssh dogity /opt/dogity/scripts/deploy-test.sh` bzw.
`ssh dogity /opt/dogity/scripts/deploy-prod.sh` geht ein Deploy auch ohne
Entwicklungsrechner: Reiter **Actions → Deploy → Run workflow**, Ziel `test`
oder `prod` (auch in der GitHub-App). Per Kommandozeile:
`gh workflow run deploy.yml -f ziel=test` bzw.
`gh workflow run deploy.yml --ref prod -f ziel=prod`.

**Seit 2026-12-20 werden master und prod getrennt gepflegt.** master (= Test)
enthält Pakete, die noch nicht nach Prod sollen (Vereinsleben, auch nicht hinter
dem Vorschau-Schalter). Was nach Prod soll, kommt per `git cherry-pick -x` von
master auf den Branch `prod`; `scripts/promote-to-prod.sh` (master per
Fast-Forward nach prod) passt dazu nicht mehr und bricht an der Divergenz ab.

- **Test** kommt aus master, startet sofort und ruft `deploy-test.sh` auf.
- **Prod** kommt aus dem Branch `prod` (beim Klick den Branch `prod` wählen) und
  wartet auf eine Freigabe: Umgebung `prod` verlangt ein „Approve“ des
  Betreibers (Mail bzw. Hinweis in der GitHub-App, „Review deployments“). Danach
  ruft die Action `deploy-prod.sh` auf, das den Stand von `origin/prod` baut. Die
  Zeitregel für Prod (nicht 16–19 Uhr, nicht am Wochenende) gilt weiter.
- Test läuft nur aus `master`, Prod nur aus `prod`; ein anderer Branch deployt
  nichts. Zwei Deploys laufen nie gleichzeitig. Dafür muss die Umgebung `prod`
  in den Repository-Einstellungen Läufe vom Branch `prod` zulassen
  (Environments → prod → Deployment branches).

**Prod zu einem festen Zeitpunkt** gibt es nicht mehr (Workflow am 2026-11-18 entfernt): GitHub führte
den Zeitplan oft 4–7 Stunden zu spät aus. Prod wird direkt deployt, wenn der Zeitpunkt passt.

**Grüne CI vor jedem Deploy (seit 2026-11-16).** Der Deploy-Workflow hat einen
Job „CI grün?“ (`scripts/ci-pruefen.sh`), der vor dem Deploy sucht, ob der
Workflow „CI“ für genau diesen Commit erfolgreich war - egal ob er durch einen
Push auf master/prod oder durch einen Pull Request entstand. Läuft die CI noch,
wartet der Job bis zu 25 Minuten; ist sie rot, abgebrochen oder gar nicht da,
scheitert er mit Meldung und es geht nichts auf die VPS. Bei Prod kommt das
noch vor der Freigabe (Approve).

- **Notfall:** `gh workflow run deploy.yml --ref prod -f ziel=prod -f ci_ueberspringen=true`
  (oder das Häkchen im Formular) überspringt die Prüfung. Die Aktion schreibt
  eine Warnung ins Protokoll.
- Gewartet wird nur auf dem GitHub-Runner; auf dem Server ändert sich nichts.

**Aufbau.** Der Schlüssel `github-actions-deploy` steht in
`~/.ssh/authorized_keys` des Benutzers `dogity` mit erzwungenem Befehl:

```
command="/opt/dogity/scripts/deploy-per-schluessel.sh",restrict ssh-ed25519 AAAA… github-actions-deploy
```

Wer sich mit ihm anmeldet, kann nur `test` oder `prod` auslösen, keine Shell
und keine Weiterleitung. Den privaten Teil kennt nur GitHub (Secret
`DEPLOY_SSH_KEY`); `DEPLOY_HOST` und `DEPLOY_KNOWN_HOSTS` (die Host-Schlüssel der
VPS) liegen daneben als Secrets.

**Schlüssel tauschen.** Neues Paar erzeugen
(`ssh-keygen -t ed25519 -N "" -C github-actions-deploy -f deploy`), die Zeile in
`authorized_keys` ersetzen, `gh secret set DEPLOY_SSH_KEY < deploy`, die lokale
Datei `deploy` löschen. Ändert sich der Host-Schlüssel der VPS (Neuinstallation),
`DEPLOY_KNOWN_HOSTS` neu setzen - sonst bricht die Action bewusst ab.
