namespace Dogity.Application.Account;

/// <summary>
/// Der Datenexport nach Art. 15/20 DSGVO.
///
/// Die Feldnamen sind hier - anders als im Rest der API - deutsch. Das ist
/// kein Ausrutscher: Diese Datei ist die einzige Antwort der Schnittstelle,
/// die ein Mensch ohne Entwicklerkenntnisse liest. "Auskunft in verständlicher
/// Form" (Art. 12 Abs. 1) heißt bei einer JSON-Datei genau das - wer sie
/// öffnet, soll sehen, was über ihn gespeichert ist, ohne ein Wörterbuch.
/// </summary>
public record AccountExportDto(
    string Hinweis,
    DateTimeOffset ErstelltAm,
    KontoExportDto Konto,
    EinstellungenExportDto? Einstellungen,
    IReadOnlyList<HundExportDto> Hunde,
    IReadOnlyList<TrainingExportDto> Trainings,
    IReadOnlyList<FaehrteExportDto> Faehrten,
    IReadOnlyList<ZielExportDto> Ziele,
    IReadOnlyList<VereinExportDto> Vereine,
    IReadOnlyList<GruppeExportDto> Gruppen,
    IReadOnlyList<SachkundeExportDto> Sachkunde,
    IReadOnlyList<UebungspruefungExportDto> Uebungspruefungen,
    IReadOnlyList<BenachrichtigungExportDto> Benachrichtigungen,
    IReadOnlyList<TerminzusageExportDto> Terminzusagen,
    IReadOnlyList<PushGeraetExportDto> PushGeraete,
    IReadOnlyList<TrainingspauseExportDto> Trainingspausen,
    IReadOnlyList<ErinnerungExportDto> ErinnerungenVersendet,
    // Am Ende mit Vorgabe, wie die übrigen später hinzugekommenen Teile: bestehende Aufrufer bleiben gültig.
    IReadOnlyList<GesundheitseintragExportDto>? Gesundheit = null,
    IReadOnlyList<PruefungsmeldungExportDto>? Pruefungsmeldungen = null,
    IReadOnlyList<ArbeitseinsatzExportDto>? Arbeitseinsaetze = null,
    IReadOnlyList<MerkzettelExportDto>? Merkzettel = null,
    IReadOnlyList<TrainingsrhythmusExportDto>? Trainingsrhythmen = null,
    IReadOnlyList<VereinsterminZusageExportDto>? Vereinstermine = null,
    IReadOnlyList<MitteilungExportDto>? Mitteilungen = null,
    IReadOnlyList<GruppenanwesenheitExportDto>? Gruppenanwesenheit = null,
    IReadOnlyList<KursanmeldungExportDto>? Kursanmeldungen = null,
    IReadOnlyList<ArbeitszusageExportDto>? Arbeitszusagen = null,
    IReadOnlyList<MitgliedsdatenExportDto>? Mitgliedsdaten = null,
    IReadOnlyList<VereinsantragExportDto>? Vereinsantraege = null,
    IReadOnlyList<GruppentrainerExportDto>? Gruppentrainer = null,
    IReadOnlyList<BetreuungExportDto>? Betreuungen = null);

/// <summary>Mein Antrag, einen Verein anzulegen.</summary>
public record VereinsantragExportDto(
    string Name,
    string? Beschreibung,
    string Status,
    DateTimeOffset BeantragtAm,
    DateTimeOffset? EntschiedenAm,
    string? Begruendung);

/// <summary>Eine Gruppe, die ich als Trainer:in führe.</summary>
/// <param name="Rolle">"Hauptverantwortlich", "Trainer:in" oder "eingeladen".</param>
public record GruppentrainerExportDto(string Gruppe, string Rolle, DateTimeOffset Seit);

/// <summary>Eine Betreuung, in der ich Trainer:in oder betreutes Mitglied bin - ohne Namen der anderen Person, wie bei der Trainer-Rückmeldung.</summary>
public record BetreuungExportDto(string MeineRolle, Guid HundId, DateOnly Seit);

