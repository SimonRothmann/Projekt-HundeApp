# Verzeichnis von Verarbeitungstätigkeiten (Art. 30 DSGVO)

Internes Dokument. Gehört **nicht** auf die Website, muss aber auf Verlangen
der Aufsichtsbehörde vorgelegt werden können.

Die Pflicht trifft auch kleine Verantwortliche: Die Ausnahme in Art. 30 Abs. 5
DSGVO gilt nur für Verarbeitungen, die *gelegentlich* erfolgen. Ein dauerhaft
betriebenes Konto- und Tagebuchsystem ist das Gegenteil davon.

**Stand:** 2026-12-23 · **Nächste Prüfung:** bei jeder Änderung an den
verarbeiteten Daten (neue Felder, neuer Dienst, neuer Empfänger)

---

## 1. Verantwortlicher

| | |
|---|---|
| Name | Simon Rothmann |
| Anschrift | Hauptstr. 20/2, 76307 Karlsbad |
| Kontakt | siehe `frontend/src/lib/rechtliches.ts` |
| Datenschutzbeauftragter | nicht bestellt (Voraussetzungen des § 38 BDSG liegen nicht vor) |
| Aufsichtsbehörde | LfDI Baden-Württemberg, Stuttgart |

---

## 2. Verarbeitungstätigkeiten

### 2.1 Nutzerkonto und Anmeldung

| | |
|---|---|
| Zweck | Zugang zum persönlichen Trainingstagebuch, Zuordnung der Einträge, Schutz vor fremdem Zugriff |
| Betroffene | Registrierte Nutzer:innen |
| Datenkategorien | Vorname, Nachname, E-Mail, Passwort-Hash, Rolle, Registrierungszeitpunkt, Avatar-URL, Refresh-Token-Hashes |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Nutzungsverhältnis), lit. f (Missbrauchsabwehr) |
| Empfänger | Hosting-Dienstleister (Auftragsverarbeiter) |
| Drittland | nein |
| Löschfrist | bis zur Kontolöschung; Refresh-Tokens spätestens nach 60 Tagen, bei Kontolöschung sofort und endgültig (kein bloßer Widerruf; Altbestand gelöschter Konten wird beim Start bereinigt) |
| Tabellen | `users`, `user_roles`, `refresh_tokens` |
| Speicherung im Browser | Wer ohne Konto die Oberflächensprache wählt (Deutsch/English), dessen Browser merkt sich die Wahl im lokalen Speicher unter `dogity.sprache`. Reine Komforteinstellung: bleibt auf dem Gerät, wird nicht an den Server gesendet und wird beim Abmelden nicht entfernt. Rechtsgrundlage wie bei den übrigen Komforteinträgen im Browser (Kartenart, Schriftgröße, helle/dunkle Darstellung, weggeklickte Hinweise und weitere; vollständige Liste in der Datenschutzerklärung, Abschnitt 5): § 25 Abs. 2 TDDDG (zur Bereitstellung des ausdrücklich gewünschten Dienstes erforderlich), keine Einwilligung nötig. Löschung: Löschen der Browserdaten. |
| Anmeldung im Browser | zwei technisch notwendige Cookies, von der API gesetzt (HttpOnly, Secure, SameSite; `dogity_at` mit dem Access-Token, ca. 60 Minuten; `dogity_rt` mit dem Refresh-Token, bis zum Abmelden, höchstens 60 Tage, nur an `/api/auth`), für Skripte im Browser nicht lesbar; im lokalen Speicher nur die Ablaufzeit der Sitzung (`dogity_zugriff_bis`) und Name, E-Mail und Rolle zur Anzeige. Rechtsgrundlage § 25 Abs. 2 Nr. 2 TDDDG (unbedingt erforderlich), danach Art. 6 Abs. 1 lit. b |

### 2.1a Gastzugang („App ausprobieren“)

| | |
|---|---|
| Zweck | Interessent:innen die App mit Beispieldaten zeigen, ohne Registrierung |
| Betroffene | Besucher:innen der Website, die „App ausprobieren“ wählen |
| Datenkategorien | Gastkonto ohne Name und E-Mail (erzeugte Platzhalteradresse), erfundene Beispieldaten, alles, was der Gast selbst einträgt; IP-Adresse nur kurzzeitig im Arbeitsspeicher zur Begrenzung der Anfragen; je Tag eine Zählung der angelegten Gastzugänge und der danach Registrierten, ohne Bezug zu einer Person |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (ausdrücklich gewünschte Nutzung), lit. f (Missbrauchsabwehr) |
| Empfänger | Hosting-Dienstleister (Auftragsverarbeiter); keine Mails an Gastkonten |
| Drittland | nein |
| Löschfrist | vier Stunden nach Anlage automatisch und endgültig, samt erfundenem Verein und dessen Mitgliedern |
| Tabellen | `users` (`GuestUntil`), `clubs` (`GuestUntil`) und alle Tabellen der Kontodaten; Tageszählung in `guest_access_days` (nur Summen, wird nicht gelöscht) |

### 2.2 Hunde und Trainingstagebuch

| | |
|---|---|
| Zweck | Führen des Trainingstagebuchs, Auswertung des Verlaufs, Prüfungsvorbereitung |
| Betroffene | Registrierte Nutzer:innen (Hundedaten sind über den Halter personenbeziehbar) |
| Datenkategorien | Hundename, Rasse, Geburtstag, Geschlecht, Notizen, Foto; Trainingsdatum/-zeit/-dauer, Ortsname und Koordinaten, Wetter, Übungen mit Bewertung und Notizen, Trainer-Rückmeldungen samt Antwort der Besitzer:in (Danke/Verstanden, kurze Rückfrage mit Zeitpunkt); Ziele und Trainingspläne; Prüfungsergebnisse (Datum, Punkte, Notiz); Trainingspausen des Hundes (Grund: verletzt, krank oder läufig, Beginn, Ende oder „bis auf Weiteres“, optionale Notiz, wer die Pause eingetragen hat); Gesundheitseinträge des Hundes (Art: Impfung, Entwurmung, Parasitenschutz, Tierarzttermin, Sonstiges; Titel, Datum, bei Terminen die Uhrzeit, „gültig bis“ bzw. „nächste fällig“, optionale Notiz, wer den Eintrag angelegt hat; Gewicht des Hundes in kg mit Datum); Merkzettel fürs nächste Training (Text, optional verknüpfte Übung aus dem Katalog, Ziel: nächstes Training/nächste Woche/Datum, Zieldatum, Zeitpunkt des Abhakens, Verweis auf das Training, mit dem abgehakt wurde, wer den Eintrag gemerkt hat); Trainingsrhythmus des Hundes (Wochentage als Bitmaske, Stunde) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b |
| Empfänger | Mitbesitzer:innen und zugeordnete Trainer:innen (innerhalb der App); Hosting-Dienstleister. Trainingspausen: Mitbesitzer:innen sehen alles; zugeordnete (betreuende) Trainer:innen sehen nur, DASS und BIS WANN der Hund pausiert - Grund und Notiz bekommen sie vom Server nie geliefert (eigenes DTO, `DogPauseQueries.ToDto`); alle anderen sehen nichts. Die Pausenliste (`GET /api/dogs/{id}/pausen`) liefert Trainer:innen nur laufende und kommende Pausen. Der Trainingsplan, den auch Trainer:innen sehen, rechnet mit den Pausenzeiträumen, die in das Planfenster fallen (auch vergangene; nur Daten, ohne Grund und Notiz). Gesundheitseinträge: nur Besitzer:innen und Mitbesitzer:innen; betreuende Trainer:innen und alle anderen bekommen vom Server nichts (404 auf `/api/dogs/{id}/gesundheit`, am Hund kein Gesundheitsstand, kein Feld im Trainer-DTO). Merkzettel und Trainingsrhythmus: nur Besitzer:innen und Mitbesitzer:innen (404 auf `/api/dogs/{id}/merkzettel`, `/naechstes-training`, `/trainingsrhythmus` für betreuende Trainer:innen und alle anderen). |
| Drittland | nein |
| Besonderheit | Die Gesundheitsangaben der Trainingspause betreffen das Tier, nicht eine Person (keine Daten nach Art. 9 DSGVO); sie bleiben wegen des Bezugs zum Halter trotzdem auf die Besitzer:innen beschränkt. Eine Pause lässt sich bearbeiten, vorzeitig beenden und löschen (Löschen blendet aus wie bei allen Einträgen). Nicht Teil von Benachrichtigungen, Mails oder Push. Gleiches gilt für die Gesundheitseinträge des Hundes (Impfungen, Entwurmung, Tierarzttermine): Angaben über das Tier, keine Daten nach Art. 9 DSGVO, trotzdem auf die Besitzer:innen beschränkt; kein Foto des Impfpasses, kein Dateispeicher. Die Erinnerungen an Fristen und Termine (2.5c2) nennen Hundename und Titel des Eintrags. Der Merkzettel fürs nächste Training sind persönliche Notizen zum Training (Rechtsgrundlage wie das Tagebuch: Art. 6 Abs. 1 lit. b DSGVO); die Erinnerung davor (2.5) nennt Hundename und Text des ersten Eintrags. Die Zeit des nächsten Trainings wird bei jedem Abruf berechnet (Gruppentermine der Person, angegebener Rhythmus, Muster der letzten acht Wochen im Tagebuch) und nicht gespeichert. |
| Löschfrist | bis zur Löschung des Eintrags bzw. des Kontos; die Pausen und Gesundheitseinträge eigener Hunde gehen bei der Kontolöschung endgültig mit (`AccountDataService.PurgeAsync`, auch weich gelöschte), die eines geteilten Hundes bleiben bei den übrigen Besitzer:innen. Das Gleiche gilt für Merkzettel-Einträge und den Trainingsrhythmus (bei geteilten Hunden wird nur der Verweis auf die Verfasser:in geleert). Trainings samt Übungen, Notizen und Fährten, die eine Person am geteilten Hund eingetragen hat, gehen bei der Kontolöschung an die verbleibende Besitzer:in über (bei mehreren an die mit dem ältesten Mitbesitz); der Verweis auf die gelöschte Person entfällt. Vorher Gelöschtes wird endgültig entfernt (Entscheidung des Betreibers vom 22.12.2026). Der Datenexport enthält sie (Auskunft nach Art. 15/20). |
| Tabellen | `dogs`, `dog_owners`, `dog_images`, `dog_pauses`, `dog_health_records`, `training_sessions`, `training_exercises`, `goals`, `training_plans`, `training_plan_items`, `exercise_masteries` |

