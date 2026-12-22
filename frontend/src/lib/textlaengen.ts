/**
 * Höchstlängen der Freitexte - dieselben Zahlen wie die Spalten im Backend
 * (EF-Konfigurationen in Dogity.Infrastructure/Persistence/Configurations).
 *
 * Als maxLength am Eingabefeld: Mehr lässt sich gar nicht erst eintippen.
 * Vorher antwortete der Server auf einen zu langen Text mit einem 500er -
 * und ein offline erfasster Eintrag mit zu langer Notiz hielt die
 * Warteschlange dauerhaft auf, samt allen Fährten dahinter.
 */
export const TEXTLAENGE = {
  /** TrainingSession.Notes */
  trainingsNotiz: 4000,
  /** TrainingExercise.Notes */
  uebungsNotiz: 2000,
  /** TrainingSession.TrainerFeedback */
  trainerRueckmeldung: 2000,
  /** TrainingExercise.FreeTextLabel */
  eigeneUebung: 150,
  /** GpsWalkRun.Comment */
  ablaufKommentar: 2000,
  /** GpsTrack.ScentArticle: Geruchsartikel eines Mantrailing-Trails */
  geruchsartikel: 100,
  /** GpsPoint.Material: Material eines Gegenstands, nur aus der Auswahl in lib/gegenstaende.ts */
  gegenstandsMaterial: 40,
  /** QuizQuestion.Text */
  sachkundeFrage: 2000,
  /** QuizQuestion.SampleSolution */
  musterloesung: 2000,
  /** Goal.ExamNote */
  pruefungsNotiz: 500,
  /** TrainingSession.OwnerReply (Rückfrage zum Trainer-Feedback) */
  feedbackRueckfrage: 500,
  /** DogHealthRecord.Title: Titel eines Gesundheitseintrags */
  gesundheitTitel: 100,
  /** DogHealthRecord.Note: Notiz zu einem Gesundheitseintrag */
  gesundheitNotiz: 500,
  /** GroupRegistration: Vor-/Nachname und Rufname des Hundes */
  anmeldeName: 100,
  /** Dog.Name: Rufname des Hundes */
  hundename: 100,
  /** Dog.Breed (Rasse des Hundes) */
  hundeRasse: 100,
  /** Dog.Breed und GroupRegistration.DogBreed */
  anmeldeRasse: 100,
  /** GroupRegistration.Phone */
  anmeldeTelefon: 30,
  /** GroupRegistration.Notes */
  anmeldeNotiz: 500,
  /** Sport.NameEn (Katalog-Editor, Englischer Name) */
  sportNameEn: 100,
  /** Regulation.NameEn (Katalog-Editor, Englischer Name) */
  ordnungNameEn: 100,
  /** Exercise.NameEn (Katalog-Editor, Englischer Name) */
  uebungNameEn: 150,
  /** Exercise.DescriptionEn (Katalog-Editor, Englische Beschreibung) */
  uebungBeschreibungEn: 2000,
  /** Exercise.ScoringCriteriaEn (Katalog-Editor, Englische Bewertungskriterien) */
  uebungBewertungEn: 1000,
  /** Regulation.DescriptionEn (Katalog-Editor, Englische Rahmenbedingungen) */
  ordnungBeschreibungEn: 2000,
  /** RegulationExercise.ScoringNotesEn (Katalog-Editor, Englische Bewertungshinweise) */
  ordnungsuebungHinweisEn: 1000,
  /** DogPause.Note: Notiz zur Trainingspause eines Hundes */
  pausenNotiz: 500,
  /** Club.Name: Name des Vereins */
  vereinsName: 150,
  /** Club.Description: Beschreibung des Vereins */
  vereinsBeschreibung: 500,
  /** ClubExam.Location: Ort eines Prüfungstags */
  pruefungsOrt: 100,
  /** ClubExam.JudgeName: Name der Richter:in */
  pruefungsRichter: 100,
  /** ClubExam.Note: Bemerkung zum Prüfungstag */
  pruefungsBemerkung: 500,
  /** ClubExamEntry.GuestHandlerName und GuestDogName: Name von Hundeführer:in und Hund eines Gast-Teams */
  gastName: 100,
  /** ClubExamEntry.GuestInfo: Verein und Rasse eines Gast-Teams */
  gastInfo: 200,
  /** ClubWorkEvent.Title: Titel eines Arbeitseinsatzes */
  arbeitseinsatzTitel: 100,
  /** ClubWorkEvent.Note: Notiz zu einem Arbeitseinsatz */
  arbeitseinsatzNotiz: 500,
  /** ClubWorkGuest.FirstName und LastName: Vor- und Nachname einer Helfer:in ohne Konto */
  arbeitseinsatzGastName: 100,
  /** ClubMemberRecord.FirstName und LastName: Vor- und Nachname einer Person ohne Konto in der Vereinsliste */
  mitgliedsName: 100,
  /** ClubMemberRecord.MemberNumber: Mitgliedsnummer in der Vereinsliste */
  mitgliedsnummer: 20,
  /** ClubMemberRecord.Note: Notiz der Verwaltung zu einer Person der Vereinsliste */
  mitgliedsNotiz: 1000,
  /** ClubAnnouncement.Title: Titel einer Mitteilung an Verein oder Gruppe */
  mitteilungTitel: 120,
  /** ClubAnnouncement.Body: Text einer Mitteilung an Verein oder Gruppe */
  mitteilungText: 2000,
  /** ClubEvent.Title: Titel eines Vereinstermins */
  vereinsterminTitel: 100,
  /** ClubEvent.Location: Ort eines Vereinstermins */
  vereinsterminOrt: 200,
  /** ClubEvent.Notes: Notiz zu einem Vereinstermin */
  vereinsterminNotiz: 2000,
  /** TrainingNote.Text: ein Eintrag auf dem Merkzettel fürs nächste Training */
  merkzettelText: 500,
  /** Wartungshinweis.Text: eigener Text des Banners */
  wartungshinweisText: 300,
  /** Club.PaketRechnungsname: Name auf der Rechnung des Vereinspakets */
  paketRechnungsname: 200,
  /** Club.PaketRechnungsanschrift: mehrzeilige Anschrift auf der Rechnung */
  paketRechnungsanschrift: 500,
  /** Club.PaketRechnungsEmail: Adresse für die Rechnung */
  paketRechnungsEmail: 200,
  /** Club.PaketNotiz: Notiz des Betreibers zum Vereinspaket */
  paketNotiz: 1000,
  /** Club.OeffentlichKontakt: Kontaktzeile der öffentlichen Vereinsseite */
  oeffentlichKontakt: 300,
  /** Suchbegriff der Admin-Nutzerliste (Textlaengen.NutzerSuche, wird nicht gespeichert) */
  nutzerSuche: 100,
} as const;