public record KontoExportDto(
    Guid Id,
    string Vorname,
    string Nachname,
    string EMail,
    string? AvatarUrl);

public record EinstellungenExportDto(
    string? Sprache,
    string? Land,
    string? Schriftgroesse,
    IReadOnlyList<string> AusgeblendeteModule,
    IReadOnlyList<Guid> GewaehlteSportarten,
    bool WichtigesPerEMail = true,
    bool ErinnerungTermine = true,
    bool ErinnerungFaehrten = true,
    bool ErinnerungRueckmeldungen = true,
    IReadOnlyList<string>? RueckmeldungenWochentage = null,
    int RueckmeldungenUhrzeit = 18,
    bool ErinnerungGesundheit = true,
    // Schrittlänge in cm für die Umrechnung der Fährtenlänge in Schritte; null = Standard.
    int? SchrittlaengeCm = null,
    bool ErinnerungMerkzettel = true,
    bool FarbsichereDarstellung = false,
    // Zeitzone des Geräts (IANA-Kennung); null = Vereinszeit (Europe/Berlin).
    string? Zeitzone = null,
    // Gewählte Einträge der unteren Leiste am Telefon; null = Vorgabe.
    IReadOnlyList<string>? UntereLeiste = null,
    bool ErinnerungTrainingstage = true,
    bool ErinnerungWochenrueckblick = true);

/// <summary>
/// Eine versendete Erinnerung - der Merkzettel gegen Doppelversand. Der Text steht
/// unter Benachrichtigungen; hier nur, wofür und wann.
/// </summary>
/// <param name="Art">"Termin am Vortag", "Fährte nicht abgelaufen", "Offene Rückmeldungen", "Gesundheit: Frist in 14 Tagen", "Gesundheit: Frist heute", "Tierarzttermin morgen" oder "Merkzettel vor dem Training".</param>
/// <param name="Bezug">Id des Termins bzw. der Fährte bzw. des Hundes (Merkzettel, Trainingspause); bei den offenen Rückmeldungen, Trainingstag, zweitem Training und Wochenrückblick leer.</param>
/// <param name="Tag">Bei den offenen Rückmeldungen, dem Merkzettel, Trainingstag und Wochenrückblick: der Tag, für den sie versendet wurde; bei der Trainingspause der Tag des letzten Trainings.</param>
public record ErinnerungExportDto(string Art, Guid? Bezug, DateOnly? Tag, DateTimeOffset VersendetAm);

/// <summary>
/// Ein Gerät, das Push-Benachrichtigungen bekommt. Bewusst nur Bezeichnung und
/// Zeitpunkte: Die Adresse beim Push-Dienst und die Schlüssel des Geräts sind
/// technische Zugangsdaten, keine Auskunft - wer sie hat, könnte Nachrichten
/// an das Gerät senden.
/// </summary>
public record PushGeraetExportDto(string? Geraet, DateTimeOffset AngemeldetAm, DateTimeOffset? ZuletztZugestellt);

public record HundExportDto(
    Guid Id,
    string Name,
    string? Rasse,
    DateOnly? Geburtstag,
    string Geschlecht,
    string? Notizen,
    string? BildUrl,
    bool HatHochgeladenesBild,
    DateTimeOffset? ArchiviertAm,
    string MeineRolle,
    DateTimeOffset AngelegtAm);

/// <summary>
/// Eine Trainingspause eines meiner Hunde (auch der geteilten). Grund und
/// Notiz stehen drin: Für Besitzer:innen sind sie sichtbar, und es sind ihre
/// eigenen Angaben zum Hund.
/// </summary>
public record TrainingspauseExportDto(
    Guid HundId,
    string Grund,
    DateOnly Von,
    DateOnly? Bis,
    string? Notiz,
    DateTimeOffset AngelegtAm);