### 2.3 Fährten- und Trailaufzeichnung (Standortdaten)

| | |
|---|---|
| Zweck | Aufzeichnen der gelegten Fährte bzw. des Mantrailing-Trails und des Ablaufs, Auswertung von Abweichung, Gegenständen, Stockungen und Verleitungen |
| Betroffene | Registrierte Nutzer:innen; beim Mantrailing zusätzlich die Versteckperson (weitere Person, die kein Konto haben muss) |
| Datenkategorien | GPS-Punkte (Koordinaten, Zeitstempel, Genauigkeit), Markierungen, errechnete Auswertungen; bei der Fährte der Bodenzustand beim Legen (Auswahl aus trocken, feucht, nass, gefroren, Schnee), „Verdeckt absuchen“ (ja/nein, dieselbe Angabe wie „Doppelblind“), die gewählte Prüfungsstufe (Kennung des Leitfadens, z. B. „igp3“, für den Soll-Ist-Vergleich) und je Ablauf die Auswertung jeder Verleitung (erreicht, gehalten, größte Abweichung, Haltezeit); je Ablauf die Quelle (aufgezeichnet oder aus einer GPX-Datei übernommen); beim Mantrailing: Art der Aufzeichnung, Trailalter (Minuten, am Trail), Doppelblind und Negativ-Trail (ja/nein), Geruchsartikel (Freitext, höchstens 100 Zeichen), je Lauf „Person gefunden“ (ja/nein) und Anzeigeverhalten; bei der Schweißfährte (Jagd): Art der Aufzeichnung, Markierungen Wundbett und Verweiserpunkt, Verfahren (Tupf, Tropf oder Fährtenschuh), Wildart (Auswahl aus fester Liste), Schweißmenge (ml) und Mindest-Stehzeit (Stunden), alles freiwillig |
| Besonderheit | Bewegungsprofil mit Metergenauigkeit – die eingriffsintensivste Verarbeitung der App. Start nur durch den Nutzer, zusätzlich durch die Browser-Standortfreigabe geschützt. Keine Hintergrundaufzeichnung. Mantrailing (seit Fassung 0.46): Die Laufspur der Versteckperson wird mit dem Gerät aufgezeichnet, das sie trägt, und im Konto der aufzeichnenden Person gespeichert – Standortdaten einer weiteren Person; die Datenschutzerklärung weist darauf hin und rät, vorher mit ihr zu sprechen. GPX (seit Fassung 1.12): Eine GPX-Datei, etwa vom GPS-Halsband des Hundes, wird nur im Browser gelesen; an den Server gehen nur die Punkte des zugeschnittenen Ablaufs (Koordinaten, Zeitstempel), nicht andere Spuren, Wegpunkte oder Gerätenamen. Ersetzt der Ablauf eine vom Handy aufgezeichnete Linie, werden deren Punkte gelöscht. Das Speichern einer Spur als GPX-Datei geschieht auf dem Gerät, der Server überträgt dabei nichts Neues. Die Spur ist nur für dieselben Personen sichtbar wie jede Fährte (Besitzer:innen, Mitbesitzer:innen, zugeordnete Trainer:innen) und verschwindet mit ihr. Die Angaben zum Trail sind keine besonderen Kategorien (Art. 9) und keine Daten der Versteckperson, sie beschreiben das Training. |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Kernfunktion, vom Nutzer ausgelöst). Für die Versteckperson beim Mantrailing besteht kein Vertrag: Art. 6 Abs. 1 lit. f – berechtigtes Interesse der aufzeichnenden Person, ihr Training zu dokumentieren; der Eingriff ist gering, weil die Versteckperson den Weg freiwillig mit einem Gerät geht und vorher davon weiß (die Datenschutzerklärung verlangt die Absprache), die Daten gehen nicht über das Konto hinaus und verschwinden mit der Spur; Widerspruch nach Art. 21 über die aufzeichnende Person oder den Betreiber, der die Spur löscht. **Vom Betreiber gegenzulesen** (Alternative: Einwilligung der Versteckperson, Art. 6 Abs. 1 lit. a). |
| Empfänger | wie 2.2; **keine** Übermittlung an Kartendienste |
| Drittland | nein |
| Löschfrist | bis zur Löschung der Fährte bzw. des Kontos; eine gelöschte Fährte (samt Punkten, Abläufen, Halten, Schenkeln, Winkeln, Verleitungen und Gegenstandsangaben, bis dahin nur ausgeblendet) wird 30 Tage nach dem Löschen endgültig entfernt (nächtlicher Hintergrunddienst `AufbewahrungBackgroundService`, 03:30 Uhr Vereinszeit; Entscheidung des Betreibers vom 16.11.2026). Fährten am geteilten Hund: wie 2.2. Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `gps_tracks`, `gps_points`, `gps_walk_runs`, `gps_walk_points`, `gps_walk_stops`, `gps_walk_run_distractions` |

### 2.4 Verein, Gruppen und Gruppentraining

| | |
|---|---|
| Zweck | Mitglieder- und Gruppenverwaltung, Planung von Gruppentrainings, Zuordnung Trainer:in ↔ Hund |
| Betroffene | Mitglieder und Personen mit einer Rolle im Verein (Training, Ausbildungswart:in, Mitgliederverwaltung, Vorstand, Verwaltung) |
| Datenkategorien | Mitgliedschaften und Beitrittsanfragen mit Status, Zeitpunkt und Herkunft (Vereinsliste, Einladungslink oder Einladung durch eine Trainer:in), bei einer offenen Einladung die vom Verein eingegebene E-Mail-Adresse, Rollen im Verein, Gruppenzugehörigkeit, Trainingstermine und zugewiesene Übungen, Zu- und Absagen der Mitglieder zu Terminen (Zusage ja/nein, Zeitpunkt der Antwort) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b |
| Empfänger | Nach Rolle, jeweils nur im eigenen Verein: Trainer:innen (Training) ihre Gruppen mit Mitgliedern und Terminen; Ausbildungswart:in und Verwaltung alle Gruppen und Termine des Vereins; Mitgliederverwaltung und Verwaltung die Mitgliederliste (mit E-Mail-Adresse), Beitrittsanfragen und Einladungen; Vorstand und Verwaltung die Vereinsübersicht (Name, Gruppenzugehörigkeit, Rollen und Mitglied-seit-Datum der Mitglieder ohne E-Mail-Adresse, dazu Zahlen des Vereins). Die Liste der Rollen im Verein sehen Ausbildungswart:in und Verwaltung, die E-Mail-Adresse der Rolleninhaber:innen nur Mitgliederverwaltung, Verwaltung und der Betreiber. Die Zu- und Absagen zu Terminen sehen die Trainer:innen der Gruppe, Ausbildungswart:in und Verwaltung sowie die dem Termin zugeordneten Trainer:innen mit Namen, andere Mitglieder der Gruppe nur als Zahlen, der Vorstand nur als Summen je Monat |
| Drittland | nein |
| Besonderheit | Vereinsübersicht (`GET /api/clubs/{id}/overview` und `/overview/members`, nur Lesen): rechnet ausschließlich mit Vereinsdaten (Mitgliedschaften, Rollen, Gruppen, Gruppentermine, Summen der Zusagen je Monat) - keine Trainingstagebücher, keine App-Nutzungszeiten einzelner Personen, keine neue Datenart; die Mitgliederliste dort enthält keine E-Mail-Adresse, keine Hunde und keine Zusagen einzelner Personen. Der Vorstand ändert nichts (reine Leserolle) und ist keine Trainer:in. Zusagen: je Termin und Person eine Zeile (`group_training_session_responses`), nur aktive Gruppenmitglieder dürfen antworten und nur vor Beginn eines geplanten Termins; gezählt werden nur aktuelle Mitglieder. Eine Absage löst eine Benachrichtigung an die Trainer:innen des Termins aus, die Absage eines Termins eine an alle, die zugesagt hatten. „Zum Kalender“ erzeugt die Kalenderdatei auf dem Gerät (Gruppe, Zeit, Ort, Dauer – keine Personendaten), es wird nichts an den Server oder Dritte übertragen. Einladungslink/QR-Code je Verein (`clubs.InviteCode`, 128 Bit Zufall): Der Code selbst ist kein personenbezogenes Datum. Die öffentliche Einladungsseite gibt ohne Anmeldung nur den Vereinsnamen heraus; der Beitritt bleibt eine Anfrage, die der Verein freigibt. Der Code lässt sich jederzeit ersetzen oder abschalten. Einladung per E-Mail-Adresse: Niemand wird ohne eigene Zustimmung Mitglied. Lädt eine Trainer:in des Vereins eine Person ein, entsteht eine Mitgliedschaftszeile mit Status „Invited“ (`club_memberships.InvitedEmail`, die eingegebene Adresse); der Verein sieht bis zur Zusage nur diese Adresse und das Datum – keinen Namen –, die eingeladene Person wird benachrichtigt und sieht auf der Startseite und unter „Vereine“, wer einlädt. Eine Einladung zählt nirgends als Mitgliedschaft. Mitglied wird die Person erst mit „Annehmen“ (oder wenn sie selbst um Aufnahme bittet); Trainer:in kann nur werden, wer bereits freigegebenes Mitglied ist. |
| Löschfrist | bis zum Austritt bzw. zur Kontolöschung; die bei einer Einladung eingegebene Adresse wird mit der Antwort der Person (Annehmen oder Ablehnen) bzw. mit dem Zurückziehen durch den Verein gelöscht, eine unbeantwortete Einladung bleibt bis dahin bestehen (wie bei Gruppen- und Hundeeinladungen gibt es keine automatische Frist), spätestens mit der Kontolöschung |
| Tabellen | `clubs`, `club_memberships`, `club_trainers`, `club_registrations`, `groups`, `group_members`, `group_trainers`, `trainer_assignments`, `group_training_*` (u. a. `group_training_session_responses`) |