/// <summary>
/// Ein Gesundheitseintrag eines meiner Hunde (auch der geteilten): Impfung, Entwurmung,
/// Parasitenschutz, Tierarzttermin oder Sonstiges. Daten über das Tier, die Besitzer:innen
/// selbst eingetragen haben.
/// </summary>
/// <param name="Art">"Impfung", "Entwurmung", "Parasitenschutz", "Tierarzttermin", "Gewicht" oder "Sonstiges".</param>
/// <param name="Datum">Gegeben am bzw. Tag des Termins.</param>
/// <param name="GueltigBis">Gültig bis bzw. nächste fällig; beim Tierarzttermin leer.</param>
public record GesundheitseintragExportDto(
    Guid HundId,
    string Art,
    string Titel,
    DateOnly Datum,
    TimeOnly? Uhrzeit,
    DateOnly? GueltigBis,
    string? Notiz,
    DateTimeOffset AngelegtAm,
    decimal? GewichtKg = null);

/// <summary>
/// Ein Eintrag auf dem Merkzettel eines meiner Hunde ("das machen wir nächstes Training"), den ich selbst gemerkt
/// habe - mit den erledigten.
/// </summary>
/// <param name="Uebung">Name der verknüpften Übung aus dem Katalog, falls gewählt.</param>
/// <param name="Ziel">"Nächstes Training", "Nächste Woche" oder "Datum".</param>
/// <param name="Datum">Gewählter Tag bzw. Montag der Folgewoche; sonst leer.</param>
public record MerkzettelExportDto(
    Guid HundId,
    string Text,
    string? Uebung,
    string Ziel,
    DateOnly? Datum,
    DateTimeOffset? ErledigtAm,
    DateTimeOffset AngelegtAm,
    TimeOnly? Uhrzeit = null);

/// <summary>Wann einer meiner Hunde meistens trainiert (Angabe für den Merkzettel).</summary>
public record TrainingsrhythmusExportDto(Guid HundId, IReadOnlyList<string> Wochentage, int? Uhrzeit);

/// <summary>
/// Eine Meldung zu einem Prüfungstag des Vereins, die die Prüfungsleitung für einen eigenen Hund eingetragen hat.
/// Gäste stehen nicht hier: Sie sind Daten der Gäste, nicht dieser Person.
/// </summary>
/// <param name="Ergebnis">"offen", "bestanden", "nicht bestanden" oder "nicht angetreten".</param>
public record PruefungsmeldungExportDto(
    string Verein,
    DateOnly Datum,
    string Ordnung,
    Guid? HundId,
    string Ergebnis,
    int? Punkte,
    string? Bemerkung,
    IReadOnlyList<UebungPunkteExportDto>? Einzelpunkte = null);

/// <summary>Punkte einer Übung im Prüfungsergebnis (Paket PE1).</summary>
public record UebungPunkteExportDto(string Uebung, int Punkte);

/// <summary>Eine Teilnahme an einem Arbeitseinsatz des Vereins, die die Verwaltung für diese Person eingetragen hat.</summary>
/// <param name="Minuten">Die Minuten, die zählen (die abweichenden, sonst die Dauer des Einsatzes).</param>
public record ArbeitseinsatzExportDto(string Verein, DateOnly Datum, string Titel, int Minuten);

/// <summary>Die eigene Zu- oder Absage zu einem vereinsweiten Termin (Vereinskalender).</summary>
/// <summary>Eine Mitteilung, die die Person an Verein oder Gruppe geschrieben hat (<c>Gruppe</c> leer = ganzer Verein).</summary>
public record MitteilungExportDto(string Verein, string? Gruppe, string Titel, string Text, bool Wichtig, DateTimeOffset Datum);

/// <summary>Als anwesend abgehakt im Gruppentraining; <paramref name="Uebernommen"/>: als Training ins Tagebuch übernommen.</summary>
public record GruppenanwesenheitExportDto(string Gruppe, DateTimeOffset Beginn, bool Uebernommen);