### 2.4a Anmeldung zu einer Gruppe über ein Anmeldeformular (ohne Konto)

| | |
|---|---|
| Zweck | Organisation einer Gruppe (z. B. Welpengruppe) durch den Verein: Wer ist angemeldet, wer ist erreichbar, wer war an welchem Tag da, wer hat bezahlt |
| Betroffene | Kursteilnehmende (Menschen **ohne** Dogity-Konto, die sich über Link/QR-Code anmelden oder von Trainer:innen eingetragen bzw. aus einem früheren Google-Formular übernommen werden) |
| Datenkategorien | Vorname, Nachname, Rufname und Rasse des Hundes, Wurftag, Telefonnummer; Zeitpunkt der Anmeldung und Herkunft (Formular, Import, von Hand); Anwesenheit je Tag (ggf. Verweis auf den Termin der Gruppe), Bezahlt-Zeitpunkt, optionale Notiz der Trainer:innen; Verweis auf die Trainer:in, die „bezahlt“ gesetzt bzw. abgehakt hat; bei Annahme eines persönlichen Links der Verweis auf das Konto (`LinkedUserId`), bis dahin Code und Ablauf (14 Tage, einmalig) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Umsetzung der Anmeldung zur Gruppe). Das Pflicht-Häkchen im Formular dient der Transparenz, nicht als Einwilligung nach lit. a. |
| Empfänger | Trainer:innen der Gruppe (Leitung, weitere Trainer:innen) sowie Ausbildungswart:in und Verwaltung des Vereins, zu dem die Gruppe gehört – sonst niemand; Hosting-Dienstleister (Auftragsverarbeiter). Übernehmen die Trainer:innen eine Anmeldung in eine andere Gruppe desselben Vereins, sehen sie danach die Trainer:innen der neuen Gruppe (mit Benachrichtigung: Rufname, Rasse), die bisherige Gruppe nicht mehr; „bezahlt“ und Anwesenheit der bisherigen Gruppe entfallen. Das öffentliche Formular gibt ohne Anmeldung nur Vereins- und Gruppenname heraus. |
| Drittland | nein |
| Besonderheit | Zugang allein über den geheimen Code im Link (`groups.RegistrationCode`, 128 Bit Zufall, Erzeugung wie beim Vereins-Einladungslink; ersetzbar und abschaltbar). Das öffentliche Formular ist gegen Missbrauch geschützt: Ratenbegrenzung je IP (10 Anmeldungen/Minute), Köder-Feld gegen Roboter, serverseitige Prüfung aller Felder, Obergrenze von 500 Anmeldungen je Gruppe, Doppelanmeldungen (gleiche normalisierte Telefonnummer und gleicher Rufname innerhalb von 30 Tagen) legen nichts neu an. Die Seite hat `noindex` und `no-referrer`. Eine neue Anmeldung löst eine In-App-Benachrichtigung an die Trainer:innen der Gruppe aus (Rufname und Rasse des Hundes). CSV-Import: Die Datei wird im Browser gelesen, nur geprüfte Zeilen gehen an den Server. Die Anmeldungen sind **nicht** Teil des Datenexports einer Trainer:in (fremde Daten). |
| Löschfrist | Löschen durch die Trainer:innen jederzeit (endgültig, samt Anwesenheit); automatisch endgültig nach 12 Monaten ohne Aktivität (täglicher Hintergrunddienst `RegistrationRetentionBackgroundService`; Aktivität = Anlegen in Dogity, letzte Änderung inkl. „bezahlt“, letzter Anwesenheits-Haken – nicht der Google-Zeitstempel eines Imports); mit Löschen der Gruppe; Anmeldungen zu Gruppen, die es nicht mehr gibt, räumt `CommunityOrphanCleanup` beim Start weg. Bei der Löschung des Kontos einer Trainer:in bleiben die Anmeldungen (sie gehören dem Verein), nur die Verweise auf sie werden auf null gesetzt; wird die Gruppe dabei mangels Nachfolger:in geschlossen, gehen die Anmeldungen mit. Sicherungen: siehe Abschnitt 2.6. |
| Vom Kurs zum Konto | Die Trainer:in kann aus der Anmeldung einen persönlichen Link erzeugen. Mit dem Annehmen wird die Person Mitglied der Kursgruppe; eine Vereinsanfrage stellt sie nur, wenn sie das auswählt. Telefonnummer, Notiz, Zahlungs- und Anwesenheitsstand bleiben beim Verein und sind für sie in der App nicht sichtbar. Der Datenexport nennt Verein, Gruppe, Zeitpunkt und Hund der verknüpften Anmeldung. Bei Kontolöschung wird nur die Verknüpfung geleert. |
| Tabellen | `group_registrations`, `group_registration_attendances`, Spalte `groups.RegistrationCode` |

### 2.4b Prüfungen des Vereins (Meldeliste, Prüfungsreife, Ergebnisse)

| | |
|---|---|
| Zweck | Durchführung von Prüfungen durch den Verein: Prüfungstag planen, Teams melden, Starterliste drucken, Prüfungsreife der gemeldeten Hunde einschätzen, Ergebnisse festhalten (bei Mitglied-Teams zugleich als Leistung beim Hund) |
| Betroffene | Vereinsmitglieder mit ihren Hunden (Mitglied-Teams); Gäste ohne Dogity-Konto (Gast-Teams, von der Prüfungsleitung eingetragen); Richter:innen (nur der Name als Freitext) |
| Datenkategorien | Prüfungstag (Datum, Uhrzeit, Ort, Name der Richter:in, Meldeschluss, Bemerkung); je Team: Mitglied (Verweis auf das Konto, Name aus dem Konto) und Hund (Verweis; Name, Rasse, Alter aus dem Hund) oder Gast (Name Hundeführer:in, Hundename, Verein/Rasse als Freitext), Ordnung, Startreihenfolge; Ergebnis (bestanden/nicht bestanden/nicht angetreten, Punkte, auf Wunsch Punkte je Übung, Bemerkung, wer und wann); bei Mitglied-Teams der Verweis auf das Ziel am Hund, das das Ergebnis trägt. Die Prüfungsreife wird **nicht gespeichert**, sondern bei jedem Abruf aus dem Trainingsstand berechnet; die Prüfungsleitung erhält nur Ampel, Zählung und die offenen/wackeligen Übungen – kein Tagebuch, keine Notizen, keine Bewertungen, keine Pausen, keine Theorie (Sachkunde). |
| Rechtsgrundlage | Meldung und Ergebnis: Art. 6 Abs. 1 lit. b (Mitgliedschaft im Verein; bei Gästen ihre Anmeldung zur Prüfung beim Verein). Prüfungsreife: lit. f – berechtigtes Interesse des Vereins, dass die Prüfungsleitung die Vorbereitung eines gemeldeten Teams einschätzen kann; geringer Eingriff (nur Ampel und offene Übungen), Betroffene werden bei der Meldung benachrichtigt, Widerspruch durch Austragen des Teams. Transparenz statt Zustimmung: Weil die Mitglieder nichts bestätigen, erfahren sie es per Benachrichtigung (Glocke und Push). |
| Empfänger | Ausbildungswart:in und Verwaltung des Vereins (Meldeliste, Reife, Ergebnisse); alle anderen im Verein sehen nur die Prüfungstage selbst (Datum, Uhrzeit, Ort, Ordnungen, Meldeschluss); Vorstand/Verwaltung zusätzlich je Monat Summen (Prüfungen, Teams, bestanden) in der Vereinsübersicht; die Besitzer:innen des gemeldeten Hundes (Benachrichtigung, „Gemeldet“ auf der Hundeseite); Hosting-Dienstleister (Auftragsverarbeiter) |
| Drittland | nein |
| Besonderheit | Rechte in jeder Methode von `ClubExamService` über `ClubAccessQueries.CanManageExamsAsync` (Ausbildungswart:in, Verwaltung des eigenen Vereins); fremder Verein oder fehlende Rolle: 404. Die Auswahl beim Eintragen zeigt der Prüfungsleitung Name und Hunde (Name, Rasse, Alter) der freigegebenen Mitglieder bzw. Rolleninhaber:innen des eigenen Vereins. Gäste: Freitext Dritter, nur im Eintrag; er wird beim Austragen und Löschen der Prüfung auch hinter dem Soft-Delete geleert. Ein Ergebnis „bestanden“ trägt über `GoalService` das Ziel der Familie ein (Leistung); die Familie behält die Hoheit darüber – hat sie das Ziel geändert oder gelöscht, ändert eine spätere Korrektur der Prüfungsleitung nur den Eintrag. |
| Löschfrist | Gastdaten: mit dem Austragen des Teams bzw. dem Löschen der Prüfung (ein Prüfungstag mit Ergebnissen lässt sich nicht löschen; zuerst die Ergebnisse zurücknehmen). Austritt aus dem Verein, Löschen des Hundes oder des Kontos: Der Eintrag wird anonymisiert (Verweise auf Mitglied, Hund und Ziel leer; die Anzeige schreibt „Ehemaliges Mitglied“), das Ergebnis bleibt für die Vereinszahlen (`ClubExamAnonymisierung`, aufgerufen vom Vereins-Austritt, `DogService.DeleteAsync`, `AccountDataService.PurgeAsync` und `CommunityOrphanCleanup`). Beim Löschen des Kontos der Prüfungsleitung werden nur die Verweise auf sie leer. Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `club_exams`, `club_exam_regulations`, `club_exam_entries`, `club_exam_entry_exercise_scores` (Punkte je Übung am eigenen Ziel: `goal_exercise_scores`) |

### 2.4c Arbeitseinsätze des Vereins

| | |
|---|---|
| Zweck | Der Verein hält fest, wer bei Arbeitseinsätzen (Platzpflege, Aufbau Prüfungstag, Vereinsheim ...) geholfen hat, um die Mithilfe anzuerkennen (Dank, Ehrungen) und zu planen. Ein Verein kann freiwillig ein Soll an Stunden je Mitglied und Jahr festlegen; ohne Eintrag gibt es keins. Mitglieder können zu einem Einsatz zu- oder absagen – das ist reine Planung, gezählt werden nur die Stunden, die die Verwaltung abhakt. |
| Betroffene | Vereinsmitglieder (freigegebene Mitglieder und Rolleninhaber:innen), die die Verwaltung bei einem Einsatz abhakt; seit Paket A2 auch Helfer:innen ohne Dogity-Konto (Vor- und gegebenenfalls Nachname), die die Verwaltung selbst anlegt - die Angaben stammen von der Verwaltung, nicht von den Personen (wie die Gast-Teams der Prüfungen, 2.4b) |
| Datenkategorien | Einsatz: Datum, Titel, Notiz, Dauer, wer ihn angelegt hat; je Teilnahme: Verweis auf das Konto (Name aus dem Konto) oder auf die Person ohne Konto, abweichende Minuten, wer sie eingetragen hat und wann; je Zu- oder Absage: Konto, ja/nein, Zeitpunkt; je Person ohne Konto: Vorname, optional Nachname, Verein, wer sie angelegt hat |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f – berechtigtes Interesse des Vereins, die Mithilfe seiner Mitglieder festzuhalten und anzuerkennen; Dogity verlangt keine Stunden, ein Soll ist Sache des Vereins. Zu- und Absagen: lit. b (Funktion des Vereins, die das Mitglied selbst nutzt). Dasselbe Interesse gilt für Helfer:innen ohne Konto. Widerspruch nach Art. 21 möglich, dann trägt die Verwaltung die Person aus bzw. löscht die Person ohne Konto. Transparenz statt Zustimmung: Jedes Mitglied sieht seine eigenen Einsätze und die Jahressumme in der App. |
| Empfänger | Verwaltung (schreibt und liest) und Vorstand (liest) des Vereins sehen die Einsätze und die Auswertung mit Namen; das Mitglied sieht nur die eigenen; Personen ohne Konto haben keine eigene Ansicht und wenden sich für Auskunft und Löschung an den Verein oder die Betreiber-Adresse; die Vereinsübersicht zeigt je Monat nur Summen (Zahl der Einsätze, Minuten); Hosting-Dienstleister (Auftragsverarbeiter). Keine Benachrichtigung beim Abhaken. Wer zugesagt hat, sehen Verwaltung und Vorstand mit Namen, Absagen nur als Zahl; alle anderen im Verein sehen nur Zahlen. Den Stand zum Soll sehen das Mitglied selbst, Verwaltung und Vorstand. |
| Drittland | nein |
| Besonderheit | Rechte in jeder Methode von `ClubWorkService` über `ClubAccessQueries.CanManageWorkEventsAsync` (Verwaltung) bzw. `CanViewWorkEventsAsync` (Verwaltung, Vorstand); „meine Einsätze“ für jedes Mitglied des Vereins. Fremder Verein oder fehlende Rolle: 404. Abgehakt wird erst ab dem Tag des Einsatzes. |
| Löschfrist | Zu- und Absagen werden endgültig gelöscht, wenn die Person sie zurückzieht, den Verein verlässt oder ihr Konto löscht, spätestens mit dem Einsatz. Austritt aus dem Verein und Löschen des Kontos lösen die Teilnahme von der Person (Verweis leer; die Minuten zählen als „Ehemaliges Mitglied“ in den Summen weiter, `ClubWorkAnonymisierung`); Austragen auf Widerspruch löscht die Teilnahme endgültig; das Löschen eines Einsatzes löscht seine Teilnahmen endgültig. Automatisch werden Einsätze samt Teilnahmen endgültig gelöscht, wenn ihr Datum vor dem Beginn des drittletzten Kalenderjahres liegt (2026: vor dem 01.01.2024; täglicher Hintergrunddienst `ClubWorkRetentionBackgroundService`). Personen ohne Konto (`ClubWorkGuest`) löscht die Verwaltung auf Wunsch endgültig samt ihren Teilnahmen; sonst löscht der tägliche Lauf sie, sobald keine Teilnahme mehr übrig und die Person älter als 30 Tage ist (spätestens also mit dem letzten Einsatz); werden sie einem Mitglied zugeordnet, wandern die Teilnahmen auf das Konto und die Person ohne Konto wird gelöscht. Beim Löschen des Kontos der Verwaltungsperson wird nur der Verweis „angelegt von“ geleert. Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `club_work_events`, `club_work_participations`, `club_work_signups`, `club_work_guests`, Spalte `clubs.WorkHoursTargetPerYear` |

### 2.4d Vereinsleben (Vereinstermine, Mitteilungen, Anwesenheit, öffentliche Seite)

| | |
|---|---|
| Zweck | Gemeinsamer Kalender mit Zu- und Absagen, Mitteilungen an Verein oder Gruppe, Übernahme eines besuchten Gruppentrainings ins eigene Tagebuch, öffentliche Seite des Vereins |
| Betroffene | Mitglieder und Personen mit einer Rolle im Verein, Mitglieder von Kursgruppen |
| Datenkategorien | Vereinstermin (Titel, Zeit, Ort, Notiz) und je Person Zu-/Absage mit Zeitpunkt; Mitteilung (Titel, Text, wichtig ja/nein, Zeitpunkt, Verfasser:in); Anwesenheit je Gruppentermin (Konto, wer abgehakt hat, ob übernommen oder verworfen); Einstellungen der öffentlichen Seite (Adresse, Kontaktzeile, Freigabe je Gruppe, Termin und Prüfung) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Funktionen des Vereins, die das Mitglied nutzt). Die öffentliche Seite enthält von sich aus keine personenbezogenen Daten; schreibt der Verein einen Namen in einen Text, verantwortet er das. |
| Empfänger | Vereinstermine: Verwaltung sieht nur die Zahl der Zu- und Absagen, keine Namen. Mitteilungen: Personen des Vereins bzw. Mitglieder und Trainer:innen der Gruppe. Anwesenheit: Trainer:innen der Gruppe und des Termins, Ausbildungswart:in, Verwaltung – nicht, ob die Person das Training übernommen hat. Öffentliche Seite und Einbettung: jede:r. Hosting-Dienstleister (Auftragsverarbeiter). |
| Drittland | nein (Cloudflare wie Abschnitt 3) |
| Besonderheit | Neue Mitteilungen und Absagen lösen Glocke und Push aus, als wichtig markierte zusätzlich eine E-Mail (2.5b); Meldung und Mail nennen Titel und Link, nicht den Text. Der Jahresbericht enthält nur Summen. |
| Löschfrist | Zu-/Absagen: mit dem Konto; beim Austritt werden die zu künftigen Terminen entfernt. Mitteilungen: 365 Tage nach dem Anlegen, auch gelöschte (`Aufbewahrungsfristen.MitteilungenTage`); bei Kontolöschung wird nur der Verweis auf die Verfasser:in geleert. Anwesenheit: mit dem Konto. Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `club_events`, `club_event_responses`, `club_announcements`, `group_training_attendances`, Spalten an `clubs`, `groups`, `club_events`, `club_exams` (öffentliche Seite) |