/// <summary>Eine Kursanmeldung, die die Person über den persönlichen Link mit ihrem Konto verknüpft hat (ohne Telefon und Notiz).</summary>
public record KursanmeldungExportDto(string? Verein, string Gruppe, DateTimeOffset Angemeldet, string Rufname);

/// <summary>Eine Zu- oder Absage zu einem Arbeitseinsatz (reine Planung, nicht die abgehakten Stunden).</summary>
public record ArbeitszusageExportDto(string Verein, string Titel, DateOnly Datum, bool Zugesagt, DateTimeOffset AntwortAm);

/// <summary>Die Stammdaten der Vereinsliste (VL8) in einem Verein: Nummer, Ein- und Austritt, Familie (Name des Hauptmitglieds bzw. "Hauptmitglied"), Notiz der Verwaltung und die Jahre, in denen der Beitrag als bezahlt vermerkt ist.</summary>
public record MitgliedsdatenExportDto(string Verein, string? Mitgliedsnummer, DateOnly? Eintritt, DateOnly? Austritt, string? Familie, string? Notiz = null, IReadOnlyList<int>? BeitragBezahltJahre = null);

public record VereinsterminZusageExportDto(string Verein, string Titel, DateTimeOffset Beginn, bool Zugesagt, DateTimeOffset AntwortAm);

public record TrainingExportDto(
    Guid Id,
    Guid HundId,
    DateOnly Datum,
    TimeOnly? Uhrzeit,
    int DauerMinuten,
    string? Ort,
    double? Breitengrad,
    double? Laengengrad,
    double? TemperaturC,
    int? LuftfeuchteProzent,
    double? WindKmh,
    string? Notizen,
    string? TrainerRueckmeldung,
    IReadOnlyList<TrainingsuebungExportDto> Uebungen,
    // Die eigene Antwort auf die Trainer-Rückmeldung (Danke/Verstanden, Rückfrage).
    string? ReaktionAufRueckmeldung = null,
    string? RueckfrageZurRueckmeldung = null,
    DateTimeOffset? RueckfrageAm = null,
    // Wann die Trainer:in das Training als erledigt abgehakt hat.
    DateTimeOffset? VonTrainerAbgehaktAm = null,
    string? VerfassungDesHundes = null,
    int? UebungenOhneBelohnung = null);

public record TrainingsuebungExportDto(
    string Uebung,
    int Bewertung,
    bool Gelungen,
    string? Notizen,
    int? TrainerBewertung,
    string? TrainerNotiz);

/// <summary>
/// Eine aufgezeichnete Fährte samt Einzelpunkten. Die Punkte sind der
/// datenschutzrechtlich empfindlichste Teil der App - sie zeigen auf wenige
/// Meter genau, wo jemand wann unterwegs war. Deshalb stehen sie vollständig
/// im Export und nicht nur als Zusammenfassung.
/// </summary>
public record FaehrteExportDto(
    Guid Id,
    Guid TrainingId,
    DateOnly Datum,
    double? LaengeMeter,
    int? AlterMinuten,
    string? Untergrund,
    string? Kommentar,
    // Mantrailing: Spurart "Faehrte", "Mantrailing" oder "Schweissfaehrte" und die Angaben zum Trail. Bei einem
    // Mantrailing-Trail ist AlterMinuten das Trailalter.
    string Spurart,
    bool Doppelblind,
    bool NegativTrail,
    string? Geruchsartikel,
    IReadOnlyList<GpsPunktExportDto> Punkte,
    IReadOnlyList<AblaufExportDto> Ablaeufe,
    // Bewusst schwere Übungsfährte: zählt nicht in die Entwicklung des Hundes.
    bool NichtInDerEntwicklung,
    // Bodenzustand beim Legen (Mehrfachauswahl als Text).
    string? Bodenzustand = null,
    // Schweißfährte: Verfahren, Wildart, Schweißmenge (ml) und Mindest-Stehzeit (Stunden).
    string? Verfahren = null,
    string? Wildart = null,
    int? SchweissMl = null,
    int? StehzeitStunden = null,
    // Fährte: die beim Legen gewählte Prüfungsstufe (Kennung des Leitfadens, z. B. "igp1").
    string? Pruefungsstufe = null);