### 2.4e Mitgliederliste des Vereins (Auftragsverarbeitung)

Für diese Liste ist der **Verein** Verantwortlicher, der Betreiber von Dogity Auftragsverarbeiter
(Verzeichnis nach Art. 30 Abs. 2). Dafür braucht es mit jedem Verein, der sie nutzt, einen Vertrag
nach Art. 28 DSGVO.

| | |
|---|---|
| Zweck | Mitgliederverwaltung im Auftrag des Vereins |
| Betroffene | Mitglieder des Vereins, auch ohne Dogity-Konto |
| Datenkategorien | Mitgliedsnummer, Ein- und Austritt, Zugehörigkeit zu einer Familie, freie Notiz, je Jahr „Beitrag bezahlt“ (kein Betrag, kein Zahlungsweg); bei Personen ohne Konto Vor- und Nachname. Bewusst keine Anschrift, kein Geburtsdatum, kein Telefon, keine E-Mail. |
| Empfänger | Mitgliederverwaltung und Verwaltung (schreiben und lesen), Vorstand (liest); Hosting-Dienstleister als Unterauftragnehmer |
| Drittland | nein (Cloudflare wie Abschnitt 3) |
| Besonderheit | Import aus Excel oder CSV: Der Browser liest die Datei, die Zeilen gehen zur Prüfung an den Server, gespeichert wird erst beim Übernehmen. Der Export entsteht auf Knopfdruck für die Verwaltung. |
| Löschfrist | Austritt aus dem Verein in Dogity, Löschen des Kontos oder durch den Verein: sofort und endgültig. Personen ohne Konto spätestens, wenn der Austritt vor dem Beginn des drittletzten Kalenderjahres liegt (täglicher Lauf `ClubWorkRetention`). Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `club_member_records`, `club_member_fees` |

### 2.5 Sachkunde-Lernmodul und Benachrichtigungen

| | |
|---|---|
| Zweck | Lernfortschritt im Fragentrainer, Ergebnisse der Übungsprüfung (Verlauf „wie ist es zuletzt gelaufen?“), Hinweise innerhalb der App |
| Betroffene | Registrierte Nutzer:innen |
| Datenkategorien | je Frage: Lernfach, richtige/falsche Antworten, Zeitpunkte; je abgegebener Übungsprüfung (seit Fassung 0.39): Katalog, Zeitpunkt, erreichte und mögliche Punkte, bestanden ja/nein, Zahl der Fragen und der voll richtigen, Punkte je Themenkomplex, eine zufällige technische Abgabe-Kennung (seit Fassung 0.40, schließt die Doppelabgabe; ohne eigene Bedeutung). Die einzelnen Antworten werden **nicht** gespeichert; falsch beantwortete Fragen wirken wie eine falsche Antwort im Lernmodus (Fehlerspeicher in `quiz_masteries`). Benachrichtigungstexte mit Zeitpunkt und Lesestatus |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b |
| Besonderheit | Ohne Anmeldung ist die Übungsprüfung nutzbar, das Ergebnis wird dann nur angezeigt und nicht gespeichert (der Server hält keine Prüfung vor, die Abgabe wird bei Eingang gewertet). Die laufende Prüfung eines Browsers liegt nur im `sessionStorage` des Geräts und verlässt es nicht. „Lernstand zurücksetzen“ löscht die Prüfungsergebnisse **nicht**: Sie sind ein Verlauf, kein Lernstand; sie gehen mit der Kontolöschung. |
| Löschfrist | Lernfortschritt und Übungsprüfungen: bis zur Kontolöschung (endgültig, auch weich Gelöschtes); Teil des Datenexports („Sachkunde“ und „Uebungspruefungen“). Benachrichtigungen (`notifications`): 90 Tage nach dem Anlegen, gelesen oder nicht, werden sie endgültig entfernt (nächtlicher Hintergrunddienst `AufbewahrungBackgroundService`; Entscheidung des Betreibers vom 16.11.2026); bei Kontolöschung sofort. Sicherungen: siehe Abschnitt 2.6. |
| Tabellen | `quiz_masteries`, `quiz_exam_attempts`, `notifications` |

### 2.5a Kennzahlen der Plattform (nur Admin)

| | |
|---|---|
| Zweck | Beurteilen, ob Einladungen und Erststart wirken (neue Konten der letzten 30 Tage; wie viele davon einen Hund, einen Verein, ein Prüfungsziel haben oder über einen Vereinslink kamen; wie viele Konten aktiv sind) und - seit der Nutzungsstatistik (`/admin/statistik`, Abschnitt „Nutzung“) - ob und wie die App verwendet wird und was bisher gar nicht verwendet wird |
| Betroffene | registrierte Nutzer:innen |
| Datenkategorien | ausschließlich Zählungen, die bei Abruf aus bestehenden Beständen berechnet werden (Anlegedatum des Kontos, Besitz eines Hundes, Mitgliedschaft und deren Herkunft, Ziele, angelegte Trainings/Fährten). Es wird nichts zusätzlich erhoben, nichts im Browser gemessen, keine Dritten eingebunden. Die Nutzungsstatistik zählt zusätzlich aus bestehenden Beständen: Anlegezeitpunkte der Einträge je Funktion (Training, eingetragene Übungen, Fährte legen/ablaufen, Ziel, Plan, Pause, Gesundheit, Sachkunde-Antworten und -Prüfungen, Hundefoto, Mitbesitz, Trainer-Betreuung und -Rückmeldung, Termine, Zu-/Absagen, Gruppenanmeldungen, Vereinsbeitritt, Push), die abgeschalteten Module, die Sportart-Auswahl und die Zeitpunkte der Anmelde-Tokens. Ausgegeben werden nur Summen (Konten je Funktion, Einträge je Woche, Wochentag und Stunde, Konten je abgeschaltetem Modul); keine Ids, Namen oder Adressen verlassen den Dienst. Es gibt keine neue Datenart, keine Seitenaufrufzählung und keine längere Aufbewahrung. Dazu zeigt die Karte „App ausprobieren“ die Tageszählung der Gastzugänge aus 2.1a (nur Summen). |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f (Weiterentwicklung des Angebots); der Eingriff ist gering, weil nur Summen ausgegeben werden |
| Empfänger | Betreiber (Admin-Übersicht); keine Personenlisten |
| Drittland | nein |
| Definitionen (Nutzungsstatistik) | **Aktiv** = das Konto hat in den letzten 7/30/90 Tagen etwas angelegt (Zeitpunkt des Anlegens; Push einschalten und Anmeldungen auf Gruppenlisten zählen nicht). Je Funktion: Konten und Einträge der letzten 30 Tage, Konten insgesamt, Tag der letzten Nutzung. Wo eine Tabelle keine Person kennt, gilt die nächstliegende Zuordnung (Fährte und Ablauf: die Person des Trainings; Hundedaten ohne „angelegt von“: die Besitzer:innen des Hundes). Gelöschte Datensätze und Konten, die es nicht mehr gibt, zählen nicht. Wochen: Montag bis Sonntag, deutsche Zeit. **App geöffnet** (7/30 Tage) zählt Konten mit einem Anmelde-Token, der in dem Zeitraum entstand (bei Anmeldung und bei jeder Erneuerung der Sitzung, spätestens stündlich während der Nutzung). Die Zahl ist ein Richtwert und liegt eher zu niedrig: Öffnet jemand die App innerhalb der Gültigkeit des Zugangstokens (60 Minuten) erneut, entsteht kein neuer Token; reine Offline-Nutzung bleibt unsichtbar. Die Aufbewahrung der Tokens ändert sich dadurch nicht. |
| Löschfrist | keine eigene Speicherung - die Zahlen entstehen bei jedem Abruf neu |

### 2.5b E-Mail-Versand

| | |
|---|---|
| Zweck | Willkommensmail nach der Registrierung, Mail zum Zurücksetzen des Passworts, wichtige Benachrichtigungen (Einladungen in Verein, Gruppe, als Mit-Trainer:in einer Gruppe, zum Mitbesitz eines Hundes; Beitrittsanfragen an die Verantwortlichen und die Entscheidung darüber, angenommen/abgelehnt; als wichtig markierte Mitteilungen von Verein oder Gruppe, nur Titel und Link). Alles andere kommt nur als Benachrichtigung in der App bzw. als Push. Mails, Benachrichtigungen und Push werden in der Sprache der Empfänger:in geschrieben (Deutsch oder Englisch): Sie ist die Oberflächensprache, die bei der Registrierung gewählt war (gespeichert in `user_preferences.Locale`, bis die Person sie im Profil ändert); ohne gespeicherte Sprache gilt Deutsch. Schon verschickte Benachrichtigungen werden nicht nachträglich übersetzt. |
| Betroffene | Registrierte Nutzer:innen |
| Datenkategorien | E-Mail-Adresse (Empfänger), Vorname (Anrede), Sprache (nur zur Wahl der Textfassung), Inhalt der Mail: Text der Benachrichtigung (kann Namen von Vereinen, Gruppen, Hunden und der einladenden Person enthalten) bzw. der Link zum Zurücksetzen des Passworts. Absender- und Antwortadresse sind Adressen des Betreibers. |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Willkommens- und Passwort-Mail gehören zum Konto; Einladungen und Entscheidungen sind Teil der Vereins-/Gruppenfunktion). Die zusätzliche Mail zu Einladungen und Entscheidungen ist je Person unter Profil → Funktionen abschaltbar (`user_preferences.EmailNotifications`, Vorgabe ein); Willkommens- und Passwort-Mail sind davon unabhängig. Die Wahl liegt schon bei der Registrierung („Wichtiges auch per E-Mail“, vorausgewählt – das ist keine Einwilligung nach Art. 6 Abs. 1 lit. a, sondern eine Einstellung zu vertragsbezogenen Mitteilungen). Jede Benachrichtigungs- und die Willkommensmail enthält einen Abmelde-Link, der ohne Anmeldung wirkt und denselben Schalter auf „aus“ setzt (die Seite bietet „Wieder anmelden“). Der Link enthält nur eine signierte Kontokennung (ASP.NET-DataProtection, eigener Verwendungszweck, kein Ablauf), keine Daten im Klartext; die Passwort- und die Testmail haben keinen Abmelde-Link. |
| Empfänger | keiner außer dem Mailanbieter der Empfänger:in: Versand über den eigenen Mailserver (Container `mail`, Postfix + OpenDKIM) auf dem Server bei Contabo, kein Versanddienst. Contabo als Hoster (Auftragsverarbeiter, Abschnitt 3). |
| Drittland | nein; wohin der Mailanbieter der Empfänger:in die Mail speichert, liegt bei ihr |
| Besonderheit | Der Versand läuft nicht im Request, sondern über eine In-Memory-Warteschlange mit Hintergrunddienst: ein Wiederholungsversuch, dann wird die Mail verworfen. Es wird nichts dauerhaft gespeichert; bei einem Neustart verfällt, was noch in der Warteschlange lag. Im Log erscheinen weder Empfänger noch Inhalt noch Links (Ausnahme: Development, Textfassung des Platzhalter-Senders ohne SMTP). Ohne `Email:Smtp:Host` wird nichts versendet. Der Mailserver nimmt Mails nur aus dem internen Netz und nur mit Absender @dogity.net an, signiert sie mit DKIM und überträgt sie per TLS, wenn der Empfänger es anbietet. Beim Zurücksetzen des Passworts gilt unverändert: Die Antwort ist für vorhandene und unbekannte Adressen gleich. Ist kein Mailversand eingerichtet, benachrichtigt die App stattdessen die Admins. |
| Löschfrist | Die Warteschlange des Mailservers (Volume `mail-spool`) hält eine Mail bis zur Annahme beim Empfänger, höchstens 2 Tage (`maximal_queue_lifetime`), danach Rückläufer an den Absender und Löschung. Das Postfix-Protokoll (stdout → Container-Log) enthält Empfängeradresse, Message-ID, Zeitpunkt und Zustellstatus, keinen Inhalt und keinen Betreff; es rolliert wie alle Container-Logs (10 MB × 3, Abschnitt 2.6). |
| Tabellen | keine; Einstellung in `user_preferences` |

### 2.5c Push-Benachrichtigungen (Web Push)

| | |
|---|---|
| Zweck | Benachrichtigungen der App zusätzlich auf dem Handy oder Rechner anzeigen (auf dem iPhone nur für Dogity als Home-Bildschirm-App), mit Zahl am App-Symbol |
| Betroffene | Registrierte Nutzer:innen, die Push auf einem Gerät selbst einschalten |
| Datenkategorien | Je Gerät: Adresse beim Push-Dienst des Geräteherstellers (Endpoint, zugleich Kennung des Geräts), Schlüssel des Geräts zur Verschlüsselung (p256dh, auth), Kurzbezeichnung des Geräts (z. B. „iPhone (Safari)“, aus dem User-Agent gebildet, der selbst nicht gespeichert wird), Zeitpunkte von Anmeldung und letzter Zustellung. Inhalt einer Push-Nachricht: der Text der Benachrichtigung, Zieladresse, Anzahl ungelesener Meldungen. |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a (Einwilligung): Push beginnt erst mit „Einschalten“ und der Erlaubnis im Browser bzw. Betriebssystem, je Gerät, jederzeit widerrufbar (Ausschalten in der App oder Entzug der Erlaubnis im Gerät); § 25 Abs. 1 TDDDG (Zugriff auf Endeinrichtung) ebenso |
| Empfänger | Push-Dienst des Geräteherstellers bzw. Browser-Anbieters (Apple, Google, Mozilla, bei Edge Microsoft) – siehe Abschnitt 4. Er erhält die Geräteadresse und die Nachricht **Ende-zu-Ende verschlüsselt** (RFC 8291) und kann sie nicht lesen. Hosting-Dienstleister (Auftragsverarbeiter) für die Speicherung der Abos. |
| Drittland | **USA möglich** (Apple, Google, Microsoft; Mozilla: weltweit) – die Nachricht ist verschlüsselt, Metadaten (Geräteadresse, Zeitpunkt, IP des Servers) sind dem Dienst bekannt |
| Besonderheit | Der Server nimmt als Push-Adresse nur Adressen bekannter Push-Dienste an (https, feste Hostnamen), damit er nicht zu Anfragen an interne Adressen missbraucht werden kann. Höchstens 20 Geräte je Person. Meldet sich auf demselben Gerät eine andere Person an, gehört das Abo danach ihr; beim Abmelden entfernt die App das Abo des Geräts. Meldet der Push-Dienst ein Gerät als unbekannt (HTTP 404/410), wird es gelöscht. Nachricht höchstens einen Tag gültig. Schlüssel des Geräts stehen weder im Datenexport noch im Log. |
| Löschfrist | bis zum Ausschalten, Abmelden oder zur Kontolöschung; unbekannte Geräte beim nächsten Versand; bei Kontolöschung endgültig (`AccountDataService.PurgeAsync`), nicht nur ausgeblendet |
| Tabellen | `push_subscriptions` |

### 2.5c2 Automatische Erinnerungen (Termin, Fährte, Gesundheit, Rückmeldungen, Trainingstage, Wochenrückblick)