public record GpsPunktExportDto(
    double Breitengrad,
    double Laengengrad,
    DateTimeOffset Zeitpunkt,
    double? GenauigkeitMeter,
    string Art,
    string? Beschriftung,
    // Nur bei den Markern der gelegten Fährte: Id (worauf sich Gegenstandsergebnisse im Ablauf
    // beziehen) und das Material eines Gegenstands.
    Guid? Id,
    string? Material);

public record AblaufExportDto(
    Guid Id,
    double? LaengeMeter,
    double? MittlereAbweichungMeter,
    double? AufDerFaehrteProzent,
    int? GegenstaendeGefunden,
    // Mantrailing: Ergebnis des Laufs (bei einem Negativ-Trail: korrekt angezeigt).
    bool? PersonGefunden,
    string? Anzeigeverhalten,
    IReadOnlyList<GpsPunktExportDto> Punkte,
    // Fährte: was der Hund mit den Gegenständen gemacht hat (verwiesen, aufgenommen, überlaufen).
    IReadOnlyList<GegenstandsErgebnisExportDto> Gegenstaende,
    // Aufgezeichnet (Recorded) oder aus einer GPX-Datei übernommen (GpxImport).
    string Quelle = "Recorded");

public record GegenstandsErgebnisExportDto(Guid PunktId, string Ergebnis);

public record ZielExportDto(
    Guid Id,
    Guid HundId,
    DateOnly Zieldatum,
    string Status,
    string? Notizen,
    DateTimeOffset? PlanErzeugtAm,
    IReadOnlyList<PlanUebungExportDto> Planuebungen,
    // Prüfungsergebnis eines erreichten Ziels (Goal.ExamDate/ExamScore/ExamNote).
    DateOnly? Pruefungstag = null,
    int? Punkte = null,
    string? Pruefungsnotiz = null,
    IReadOnlyList<UebungPunkteExportDto>? Einzelpunkte = null,
    string? Sportart = null,
    string? Pruefungsordnung = null);

public record PlanUebungExportDto(
    int Woche,
    int Tag,
    string Uebung,
    int Wiederholungen,
    bool Ruhewoche);

public record VereinExportDto(
    Guid VereinId,
    string Verein,
    string Status,
    DateTimeOffset BeantragtAm,
    DateTimeOffset? EntschiedenAm,
    string Vereinsrollen,
    string Herkunft);

public record GruppeExportDto(
    Guid GruppeId,
    string Gruppe,
    string Rolle,
    string Status,
    DateTimeOffset BeigetretenAm);

public record SachkundeExportDto(
    Guid FrageId,
    string Fragenkatalog,
    int Fach,
    int Richtig,
    int Falsch,
    DateTimeOffset? ZuletztBeantwortet);

/// <summary>Ein gespeichertes Ergebnis einer Sachkunde-Übungsprüfung.</summary>
public record UebungspruefungExportDto(
    string Fragenkatalog,
    DateTimeOffset AbgegebenAm,
    int Punkte,
    int HoechstePunkte,
    bool Bestanden,
    int Fragen,
    int Richtig,
    IReadOnlyList<UebungspruefungKomplexExportDto> Komplexe);

public record UebungspruefungKomplexExportDto(string Komplex, int Punkte, int HoechstePunkte);

public record BenachrichtigungExportDto(
    DateTimeOffset Zeitpunkt,
    string Text,
    bool Gelesen);

/// <summary>Die eigene Zu- oder Absage zu einem Gruppentermin.</summary>
public record TerminzusageExportDto(
    Guid TerminId,
    string Gruppe,
    DateTimeOffset Beginn,
    bool Zugesagt,
    DateTimeOffset AntwortAm);