| | |
|---|---|
| Zweck | Erinnerungen und Meldungen, die der Server von sich aus als Meldung in der Glocke und – wo Push eingeschaltet ist (2.5c) – als Push schickt: (a) am Vortag ab 18 Uhr an einen Gruppentermin (Mitglieder der Gruppe; mit Zusage „du hast zugesagt“, ohne Antwort „kommst du?“, nach Absage nichts), ebenso an einen Vereinstermin (Personen des Vereins) und an einen Arbeitseinsatz (nur wer zugesagt hat); (b) etwa drei Stunden nach dem Legen an eine Fährte ohne gespeicherten Ablauf, solange die 24-Stunden-Frist läuft und der Hund nicht in einer Trainingspause ist (an die Person, die das Training eingetragen hat, sofern sie den Hund noch sehen darf); (c) an Trainer:innen mit betreuten Hunden eine Zusammenfassung, wie viele Trainings auf eine Rückmeldung warten (nur wenn mindestens eins wartet; Rhythmus wählen sie selbst); (d) an die Besitzer:innen und Mitbesitzer:innen eines Hundes: in den letzten 14 Tagen vor Ablauf einer eingetragenen Frist (Impfung gültig bis, Entwurmung nächste fällig) und am Tag selbst je einmal, bei einem Tierarzttermin am Vortag ab 18 Uhr; es erinnert nur der jüngste Eintrag je Art und Titel, Trainer:innen bekommen nichts; (e) an den selbst angegebenen Trainingstagen eines Hundes an Besitzer:innen und Mitbesitzer:innen eine Meldung mit bis zu zwei offenen Übungen aus dem Plan (`TrainingDay`: zwei Stunden vor der angegebenen Uhrzeit, sonst um 9 Uhr, höchstens eine am Tag, nur bis 20 Tage nach dem letzten Training oder dem Speichern der Tage, nicht in einer Trainingspause); (f) sonntags ab 18 Uhr ein Wochenrückblick mit Zahl und Dauer der Trainings (`WeeklyReview`), nur wenn in der Woche trainiert wurde. Dazu zwei Nachfragen ab 18 Uhr: einmalig, wenn vier Tage nach dem ersten Trainingstag kein zweiter eingetragen ist (`SecondTraining`, nicht bei gespeicherten Trainingstagen), und einmal je Pause, wenn für einen Hund drei Wochen lang kein Training eingetragen wurde (`TrainingBreak`); beide nicht bei Trainingspause und nie an Gastkonten. Dazu einmalig ein Anstoß zum ersten Training (`FirstTraining`): drei Tage nach dem ersten Hund ab 18 Uhr Ortszeit, wenn für keinen eigenen Hund ein Training eingetragen ist (nicht bei Trainingspause, nie an Gastkonten, nur für erste Hunde der letzten 30 Tage); kein eigener Schalter, je Konto nur einmal. Nie per E-Mail. Versand nur zwischen 8 und 22 Uhr in der Ortszeit der Empfänger:in. Der Text entsteht in der Sprache der Empfänger:in. |
| Betroffene | Registrierte Nutzer:innen (Gruppenmitglieder, Hundehalter:innen, Trainer:innen) |
| Datenkategorien | Einstellungen in `user_preferences` (die Schrittlänge für die Umrechnung der Fährtenlänge in Schritte steht als Zahl in `StepLengthCm`; die Zeitzone des Geräts steht als IANA-Kennung in `TimeZone` und bestimmt Tag, Fristen und Ruhezeiten je Person): sieben Schalter (Termine, Fährten, Gesundheit, Merkzettel fürs Training, Trainingstage samt der beiden Nachfragen, Wochenrückblick, Rückmeldungen), bei Trainer:innen Wochentage (Bitmaske) und Uhrzeit (volle Stunde). Merkzettel `sent_reminders`: Person, Art, Id des Termins bzw. der Fährte bzw. des Gesundheitseintrags bzw. des Hundes (Merkzettel; bei der Zusammenfassung leer) und bei der Zusammenfassung der Tag, bei Gesundheit der Tag der Frist bzw. des Termins, beim Merkzettel und bei der Trainingstag-Meldung der Trainingstag, dazu der Zeitpunkt – kein Text. Der Text selbst steht als gewöhnliche Benachrichtigung in der Glocke (2.5) und enthält Gruppenname, Hundename, Titel des Eintrags, Uhrzeit bzw. Frist oder die Anzahl, beim Merkzettel den (gekürzten) Text des ersten Eintrags, am Trainingstag bis zu zwei Übungsnamen, im Wochenrückblick Zahl und Dauer der Trainings. Ausgewertet werden dafür die Tage mit eingetragenem Training, eingetragene Trainingspausen und die angegebenen Trainingstage. |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Teil der Funktionen Gruppentermine, Fährte, Gesundheit, Trainerübersicht, Trainingstage, Wochenrückblick); jede Art außer dem einmaligen Anstoß ist einzeln unter Profil → Funktionen abschaltbar, Vorgabe an. Die Nachfrage, wenn länger kein Training eingetragen ist: Art. 6 Abs. 1 lit. f (Interesse, dass das Tagebuch weitergeführt wird); Widerspruch jederzeit, am einfachsten mit dem Schalter „Trainingstage“. Als Push zusätzlich die Einwilligung nach 2.5c. |
| Empfänger | wie Benachrichtigungen und Push (2.5, 2.5c); keine zusätzlichen Empfänger |
| Drittland | wie 2.5c, nur wenn Push eingeschaltet ist |
| Besonderheit | Hintergrunddienst `ErinnerungBackgroundService` prüft alle 10 Minuten; was fällig ist, bestimmen reine Regeln (`Erinnerungsregeln`), die Abfragen holen nur Termine des Folgetags, Fährten der letzten 30 Stunden, Fristen der nächsten 14 Tage (und Tierarzttermine des Folgetags) und Trainer:innen mit Betreuungen. Das Modul „Gesundheit“ abgeschaltet = keine Gesundheitserinnerung. Der eindeutige Index auf `sent_reminders` (Person, Art, Bezug, Tag) verhindert Doppelversand bei Neustart und mehreren Instanzen: Der Eintrag wird vor dem Versand gespeichert („höchstens einmal“). Die Zusammenfassung zählt wie die Zahl auf der Trainer-Übersicht. Die Gesundheitsangabe der Trainingspause fließt nur als „pausiert: ja/nein“ in die Entscheidung, nie in einen Text. |
| Löschfrist | Merkzettel nach 60 Tagen (Aufräumen bei jedem Lauf, endgültig gelöscht); bei Kontolöschung sofort und endgültig (`AccountDataService.PurgeAsync`, auch weich gelöschte). Die Einstellungen gehen mit der Zeile in `user_preferences`. Der Datenexport enthält Einstellungen und Merkzettel (Auskunft nach Art. 15/20). |
| Tabellen | `sent_reminders`; Einstellungen in `user_preferences` (`ReminderSessions`, `ReminderTracks`, `ReminderHealth`, `ReminderTrainingNotes`, `ReminderTrainingDays`, `ReminderWeeklyReview`, `ReminderTrainerSummary`, `TrainerSummaryDays`, `TrainerSummaryHour`) |

### 2.5d Kontakt per E-Mail (info@dogity.net)

| | |
|---|---|
| Zweck | Anfragen, Fehlermeldungen und Wünsche an den Betreiber beantworten; Antworten auf Mails der App (Reply-To) |
| Betroffene | alle, die an info@dogity.net schreiben |
| Datenkategorien | Absenderadresse, Name (soweit angegeben), Inhalt der Nachricht, Kopfzeilen |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f (Anfragen beantworten); bei Fragen zum eigenen Konto lit. b |
| Empfänger | Cloudflare (Email Routing, nimmt die Mail für dogity.net an und leitet sie weiter, ohne sie zu speichern); E-Mail-Anbieter des persönlichen Postfachs des Betreibers |
| Drittland | **USA möglich** (Cloudflare, unter dem EU-U.S. Data Privacy Framework zertifiziert, Art. 45) |
| Löschfrist | nach Erledigung, sofern keine Aufbewahrungspflicht besteht |
| Tabellen | keine - nichts davon landet in der Datenbank |

### 2.6 Betrieb der Server

| | |
|---|---|
| Zweck | Auslieferung der Seite, Betrieb, Fehlersuche, Abwehr von Angriffen |
| Betroffene | alle Besucher:innen |
| Datenkategorien | IP-Adresse, Zeitpunkt, aufgerufene Adresse, Browserkennung; kurzzeitige Zählung der Anmeldeversuche und der Aufrufe von Vereins-Einladungslinks je IP; seit Fassung 0.49 Betriebsprotokoll-Zeilen „Sitzung: …“ mit interner Konto-Id und Grund bei Anmeldung und abgelehnter Sitzungserneuerung (ohne IP, E-Mail, Token, Hash) |
| Empfänger | Cloudflare als vorgeschalteter Proxy (alle Anfragen, TLS endet dort), Contabo als Hoster |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f |
| Besonderheit | keine Zusammenführung der Verbindungsdaten mit Kontodaten, keine Auswertung des Nutzungsverhaltens; die „Sitzung:“-Zeilen dienen nur der Fehlersuche bei Abmeldungen |
| Löschfrist | Container-Logs rollieren (10 MB × 3 je Dienst); Sicherungen gestaffelt 14/14/70/400 Tage (siehe Abschnitt 5) |

---

## 3. Auftragsverarbeiter (Art. 28)

| Dienstleister | Leistung | Vertrag | Drittland |
|---|---|---|---|
| Contabo GmbH, München | Server, Datenbank, laufender Betrieb | AV-Vertrag abgeschlossen (2026-11-06) | nein (Standort Deutschland) |
| Cloudflare, Inc. | Auslagerung der verschlüsselten Datenbanksicherungen (R2) | AV-Vertrag erforderlich (Cloudflare DPA) | Bucket fest auf EU-Jurisdiktion gestellt; Endpunkt `.eu.r2.cloudflarestorage.com` |
| Cloudflare, Inc. | Vorgeschalteter Proxy für alle vier Domains: TLS, Abwehr von Angriffen und Bots, Weiterleitung an den Server. Fügt nach Dashboard-Einstellung ein Bot-Prüfskript, E-Mail-Verschleierung und Network Error Logging hinzu | derselbe AV-Vertrag (Cloudflare DPA) | **USA möglich** – Anfragen laufen meist über ein nahes Rechenzentrum; Cloudflare ist unter dem EU-U.S. Data Privacy Framework zertifiziert (Art. 45) |

Zum dritten Eintrag, am 2026-09-21 nachgetragen: Die DNS-Namen zeigen auf
Cloudflare, nicht auf den Server (Antworten tragen `cf-ray`). Damit läuft jede
Anfrage samt Passwort beim Anmelden durch dieses Netz. Die erste Fassung der
Datenschutzerklärung kannte Cloudflare nur als Sicherungsspeicher.

Zur Einordnung des Sicherungs-Eintrags: Die Sicherungen sind bereits auf dem
Server asymmetrisch verschlüsselt, bevor sie übertragen werden. Der private
Schlüssel liegt ausschließlich beim Verantwortlichen, nicht auf dem Server und
nicht beim Speicheranbieter - Cloudflare verwahrt damit einen Datenbestand,
den es nicht lesen kann. Das ersetzt den AV-Vertrag nicht, senkt aber das
Risiko erheblich.

**Offen:** Abschluss bzw. Nachweis der AV-Verträge (Contabo, Cloudflare)
dokumentieren.

Zum Mailversand, entschieden 2026-10-15: kein Versanddienst (Brevo verworfen),
sondern ein eigener Mailserver auf dem Contabo-Server - damit kein weiterer
Auftragsverarbeiter. Eingehende Mails an info@dogity.net laufen über
Cloudflare Email Routing (vom Cloudflare-DPA erfasst) in das persönliche
Postfach des Betreibers; siehe Abschnitt 2.5d. Der Anbieter dieses Postfachs
wird bewusst nicht öffentlich genannt (Entscheidung des Betreibers
2026-10-15); die Datenschutzerklärung nennt die Kategorie (Art. 13 Abs. 1 lit. e).

---

## 4. Eigenständig Verantwortliche (keine Auftragsverarbeitung)

| Stelle | Wann | Was fließt | Drittland |
|---|---|---|---|
| OpenStreetMap Foundation | Vektorkacheln der Karte (Standardansicht); das Gerät zeichnet die Karte selbst, Schriften und Symbole liefert Dogity | IP-Adresse und Kartenausschnitt, direkt vom Gerät | UK (Angemessenheitsbeschluss) |
| Esri | Luftbild-Kacheln, nur bei aktiv gewähltem Luftbild | IP-Adresse und Kartenausschnitt, direkt vom Gerät | **USA** |
| komoot GmbH (Photon) | Ortssuche | Suchbegriff, ggf. Umkreis-Koordinaten – **vom Server**, ohne Nutzer-IP | nein |
| Open-Meteo | Wetter zu Ort und Zeitpunkt; bei Fährte, Schweißfährte und Trail Regen und Temperatur für den Zeitraum zwischen Legen und Suchen | Koordinaten und Datum bzw. Zeitraum – **vom Server**, ohne Nutzer-IP | nein |
| Push-Dienste der Geräte-/Browserhersteller: Apple (`*.push.apple.com`), Google (`fcm.googleapis.com`), Mozilla (`*.push.services.mozilla.com`), Microsoft (`*.notify.windows.com`) | Zustellung von Push-Nachrichten an Geräte, die Push eingeschaltet haben (Abschnitt 2.5c); der Dienst gehört zu dem Gerät/Browser, das die Person nutzt, und wird von diesem ausgewählt – Dogity schickt an die Adresse, die das Gerät nennt | Geräteadresse (Endpoint), Zeitpunkt und Größe der Nachricht; der Inhalt ist Ende-zu-Ende verschlüsselt und für den Dienst nicht lesbar – **vom Server** | Apple, Google, Microsoft: **USA möglich**; Mozilla: weltweit |
| Ko-fi | nur ausgehender Verweis | nichts, solange der Link nicht angeklickt wird | USA (erst nach Klick) |

**Offen:** Für Esri prüfen, ob eine Teilnahme am EU-U.S. Data Privacy Framework
besteht. Falls nicht, Luftbild-Anbieter wechseln oder das Umschalten an eine
Einwilligung koppeln. Bis dahin mindert die Voreinstellung das Risiko: Die
Karte startet immer mit OpenStreetMap, das Luftbild lädt erst auf aktive
Auswahl.

---

## 5. Technische und organisatorische Maßnahmen (Art. 32)

- TLS für alle Verbindungen, HSTS, automatische Zertifikate über Let's Encrypt
- Passwörter nur als Hash (ASP.NET Core Identity)
- Kurzlebige Access-Tokens (60 Minuten), rotierende Refresh-Tokens mit
  Wiederverwendungserkennung (eine verlorene Antwort wird bis zu 7 Tage
  toleriert), serverseitig widerrufbar
- Content-Security-Policy durchsetzend, `frame-ancestors 'none'`,
  `X-Content-Type-Options`, Referrer-Policy
- Rate-Limit auf den Anmeldewegen (10 Anfragen/Minute je IP; Token-Erneuerung
  mit eigenem, weiterem Topf). Die IP ist die echte Client-Adresse: Caddy
  vertraut nur den Adressbereichen von Cloudflare und reicht CF-Connecting-IP
  weiter
- Sperre nach fünf falschen Passwörtern - auch bei den Passwortabfragen im
  Profil (E-Mail ändern, Passwort ändern, Konto löschen)
- Passwort ändern oder zurücksetzen beendet alle anderen Sitzungen
- Zugriffsprüfung auf Datenebene: jeder Abruf ist an Besitz oder eine
  ausdrückliche Trainerzuordnung gebunden
- Eine Trainerzuordnung setzt eine Gruppenmitgliedschaft voraus, der die
  betroffene Person selbst zugestimmt hat (eigene Anfrage oder angenommene
  Einladung); sie wird benachrichtigt und beendet die Zuordnung durch Verlassen
  der Gruppe
- Getrennte Datenbanken für Test und Produktion, eigene Rollen; die Datenbank
  ist nicht nach außen veröffentlicht (nur im internen Docker-Netz erreichbar)
- Tägliche Sicherung der Produktionsdatenbank, asymmetrisch verschlüsselt
  (öffentlicher Schlüssel auf dem Server, privater Schlüssel nur beim
  Verantwortlichen), ausgelagert in einen EU-Speicher
- Aufbewahrung der Sicherungen gestaffelt: 14 Tage lokal, ausgelagert 14 Tage
  (täglich), 70 Tage (wöchentlich), 400 Tage (monatlich); gelöscht wird über
  Lifecycle-Regeln des Speichers, die auch dann greifen, wenn das
  Sicherungsskript ausfällt

---

## 6. Betroffenenrechte – technische Umsetzung

| Recht | Umsetzung |
|---|---|
| Auskunft und Übertragbarkeit (Art. 15, 20) | `GET /api/profile/export`, in der App unter Profil → „Daten & Konto“ → „Meine Daten herunterladen“; enthält auch die Geräte mit Push (Bezeichnung und Zeitpunkte, ohne Adresse und Schlüssel), die Einstellung zu E-Mails, die Einstellungen der Erinnerungen und die versendeten Erinnerungen (Art, Bezug, Zeitpunkt) |
| Löschung (Art. 17) | `DELETE /api/profile` mit Passwortbestätigung, in der App unter Profil → „Daten & Konto“ → „Konto löschen“; entfernt die Fachdaten und anschließend das Konto |
| Berichtigung (Art. 16) | Profil, Hunde- und Trainingsbearbeitung in der App |
| Arbeitseinsätze (2.4c) | Der Datenexport enthält die eigenen Teilnahmen (Verein, Datum, Titel, Minuten). Die Löschung des Kontos löst die Teilnahmen von der Person. Berichtigung und Widerspruch über die Verwaltung des Vereins (Austragen). Personen ohne Konto sind vom Export nicht betroffen (kein Konto). |
| Vereinsleben und Mitgliederliste (2.4d, 2.4e) | Der Datenexport enthält die eigenen Antworten zu Vereinsterminen und Arbeitseinsätzen, selbst geschriebene Mitteilungen, Anwesenheiten, die verknüpfte Kursanmeldung und die eigenen Angaben aus der Mitgliederliste samt Notiz und Beitragsjahren. Personen ohne Konto wenden sich an den Verein. |
| Meldungen zu Prüfungen (2.4b) | Der Datenexport enthält die eigenen Meldungen (Verein, Datum, Ordnung, Hund, Ergebnis, Punkte, Bemerkung), nicht die Gastdaten (Daten der Gäste). Die Löschung des Kontos anonymisiert die Einträge. Berichtigung und Widerspruch über den Verein (Prüfungsleitung). |
| Angemeldete ohne Konto (2.4a) | Auskunft, Berichtigung, Löschung formlos beim Verein oder per E-Mail an den Betreiber; die Trainer:innen bearbeiten und löschen Anmeldungen in der App (Trainer-Seite der Gruppe). Es gibt keinen Selbstbedienungs-Zugang, weil es kein Konto gibt. |
| Einschränkung, Widerspruch (Art. 18, 21) | formlos per E-Mail |

---

## 7. Datenschutz-Folgenabschätzung (Art. 35)

Nicht erforderlich. Es werden keine besonderen Kategorien nach Art. 9
verarbeitet, es findet keine systematische Bewertung von Personen und keine
umfangreiche Beobachtung öffentlich zugänglicher Bereiche statt. Die
Standortdaten entstehen ausschließlich durch eine vom Nutzer selbst gestartete,
zeitlich begrenzte Aufzeichnung.

Diese Einschätzung ist neu zu treffen, falls eine Hintergrundaufzeichnung,
eine automatische Standorterfassung oder eine Auswertung über mehrere Personen
hinweg dazukommt.
