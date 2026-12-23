export type AuthResponse = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  // Bis wann der Access-Token gilt (ISO-Zeit). Die Schlüssel selbst liegen in HttpOnly-Cookies und
  // kommen nie im Rumpf an; das Frontend erneuert damit vorab (siehe api.ts).
  accessExpiresAt: string;
};

export type DogGender = 0 | 1; // 0 = Male, 1 = Female (siehe Domain.Dogs.DogGender)

// Grund einer Trainingspause. Zahlen, keine Namen - die API überträgt Enums
// numerisch (siehe Domain.Dogs.DogPauseReason). Die Beschriftungen stehen in
// lib/pausen.ts.
export const PAUSE_GRUND = {
  Verletzt: 0,
  Krank: 1,
  Laeufig: 2,
} as const;

export type PauseGrund = (typeof PAUSE_GRUND)[keyof typeof PAUSE_GRUND];

// Eine Trainingspause des Hundes (Backend: DogPauseDto). Grund und Notiz
// bekommen nur Besitzer:innen und Mitbesitzer:innen; für betreuende
// Trainer:innen sind beide null - der Server liefert sie gar nicht erst aus.
export type DogPause = {
  id: string;
  /** Erster Pausentag (YYYY-MM-DD). */
  startDate: string;
  /** Letzter Pausentag einschließlich; null = bis auf Weiteres. */
  endDate: string | null;
  reason: PauseGrund | null;
  note: string | null;
};

// Art eines Gesundheitseintrags - NUMERISCH (siehe Domain.Dogs.DogHealthKind). Die
// Beschriftungen stehen in lib/gesundheit.ts.
export const GESUNDHEIT_ART = {
  Impfung: 0,
  Entwurmung: 1,
  Parasitenschutz: 2,
  Tierarzttermin: 3,
  Sonstiges: 4,
  Gewicht: 5,
} as const;

export type GesundheitsArt = (typeof GESUNDHEIT_ART)[keyof typeof GESUNDHEIT_ART];

// Wie es um eine Frist steht - NUMERISCH (siehe Application.Dogs.HealthState).
export const GESUNDHEIT_ZUSTAND = {
  Ok: 0,
  Bald: 1,
  Ueberfaellig: 2,
} as const;

export type GesundheitsZustand = (typeof GESUNDHEIT_ZUSTAND)[keyof typeof GESUNDHEIT_ZUSTAND];

// Ein Gesundheitseintrag des Hundes (Backend: DogHealthRecordDto). Nur Besitzer:innen
// und Mitbesitzer:innen bekommen ihn - der Server liefert ihn niemandem sonst.
export type DogHealthRecord = {
  id: string;
  kind: GesundheitsArt;
  title: string;
  /** Gegeben am bzw. Tag des Tierarzttermins (YYYY-MM-DD). */
  date: string;
  /** Uhrzeit des Termins ("10:30:00"); nur beim Tierarzttermin. */
  time: string | null;
  /** Gültig bis bzw. nächste fällig (YYYY-MM-DD, einschließlich); beim Tierarzttermin null. */
  dueDate: string | null;
  note: string | null;
  /** Gewicht in kg; nur bei Art Gewicht, sonst null. */
  weightKg: number | null;
  /** Gehört zu "Aktuell" (der jüngste je Art und Titel, bei Terminen: heute oder später); sonst Verlauf. */
  isCurrent: boolean;
};

// Der Fälligkeitsstand am Hund (Backend: DogHealthSummaryDto) - nur für Besitzer:innen,
// null bei Trainer:innen und wenn nichts Datiertes eingetragen ist.
export type DogGesundheitStand = {
  overdue: number;
  dueSoon: number;
  nextDue: { id: string; kind: GesundheitsArt; title: string; dueDate: string; state: GesundheitsZustand } | null;
  nextAppointment: { id: string; title: string; date: string; time: string | null } | null;
};

// Wann ein Merkzettel-Eintrag drankommen soll - NUMERISCH (siehe Domain.Training.TrainingNoteGoal).
export const MERKZETTEL_ZIEL = {
  NaechstesTraining: 0,
  NaechsteWoche: 1,
  Datum: 2,
} as const;

export type MerkzettelZiel = (typeof MERKZETTEL_ZIEL)[keyof typeof MERKZETTEL_ZIEL];

// Woher das erkannte nächste Training stammt - NUMERISCH (siehe Application.Training.TrainingsQuelle).
export const TRAININGS_QUELLE = {
  Gruppe: 0,
  Rhythmus: 1,
  Tagebuch: 2,
  Unbekannt: 3,
} as const;

export type TrainingsQuelle = (typeof TRAININGS_QUELLE)[keyof typeof TRAININGS_QUELLE];

// Ein Eintrag auf dem Merkzettel fürs nächste Training (Backend: TrainingNoteDto). Nur Besitzer:innen
// und Mitbesitzer:innen bekommen ihn - der Server liefert ihn niemandem sonst.
export type MerkzettelEintrag = {
  id: string;
  dogId: string;
  text: string;
  exerciseId: string | null;
  exerciseName: string | null;
  exerciseNameEn: string | null;
  goal: MerkzettelZiel;
  /** Der Tag, auf den der Eintrag zielt, wie er jetzt gilt (YYYY-MM-DD); null, wenn sich keiner bestimmen lässt. */
  targetDate: string | null;
  /** Uhrzeit des erkannten Trainings an diesem Tag ("18:00:00"); null, wenn unbekannt. */
  targetTime: string | null;
  /** Die selbst gewählte Uhrzeit beim Ziel "Datum" ("18:00:00"), wie gespeichert; null, wenn keine gewählt wurde. */
  chosenTime: string | null;
  doneAt: string | null;
  doneInTrainingId: string | null;
  createdAt: string;
};

// Das nächste Training eines Hundes (Backend: NextTrainingDto) - für "Nächstes Training · Di 18:00".
export type NaechstesTraining = {
  /** YYYY-MM-DD; null bei quelle = Unbekannt. */
  date: string | null;
  /** "18:00:00"; null, wenn die Uhrzeit nicht bekannt ist. */
  time: string | null;
  source: TrainingsQuelle;
  /** Wann die Erinnerung kommt (Vereinszeit, "2026-11-12T16:00:00"); null ohne Termin. */
  reminderAt: string | null;
};

// Ein Pausenzeitraum, wie ihn die Planrechnung braucht (Backend: PausenZeitraumDto).
export type PauseZeitraum = {
  start: string;
  end: string | null;
};

export type Dog = {
  id: string;
  name: string;
  breed: string | null;
  birthday: string | null;
  gender: DogGender;
  imageUrl: string | null;
  notes: string | null;
  // Gesetzt, wenn der Hund archiviert ist (z.B. verstorben) - dann aus der
  // aktiven Liste ausgeblendet, Daten bleiben erhalten. null = aktiv.
  archivedAt: string | null;
  // Ob ein Profilbild hinterlegt ist. Das Bild selbst kommt über einen eigenen
  // Aufruf (/api/dogs/{id}/image), damit an Listen nicht das Bildmaterial
  // aller Hunde hängt - siehe DogAvatar.
  hasImage: boolean;
  // Die Trainingspause, die heute gilt; null ohne. Optional, weil der
  // Lesecache noch Hunde ohne dieses Feld liefern kann.
  pause?: DogPause | null;
  // Fälligkeitsstand der Gesundheit; nur für Besitzer:innen, sonst fehlt er bzw. ist null.
  gesundheit?: DogGesundheitStand | null;
};

export type Sport = {
  id: string;
  code: string;
  name: string;
  // Englische Bezeichnung (nur FCI-Sportarten), siehe lib/katalog-name.ts.
  nameEn?: string | null;
  description: string | null;
  clubId: string | null;
};

export type ExerciseDifficulty = 0 | 1 | 2; // 0 = Beginner, 1 = Intermediate, 2 = Advanced (siehe Domain.Sports.ExerciseDifficulty)

export type Exercise = {
  id: string;
  sportId: string | null;
  name: string;
  nameEn?: string | null;
  description: string | null;
  // Englische Fassungen (nur FCI-Übungen), siehe lib/katalog-name.ts.
  descriptionEn?: string | null;
  difficulty: ExerciseDifficulty;
  category: string | null;
  scoringCriteria: string | null;
  scoringCriteriaEn?: string | null;
  clubId: string | null;
};

export type ParsedExerciseCandidate = {
  name: string;
  maxPoints: number;
};

export type Regulation = {
  id: string;
  name: string;
  nameEn?: string | null;
  // ISO-Kürzel des Geltungsbereichs; null = gilt überall (siehe Domain.Sports.Regulation).
  countryCode?: string | null;
  sourceUrl: string | null;
  lastSyncedAt: string | null;
  latestKnownVersionLabel: string | null;
  // Mehrzeilige Kurzbeschreibung der Prüfungs-Rahmenbedingungen (Schrittzahl,
  // Winkel, Fährtenalter, Voraussetzungen, Bestehensgrenze, ...).
  description: string | null;
  // Englische Fassung der Rahmenbedingungen (nur FCI-Ordnungen).
  descriptionEn?: string | null;
  // Prüfungsordnungen, die auf diese folgen (Ausbildungsweg im Backend).
  nextStageNames?: string[];
  // Zeitpunkt der letzten Handänderung im Katalog-Editor; null = Katalogfassung.
  editedAt?: string | null;
  // Stabile Katalogkennung (Ausbildungsweg); null bei Vereinsordnungen.
  seedKey?: string | null;
};

export type RegulationVersionInfo = {
  id: string;
  versionLabel: string;
  validFrom: string;
};

export type RegulationExerciseInfo = {
  exerciseId: string;
  exerciseName: string;
  exerciseNameEn?: string | null;
  isMandatory: boolean;
  maxPoints: number;
  scoringNotes: string | null;
  // Englische Fassung des Bewertungshinweises (nur FCI-Ordnungen).
  scoringNotesEn?: string | null;
  // Zeitpunkt der letzten Handänderung im Katalog-Editor; null = Katalogfassung.
  editedAt?: string | null;
};

export type RegulationDetail = {
  regulation: Regulation;
  currentVersion: RegulationVersionInfo;
  exercises: RegulationExerciseInfo[];
};

export type TrainingExercise = {
  id: string;
  // null bei einem Freitext-Eintrag (siehe exerciseName, das dann direkt
  // den eingegebenen Freitext enthält statt eines Katalog-Übungsnamens).
  exerciseId: string | null;
  exerciseName: string;
  // Englischer Katalogname; null bei Freitext und Übungen ohne englischen Namen.
  exerciseNameEn?: string | null;
  rating: number;
  difficulty: ExerciseDifficulty;
  success: boolean;
  notes: string | null;
  trainingPlanItemId: string | null;
  // Bewertung eines zugewiesenen Trainers (1-5), getrennt von der
  // Selbstbewertung (rating). null, solange kein Trainer bewertet hat.
  trainerRating: number | null;
  trainerNote: string | null;
};

export type TrainingSession = {
  id: string;
  dogId: string;
  date: string;
  durationMinutes: number;
  // Übungen hintereinander ohne Belohnung; fehlt bei älteren Lesecache-Ständen.
  rewardFreeExercises?: number | null;
  notes: string | null;
  exercises: TrainingExercise[];
  trainerFeedback: string | null;
  feedbackAt: string | null;
  // Uhrzeit + Ort: Grundlage der automatischen Wetter-Ermittlung. Beide
  // optional, weil Trainings auch nachgetragen werden.
  startTime: string | null; // "HH:mm:ss"
  latitude: number | null;
  longitude: number | null;
  locationName: string | null;
  temperatureC: number | null;
  relativeHumidity: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  // Verfassung des Hundes an diesem Trainingstag; null, wenn nicht angegeben.
  condition: DogCondition | null;
  // Ob mindestens eine Fährte existiert - erspart den GPS-Request pro
  // Trainings-Karte (GpsTrackSection wird bei abgeschlossenen Trainings
  // ohne Fährte gar nicht erst gemountet, siehe SessionHistory).
  hasGpsTrack: boolean;
  // Länge und Untergrund der ersten Fährte des Tages - für die Tageszeile im
  // Tagebuch. Nur in der Liste gefüllt, fehlt bei älteren Lesecache-Ständen.
  trackLengthMeters?: number | null;
  trackSurface?: string | null;
  // Zahl der Fährten dieser Einheit (mehrere Fährten eines Tages landen in
  // derselben). Nur in der Liste, fehlt bei älteren Lesecache-Ständen.
  trackCount?: number;
  // Antwort des Besitzers auf das Trainer-Feedback (siehe FEEDBACK_REACTION).
  // Fehlt bei Zwischenständen aus dem Lesecache, die vor dieser Fassung
  // gespeichert wurden - deshalb optional.
  ownerReaction?: FeedbackReaction | null;
  ownerReply?: string | null;
  ownerReplyAt?: string | null;
  // Wann die Trainer:in das Training als erledigt abgehakt hat ("Fertig" /
  // "Passt so"). Optional aus demselben Grund wie ownerReaction.
  trainerReviewedAt?: string | null;
  // Ob die angemeldete Person die Einheit ändern oder löschen darf: Besitzer:in
  // immer, betreuende Trainer:innen nur bei selbst eingetragenen Einheiten.
  // Fehlt bei älteren Lesecache-Ständen - gilt dann als ja (der Server prüft
  // ohnehin).
  darfBearbeiten?: boolean;
  // Ob die angemeldete Person die Einheit selbst eingetragen hat (nur in der
  // Liste vom Server gesetzt; fehlt im älteren Lesecache - gilt dann als nein).
  vonMir?: boolean;
};

// Schnelle Reaktion auf Trainer-Feedback. Numerisch wie alle Enums der API.
export const FEEDBACK_REACTION = {
  Thanks: 0,
  Understood: 1,
} as const;

export type FeedbackReaction = (typeof FEEDBACK_REACTION)[keyof typeof FEEDBACK_REACTION];

export type GoalStatus = 0 | 1 | 2; // 0 = Active, 1 = Achieved, 2 = Cancelled

export type TrainingPlanItemLog = {
  trainingSessionId: string;
  // Id der durchgeführten Übung - nötig, um die Notiz auch aus dem Plan-Log
  // heraus bearbeiten zu können (siehe ExerciseNotes).
  trainingExerciseId: string;
  date: string;
  rating: number;
  success: boolean;
  notes: string | null;
  // Ob die angemeldete Person die Notiz ändern darf (siehe
  // TrainingSession.darfBearbeiten). Fehlt im älteren Lesecache - gilt als ja.
  darfBearbeiten?: boolean;
};

// Grund, warum der adaptive Generator eine Übung geplant hat (siehe
// Domain.Planning.PlanItemReason). null bei manuellen Einträgen/Pausenwochen.
export type PlanItemReason = 0 | 1 | 2; // 0 = Schwäche, 1 = Wiederholung, 2 = Neu

// Eine gewichtbare Übung eines Ziels ("mehr/weniger üben"). manualPriority
// −2..+2 (0 = normal) fließt ins Ranking des adaptiven Generators ein.
export type WeightableExercise = {
  exerciseId: string;
  exerciseName: string;
  exerciseNameEn?: string | null;
  difficulty: ExerciseDifficulty;
  manualPriority: number;
  // 0 = noch nie trainiert, 1 = hängt, 2 = mittel, 3 = sitzt.
  masteryStatus: 0 | 1 | 2 | 3;
  plannedThisWeek: boolean;
};

export type TrainingPlanItem = {
  id: string;
  weekNumber: number;
  exerciseId: string | null;
  exerciseName: string | null;
  exerciseNameEn?: string | null;
  freeTextLabel: string | null;
  repetitionsTarget: number;
  isRestWeek: boolean;
  completedCount: number;
  isComplete: boolean;
  logs: TrainingPlanItemLog[];
  reason: PlanItemReason | null;
  dayIndex: number;
};

export type TrainingPlan = {
  id: string;
  generatedAt: string;
  items: TrainingPlanItem[];
};

// Pro-Woche-Überschreibung der Trainingstage (siehe
// Domain.Planning.TrainingPlanWeekConfig). Nur Wochen mit abweichendem Wert
// sind enthalten; alle übrigen nutzen Goal.trainingDaysPerWeek.
export type WeekConfig = {
  weekNumber: number;
  trainingDaysPerWeek: number;
};

// Eine Prüfungsordnung, die nach einem erreichten Ziel als nächstes in Frage kommt.
export type NextStage = {
  regulationId: string;
  sportId: string;
  name: string;
  nameEn?: string | null;
};

export type Goal = {
  id: string;
  dogId: string;
  sportId: string;
  sportName: string;
  sportNameEn?: string | null;
  regulationId: string | null;
  regulationName: string | null;
  regulationNameEn?: string | null;
  targetDate: string;
  status: GoalStatus;
  notes: string | null;
  isCustom: boolean;
  weeklyExerciseCount: number;
  trainingDaysPerWeek: number;
  weekConfigs: WeekConfig[];
  trainingPlan: TrainingPlan | null;
  // Eine betreuende Trainer:in hat den Plan bearbeitet - dann wird er nicht
  // mehr automatisch wöchentlich neu aufgebaut.
  planManagedByTrainer: boolean;
  // Prüfungsergebnis eines erreichten Ziels (leer bei offenen und bei früher
  // ohne Ergebnis als erreicht markierten Zielen). Optional, weil der
  // Stale-While-Revalidate-Cache noch Ziele ohne diese Felder liefern kann.
  examDate?: string | null;
  examScore?: number | null;
  examNote?: string | null;
  // Höchstpunktzahl der Prüfungsordnung; null, wenn keine bekannt ist.
  maxPoints?: number | null;
  // Folgestufen - nur bei erreichten Zielen gefüllt.
  nextStages?: NextStage[] | null;
  // Die Trainingspausen des Hundes, die diesen Plan betreffen (nur Zeiträume).
  // Mit ihnen rechnet computeCurrentWeek dieselbe Planwoche wie der Server.
  planPausen?: PauseZeitraum[];
  // Wegen der Pausen reicht die Zeit bis zum Zieldatum nicht mehr für den Plan:
  // Die Oberfläche fragt, ob das Zieldatum verschoben werden soll.
  zieldatumZuKnapp?: boolean;
  // Prüfungsreife in Kurzform (Ampel und Zahlen) - nur bei laufenden Zielen mit
  // Prüfungsordnung. Optional, weil der Lesecache noch Ziele ohne das Feld liefern kann.
  pruefungsreife?: PruefungsreifeKurz | null;
};

// ---- Prüfungsreife ----

// Zahlen, keine Namen - die API überträgt Enums numerisch (siehe
// Application.Planning.Reifeampel). Die Beschriftungen stehen in lib/pruefungsreife.ts.
export const REIFE_AMPEL = { Gruen: 0, Gelb: 1, Rot: 2 } as const;
export type ReifeAmpel = (typeof REIFE_AMPEL)[keyof typeof REIFE_AMPEL];

export const REIFE_ZUSTAND = { Offen: 0, Wackelig: 1, Sicher: 2 } as const;
export type ReifeZustand = (typeof REIFE_ZUSTAND)[keyof typeof REIFE_ZUSTAND];

export const REIFE_GRUND = { SeltenTrainiert: 0, SchwacheBewertung: 1, LangeHer: 2 } as const;
export type ReifeGrund = (typeof REIFE_GRUND)[keyof typeof REIFE_GRUND];

// Backend: PruefungsreifeKurzDto.
export type PruefungsreifeKurz = {
  ampel: ReifeAmpel;
  offen: number;
  wackelig: number;
  sicher: number;
  zieldatumVerschieben: boolean;
};

// Eine Übung in der Auswertung (Backend: PruefungsreifeUebungDto).
export type PruefungsreifeUebung = {
  exerciseId: string;
  name: string;
  nameEn?: string | null;
  isMandatory: boolean;
  maxPoints: number;
  zustand: ReifeZustand;
  /** Nur bei "wackelig". */
  grund: ReifeGrund | null;
  /** Kalendertage seit dem letzten Training; null, wenn nie trainiert. */
  tageSeit: number | null;
  /** Davon Pausentage (zählen für "sicher" nicht mit). */
  pausenTage: number;
  /** Durchschnittsbewertung 1-5; null, wenn nie trainiert. */
  bewertung: number | null;
  /** Jüngstes Prüfungsergebnis dieser Übung (letzte 12 Monate), wenn Punkte je Übung eingetragen sind. */
  letztePruefung?: { tag: string; punkte: number; maxPunkte: number } | null;
};

// Die Theoriezeile (Sachkunde) - nur für Besitzer:innen, nie für Trainer:innen
// (Backend: TheorieZeileDto; der Server liefert sie dann gar nicht aus).
export type PruefungsreifeTheorie = {
  zustand: ReifeZustand;
  /** Katalog, zu dem der Link führt. */
  catalogCode: string;
  gewertet: number;
  bestanden: number;
  inFehlerspeicher: number;
};

// Die ausführliche Auswertung (Backend: PruefungsreifeDto). Die Übungen stehen
// sortiert: erst alles, was noch fehlt, nach Gewicht absteigend, dann das Sichere.
export type Pruefungsreife = {
  ampel: ReifeAmpel;
  sicher: number;
  wackelig: number;
  offen: number;
  /** Trainingswochen bis zum Zieldatum (aufgerundet, ohne Pausentage). */
  wochen: number;
  /** Kalendertage bis zum Zieldatum. */
  tage: number;
  /** Pausentage zwischen heute und dem Zieldatum. */
  pausenTage: number;
  zieldatumVerschieben: boolean;
  /** Der Hund pausiert heute. */
  pausiert: boolean;
  uebungen: PruefungsreifeUebung[];
  theorie: PruefungsreifeTheorie | null;
  /** Steht bei allen Trainings der letzten acht Wochen derselbe Ort (mindestens fünf mit Ort). */
  einzigerOrt: { name: string; trainings: number } | null;
  /** Die beste Anzahl Übungen hintereinander ohne Belohnung der letzten acht Wochen; fehlt bei älterem Server. */
  ohneBelohnung?: { anzahl: number; tag: string } | null;
  eigenerHund?: boolean;
};

// Ein von mir betreuter Hund (TrainerAssignment) - für die Trainerübersicht.
export type SupervisedDog = {
  id: string;
  name: string;
  breed: string | null;
  hasImage: boolean;
  handlerName: string;
  activeGoalCount: number;
  // Pause, die heute gilt - für Trainer:innen nur der Zeitraum.
  pause?: DogPause | null;
};

export type GroupMemberRole = 0 | 1; // 0 = Member, 1 = Trainer

// Verhältnis der angemeldeten Person zu einer Gruppe (Backend: GroupRelation).
// 0 = keins, 1 = Anfrage läuft, 2 = Mitglied, 3 = Trainer:in,
// 4 = eingeladen (noch nicht angenommen).
export type GroupRelation = 0 | 1 | 2 | 3 | 4;

export type Group = {
  id: string;
  name: string;
  description: string | null;
  trainerId: string;
  clubId: string | null;
  memberCount: number;
  trainerName: string | null;
  myRelation: GroupRelation;
  /** Höchstalter der Hunde in Wochen (Welpengruppe); null = keine Grenze. */
  maxAgeWeeks: number | null;
  /** Nur in "meine Gruppen" (/api/groups). */
  clubName?: string | null;
};

// Offenes bei einer Trainer:in (Backend: TrainerOpenCountsDto) - nur Zahlen,
// die Listen laden erst auf den Seiten, auf denen man sie bearbeitet.
export type TrainerOpenCounts = {
  groupJoinRequests: number;
  clubJoinRequests: number;
  sessionsToRate: number;
  /** Offene Beitrittsanfragen je Gruppe; Gruppen ohne Anfragen fehlen. */
  groups: { groupId: string; joinRequests: number }[];
};

// Möglicher Gruppen-Trainer (alle Trainer:innen des Vereins der Gruppe).
export type GroupTrainerOption = {
  userId: string;
  firstName: string;
  lastName: string;
  /** Nur für die, die Mitglieder verwalten dürfen; sonst null. */
  email: string | null;
};

// Vereinsübersicht für Vorstand und Verwaltung (siehe ClubOverviewService): nur Zählwerte und Namen, keine E-Mail.
export type ClubOverviewRole = { role: number; count: number };
export type ClubOverviewGroup = { id: string; name: string; memberCount: number; trainerCount: number };
export type ClubOverviewMonth = {
  year: number;
  month: number;
  planned: number;
  cancelled: number;
  attendances: number;
  /** Prüfungstage des Monats (nicht abgesagt), die Teams darauf und davon die bestandenen - nur Summen. */
  exams?: number;
  examTeams?: number;
  examsPassed?: number;
  /** Arbeitseinsätze des Monats und die Minuten aller Helfer:innen zusammen - nur Summen. */
  workEvents?: number;
  workMinutes?: number;
};
export type ClubOverview = {
  memberCount: number;
  newMembersLast30Days: number;
  pendingRequests: number;
  openInvitations: number;
  roles: ClubOverviewRole[];
  groups: ClubOverviewGroup[];
  membersWithoutGroup: number;
  months: ClubOverviewMonth[];
};
/** Der Jahresbericht für die Jahreshauptversammlung: nur Summen, Stand am Stichtag `asOf`. */
export type ClubYearReport = {
  clubName: string;
  year: number;
  /** Das Jahr, in dem der Verein in Dogity angelegt wurde - das früheste auswählbare. */
  firstYear: number;
  asOf: string;
  memberCount: number;
  groups: ClubYearGroup[];
  examDays: number;
  regulations: ClubYearRegulation[];
  months: ClubOverviewMonth[];
};
export type ClubYearGroup = {
  name: string;
  memberCount: number;
  planned: number;
  cancelled: number;
  attendances: number;
  /** Neue Anmeldungen ohne Konto im Jahr. */
  registrations: number;
};
export type ClubYearRegulation = { name: string; nameEn?: string | null; teams: number; passed: number; failed: number; notStarted: number };
export type ClubOverviewMember = {
  membershipId: string;
  /** Beide leer, wenn das Konto nicht mehr existiert. */
  firstName: string;
  lastName: string;
  memberSince: string;
  groups: string[];
  /** Rollen im Verein als Bitmenge (siehe lib/vereinsrollen.ts); 0 = keine. */
  roles: number;
};

export type Club = {
  id: string;
  name: string;
  description: string | null;
  trainerCount: number;
  groupCount: number;
  // Ob die Person den Verein verwalten darf (Rolle Verwaltung) - nur in "meine Vereine" gesetzt.
  canManage?: boolean;
  /** Die eigenen Rollen als Bitmenge (siehe lib/vereinsrollen.ts); wie die folgenden Rechte nur in "meine Vereine". */
  roles?: number;
  /** Beitrittsanfragen, Einladungen, Einladungslink und Mitgliederliste (Mitgliederverwaltung, Verwaltung). */
  canManageMembers?: boolean;
  /** Trainer:innen berufen und abberufen (Ausbildungswart:in, Verwaltung). */
  canAppointTrainers?: boolean;
  /** Hat eine Trainer-Rolle (Training, Ausbildungswart:in, Verwaltung): Katalog, Gruppen. */
  isTrainer?: boolean;
  /** Darf die Vereinsübersicht lesen (Vorstand, Verwaltung). */
  canViewOverview?: boolean;
  /** Darf Prüfungstage führen (Ausbildungswart:in, Verwaltung). */
  canManageExams?: boolean;
  /** Der nächste Prüfungstag - nur für Training, Vorstand und die Prüfungsleitung, ohne Meldeliste. */
  nextExam?: VereinsPruefungHinweis | null;
  /** Darf Arbeitseinsätze eintragen und abhaken (Verwaltung). */
  canManageWork?: boolean;
  /** Darf Arbeitseinsätze und ihre Auswertung lesen (Verwaltung, Vorstand). */
  canViewWork?: boolean;
};

// Vereins-Trainingsbibliothek (siehe docs/GROUP_TRAINING_LIBRARY.md).
export type GroupTrainingCategory = 0 | 1 | 2; // 0 = Welpen, 1 = Junghunde, 2 = Basis

// Prüfungs-Tags als Bitmaske (siehe Domain.Community.GroupExamTarget [Flags]) - die EINE Fassung im Frontend.
export const GROUP_EXAM = { BH: 1, IBGH1: 2, IBGH2: 4, IBGH3: 8 } as const;

// Wiederverwendbarer Übungs-Baustein eines Vereins.
export type GroupTrainingExercise = {
  id: string;
  clubId: string;
  category: GroupTrainingCategory;
  title: string;
  focus: string | null;
  durationMinutes: number | null;
  description: string | null;
  examTargets: number; // Bitmaske aus GROUP_EXAM
};

// Ein Baustein an einer Position innerhalb einer Einheit.
export type GroupTrainingUnitItem = {
  id: string;
  exerciseId: string;
  sortOrder: number;
  exercise: GroupTrainingExercise;
};

// Geordnete Zusammenstellung von Bausteinen (verein-weit geteilte Vorlage).
export type GroupTrainingUnit = {
  id: string;
  clubId: string;
  category: GroupTrainingCategory;
  title: string;
  description: string | null;
  totalMinutes: number;
  items: GroupTrainingUnitItem[];
};

export type GroupTrainingLibrary = {
  clubId: string;
  clubName: string;
  exercises: GroupTrainingExercise[];
  units: GroupTrainingUnit[];
};

// Terminplanung (siehe docs/GROUP_TRAINING_SCHEDULE.md).
export type GroupTrainingSessionStatus = 0 | 1; // 0 = Geplant, 1 = Abgesagt

export type SessionItem = {
  id: string;
  exerciseId: string | null;
  freeText: string | null;
  sortOrder: number;
  exercise: GroupTrainingExercise | null;
};

export type SessionTrainer = { userId: string; firstName: string; lastName: string };

// Zu- oder Absage einer Person - nur für Trainer:innen des Vereins/Termins gefüllt.
export type SessionResponse = { userId: string; firstName: string; lastName: string; isAttending: boolean };

export type GroupTrainingSession = {
  id: string;
  clubId: string;
  groupId: string;
  groupName: string;
  category: GroupTrainingCategory;
  startsAt: string;
  durationMinutes: number;
  location: string | null;
  notes: string | null;
  status: GroupTrainingSessionStatus;
  plannedMinutes: number;
  items: SessionItem[];
  trainers: SessionTrainer[];
  // Eigene Antwort: true = kommt, false = kann nicht, null = noch offen.
  myResponse: boolean | null;
  // Zählung über aktive Gruppenmitglieder (für alle gleich).
  attendingCount: number;
  decliningCount: number;
  openCount: number;
  // Namen nur für Trainer:innen - für Mitglieder leer.
  responses: SessionResponse[];
  // Anmeldungen der Gruppe - nur für die, die die Gruppe verwalten dürfen, sonst 0.
  registrationCount: number;
  // Ob der Aufrufer den Termin ändern, absagen und löschen darf (Trainer-Rolle im Verein UND
  // Trainer:in der Gruppe) - die Terminliste zeigt auch Termine fremder Gruppen.
  kannVerwalten: boolean;
  // Wie viele als anwesend abgehakt sind (Vorschau Vereinsleben). null = hier keine Anwesenheit (kein Recht,
  // abgesagt, außerhalb des Zeitfensters, Schalter aus) - dann gibt es keinen Knopf.
  presentCount?: number | null;
  // Serie (Vorschau Vereinsleben): gemeinsame Id der Termine aus einem Zug (null = Einzeltermin, ältere Serie oder
  // Schalter aus) und wie viele geplante Termine der Serie noch danach kommen.
  seriesId?: string | null;
  seriesFollowingCount?: number;
};

/** Gruppenplan (Vorschau Vereinsleben): Spiegel von GroupPlanDto. Nur lesen. */
export type GroupPlanItem = { name: string; focus: string | null };
export type GroupPlanSession = { id: string; startsAt: string; status: GroupTrainingSessionStatus; items: GroupPlanItem[] };
export type GroupPlanWeek = { monday: string; isoWeek: number; current: boolean; sessions: GroupPlanSession[] };
export type GroupPlan = {
  groupId: string;
  groupName: string;
  weeks: GroupPlanWeek[];
  focusCounts: { focus: string; count: number }[];
  longAgo: { exerciseId: string; title: string; focus: string | null; lastUsed: string | null }[];
};

/** Ein Gruppenmitglied in der Anwesenheitsliste: Zu-/Absage (null = offen) und ob abgehakt. */
export type AnwesenheitMitglied = {
  userId: string;
  firstName: string;
  lastName: string;
  attending: boolean | null;
  present: boolean;
};

/** saved: Es wurde schon einmal gespeichert - nur dann gilt der gespeicherte Stand statt der Zusagen als Vorauswahl. */
export type TerminAnwesenheit = { members: AnwesenheitMitglied[]; saved: boolean };

/** Ein offener Vorschlag "Gruppentraining eintragen" auf der Startseite. */
export type OffeneAnwesenheit = {
  id: string;
  groupName: string;
  startsAt: string;
  durationMinutes: number;
  location: string | null;
  items: string[];
};

export type ClubTrainerInfo = {
  userId: string;
  /** Nur für Mitgliederverwaltung, Verwaltung und Admin; sonst null (Namen und Rollen genügen). */
  email: string | null;
  firstName: string;
  lastName: string;
  assignedAt: string;
  /** Die Rollen der Person im Verein als Bitmenge (siehe lib/vereinsrollen.ts). */
  roles: number;
};

export type ClubMemberInfo = {
  membershipId: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  requestedAt: string;
  decidedAt: string | null;
  /** Ob die Person zugleich Trainer:in dieses Vereins ist (siehe ClubMemberRequest). */
  isTrainer: boolean;
  /** Ob die Person irgendeine Rolle im Verein hat; dann lässt sie sich nicht entfernen. */
  hatRolle: boolean;
  source: ClubMembershipSource;
};

export type ClubDetail = {
  club: Club;
  trainers: ClubTrainerInfo[];
  members: ClubMemberInfo[];
};

export type GroupMember = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: GroupMemberRole;
  joinedAt: string;
};

// Eine:r der Trainer:innen einer Gruppe. isLead markiert die/den
// Hauptverantwortliche:n, alle anderen betreuen gleichberechtigt mit.
export type GroupTrainer = {
  userId: string;
  email: string;
  // Bei offenen Einladungen leer - den Namen erfährt die Gruppe erst mit der Zusage.
  firstName: string;
  lastName: string;
  isLead: boolean;
  isInvited: boolean;
};

export type GroupDetail = {
  group: Group;
  members: GroupMember[];
  trainers: GroupTrainer[];
  // Offene Einladungen - nur für Personen gefüllt, die die Gruppe verwalten.
  invitations: GroupMember[];
};

// Eine Gruppe aus Sicht des Mitglieds: aktive Mitgliedschaft oder offene
// Einladung (Backend: MyGroupMembershipDto).
export type MyGroupMembership = {
  groupId: string;
  groupName: string;
  clubName: string | null;
  trainerName: string | null;
  isInvitation: boolean;
  since: string;
  /** Einladung als Trainer:in statt als Mitglied. */
  asTrainer: boolean;
  /** Der Verein der Gruppe; null = vereinsfrei. */
  clubId: string | null;
};

export type MemberDog = {
  id: string;
  name: string;
  breed: string | null;
  isTrainerAssigned: boolean;
  // Pause, die heute gilt - nur bei betreuten Hunden, nur der Zeitraum.
  pause?: DogPause | null;
};

export type AdminStats = {
  userCount: number;
  dogCount: number;
  groupCount: number;
  trainingSessionCount: number;
  gpsTrackCount: number;
  last30Days: AdminRecentStats;
  gastzugang: AdminGastzugang;
};

/** "App ausprobieren": angelegte Gäste und daraus Registrierte, 7 und 30 Tage - nur Zahlen (siehe AdminGastzugangDto). */
export type AdminGastzugang = {
  created7: number;
  registered7: number;
  created30: number;
  registered30: number;
};

/** Zählungen der letzten 30 Tage - keine Personen (siehe AdminRecentStatsDto). */
export type AdminRecentStats = {
  newAccounts: number;
  /** Die folgenden vier sind Teilmengen der neuen Konten. */
  withDog: number;
  inClub: number;
  withGoal: number;
  viaClubLink: number;
  /** Alle Konten (nicht nur neue) mit einem in den 30 Tagen angelegten Training oder einer Fährte. */
  activeAccounts: number;
};

/**
 * Wie und was genutzt wird - nur Zählungen aus vorhandenen Daten, keine
 * Personen (siehe AdminUsageDto). Tage sind ISO-Daten ("2026-10-26").
 */
export type AdminUsage = {
  activity: AdminUsageActivity;
  features: AdminFeatureUsage[];
  disabledModules: AdminDisabledModule[];
  retention: AdminRetention;
  timing: AdminUsageTiming;
  sports: AdminSportUsage[];
  activeDays: AdminActiveDays;
  /** Die letzten 6 Kalendermonate (deutsche Zeit), der älteste zuerst. */
  cohorts: AdminCohort[];
};

/** Konten nach der Zahl der Tage mit einem Eintrag in den letzten 30 Tagen; die Gruppen ergeben zusammen totalAccounts. */
export type AdminActiveDays = {
  none: number;
  oneDay: number;
  twoToThreeDays: number;
  fourOrMoreDays: number;
};

/** Konten eines Anmeldemonats; neverCreated + oneDayOnly + cameBack = accounts. */
export type AdminCohort = {
  /** Erster Tag des Monats (ISO). */
  month: string;
  accounts: number;
  neverCreated: number;
  oneDayOnly: number;
  cameBack: number;
  /** Davon in den letzten 30 Tagen an mindestens 2 Tagen aktiv. */
  regularLast30Days: number;
  /** Konten mit Training, bei denen feststeht, ob innerhalb von 14 Tagen ein zweiter Trainingstag folgte. */
  secondTrainingDecided: number;
  secondTrainingWithin14Days: number;
  /** Die Frist läuft noch. */
  secondTrainingOpen: number;
};

export type AdminUsageActivity = {
  totalAccounts: number;
  /** Richtwert aus den Anmelde-Tokens - untertreibt (siehe AdminUsageActivityDto). */
  openedLast7Days: number;
  openedLast30Days: number;
  /** Konten, die im Zeitraum etwas angelegt haben. */
  activeLast7Days: number;
  activeLast30Days: number;
  activeLast90Days: number;
  /** Die letzten 12 Kalenderwochen, die älteste zuerst. */
  weeks: AdminUsageWeek[];
};

export type AdminUsageWeek = {
  /** Der Montag der Woche. */
  weekStart: string;
  activeAccounts: number;
  entries: number;
};

export type AdminFeatureUsage = {
  /** Stabiler Schlüssel (kebab, englisch); die Namen stehen in lib/nutzung.ts. */
  key: string;
  accountsLast30Days: number;
  /** null, wo ein Eintrag nichts aussagt (Push). */
  entriesLast30Days: number | null;
  accountsEver: number;
  /** Tag des letzten Eintrags, null = nie genutzt. */
  lastUsed: string | null;
};

export type AdminDisabledModule = { key: string; accounts: number };

export type AdminRetention = {
  accountsOlderThan30Days: number;
  olderActiveLast30Days: number;
  neverCreatedWithoutDog: number;
  neverCreatedWithDog: number;
};

export type AdminUsageTiming = {
  /** Montag bis Sonntag. */
  byWeekday: number[];
  /** Stunde 0 bis 23. */
  byHour: number[];
};

export type AdminSportUsage = {
  name: string;
  nameEn: string | null;
  trainings: number;
  dogs: number;
};

/** Daten von Konten, die es nicht mehr gibt - nur Zählungen (siehe OrphanedDataDto). */
export type AdminOrphanedData = {
  konten: number;
  trainings: number;
  hunde: number;
  ziele: number;
  benachrichtigungen: number;
  sonstige: number;
};

export type AdminOrphanedDataPurge = { konten: number };

export type AdminUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  isLockedOut: boolean;
};

export type AdminUserPage = {
  users: AdminUser[];
  totalCount: number;
  totalPages: number;
  page: number;
  pageSize: number;
};

export type ClubSummary = {
  id: string;
  name: string;
  description: string | null;
  /** Die angemeldete Person hat eine Rolle in diesem Verein, gleich welche (hat dann keine Mitgliedschaftszeile). */
  isTrainer?: boolean;
  /** Die Rollen der Person als Bitmenge (siehe lib/vereinsrollen.ts). */
  roles?: number;
};

/**
 * 0 = Pending, 1 = Approved, 2 = Rejected, 3 = Invited. Eingeladen ist noch
 * KEIN Mitglied: Der Verein hat die Person eingeladen, sie hat nicht
 * zugesagt (Backend: ClubMembershipStatus.Invited).
 */
export type ClubMembershipStatus = 0 | 1 | 2 | 3;

/** Auf welchem Weg eine Beitrittsanfrage kam. Numerisch, wie alle Aufzählungen der API. */
export type ClubMembershipSource = 0 | 1 | 2; // 0 = Directory (Vereinsliste), 1 = InviteLink, 2 = Invitation (eingeladen)

/** Einladungscode eines Vereins (GET/POST /api/clubs/{id}/invite-link). */
export type ClubInviteLink = { code: string };

/** Was die öffentliche Einladungsseite ohne Anmeldung erfährt: nur den Namen. */
export type ClubInvitePreview = { clubName: string };

/** Anmeldelink einer Gruppe (GET/POST /api/groups/{id}/registration-link). */
export type GroupRegistrationLink = { code: string };

/**
 * Was die öffentliche Anmeldeseite ohne Konto erfährt: Vereins- und Gruppenname.
 * Gehört die Gruppe keinem Verein, fehlt der Vereinsname.
 */
export type GroupRegistrationForm = { clubName: string | null; groupName: string };

/** Herkunft einer Anmeldung (numerisch wie alle Aufzählungen der API). */
export type GroupRegistrationSource = 0 | 1 | 2 | 3; // 0 = Formular, 1 = Import, 2 = von Hand, 3 = aus anderer Gruppe übernommen

/**
 * Eine Anmeldung zu einer Gruppe (z. B. Welpengruppe). Die Angemeldeten haben
 * kein Konto - das sind Kursteilnehmende, keine Gruppenmitglieder.
 */
export type GroupRegistration = {
  id: string;
  firstName: string;
  lastName: string;
  dogName: string;
  dogBreed: string;
  /** Wurftag, "JJJJ-MM-TT". */
  dogBirthDate: string;
  phone: string;
  source: GroupRegistrationSource;
  registeredAt: string;
  /** Wann "bezahlt" gesetzt wurde; null = offen. */
  paidAt: string | null;
  notes: string | null;
  attendanceCount: number;
  /** Laut Wurftag über dem Höchstalter der Gruppe oder in 14 Tagen so weit. */
  growsOut: boolean;
  /** Die Person hat den persönlichen Link angenommen (Konto verknüpft). */
  hasAccount: boolean;
  /** Bis wann der persönliche Link gilt; null = kein offener Link. */
  inviteExpiresAt: string | null;
};

/** Persönlicher Link einer Anmeldung (POST /api/group-registrations/{id}/invite). */
export type KursEinladung = { pfad: string; gueltigBis: string };

/** Was die öffentliche Seite /kurs/{code} erfährt (GET /api/group-registrations/invites/{code}). */
export type KursEinladungVorschau = { clubName: string | null; groupName: string; dogName: string };

/** Ergebnis des Annehmens; der Hund ist die Vorbelegung für "Hund anlegen" (ohne Telefon und Notiz). */
export type KursEinladungAngenommen = {
  groupId: string;
  groupName: string;
  clubName: string | null;
  hund: { name: string; breed: string; birthDate: string };
  hatHundGleichenNamens: boolean;
};

/** Ein Tag mit Termin der Gruppe, für die Tagesauswahl der Anwesenheit. */
export type AttendanceDay = { date: string; sessionId: string; startsAt: string };

export type ImportRegistrationsResult = {
  angelegt: number;
  uebersprungen: number;
  fehler: { zeile: number; meldung: string }[];
};

export type ClubMembership = {
  id: string;
  clubId: string;
  clubName: string;
  status: ClubMembershipStatus;
  requestedAt: string;
  decidedAt: string | null;
};

/**
 * Eine offene Einladung, wie der Verein sie sieht (GET /api/clubs/{id}/invitations):
 * nur die Adresse, die er selbst eingegeben hat - KEIN Name. Der gehört der
 * eingeladenen Person, bis sie zusagt.
 */
export type ClubInvitation = {
  membershipId: string;
  invitedEmail: string;
  requestedAt: string;
};

export type ClubMemberRequest = {
  membershipId: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  requestedAt: string;
  decidedAt: string | null;
  /**
   * Ob die Person zugleich Trainer:in dieses Vereins ist. Kommt vom Server -
   * Trainer:innen stehen in einer eigenen Tabelle, nicht in den
   * Mitgliedschaften, das lässt sich hier nicht herleiten.
   */
  isTrainer: boolean;
  /** Ob die Person irgendeine Rolle im Verein hat; dann lässt sie sich nicht entfernen. */
  hatRolle: boolean;
  /** Wie die Anfrage entstanden ist - der Einladungslink bekommt eine Kennzeichnung. */
  source: ClubMembershipSource;
};

export type GpsPointType = 0 | 1; // 0 = Automatic, 1 = Manual (siehe Domain.Tracking.GpsPointType)

// Fachliche Bedeutung eines manuellen Markers (siehe Domain.Tracking.GpsMarkerType).
// Entscheidet, wie ein Halt an dieser Stelle gewertet wird: am Gegenstand ist er
// ein erwünschtes Verweisen, am Leckerlipot/an einer Verleitung erklärt+neutral.
// Bei der Schweißfährte: Wundbett und Verweiserpunkt (Tropfbett) - ein Halt dort ist Verweisen.
export type GpsMarkerType = 0 | 1 | 2 | 3 | 4 | 5; // Gegenstand | Leckerlipot | Verleitung | Sonstiges | Wundbett | Verweiserpunkt

export type GpsPoint = {
  latitude: number;
  longitude: number;
  timestamp: string;
  accuracy: number | null;
  pointType: GpsPointType;
  label: string | null;
  markerType: GpsMarkerType;
  // Vom Server vergeben. Optional, weil frisch aufgezeichnete Punkte (vor dem Speichern) und ältere
  // Stände (Read-Cache, Backend vor Fassung 1.0) sie nicht kennen.
  id?: string;
  /** Material eines Gegenstands (deutscher Begriff aus lib/gegenstaende.ts); null = nicht angegeben. */
  material?: string | null;
};

export type GpsWalkPoint = {
  latitude: number;
  longitude: number;
  timestamp: string;
  accuracy: number | null;
  // Senkrechter Abstand zur gelegten Fährte (null = nicht ausgewertet).
  deviationMeters: number | null;
  // Vor diesem Punkt liegt eine Lücke der Aufzeichnung (vom Server auf den vollständigen Punkten ermittelt, siehe lib/ablauf-luecken.ts).
  afterGap?: boolean;
};

// 0 = unerklärt (Warnsignal), 1 = Verweisen am Gegenstand (gut), 2 = erklärt/neutral,
// 3 = am Winkel der Fährte (neutral: der Hund arbeitet den Winkel aus).
export type WalkStopKind = 0 | 1 | 2 | 3;

export type GpsWalkStop = {
  latitude: number;
  longitude: number;
  durationSeconds: number;
  kind: WalkStopKind;
  markerLabel: string | null;
};

// Ein Schenkel der gelegten Fährte im Ablauf (nur Fährte). Fehlende Werte sind null:
// Dauer und Tempo, wenn das Ende des Schenkels nie erreicht wurde.
export type GpsWalkRunLeg = {
  number: number;
  lengthMeters: number;
  durationSeconds: number | null;
  speedMetersPerMinute: number | null;
  avgDeviationMeters: number | null;
};

// Ein Winkel der gelegten Fährte im Ablauf (nur Fährte). direction: 0 = links, 1 = rechts.
export type GpsWalkRunCorner = {
  number: number;
  direction: 0 | 1;
  sharp: boolean;
  turnDegrees: number;
  latitude: number;
  longitude: number;
  reached: boolean;
  overshootMeters: number | null;
  overshot: boolean;
  holdSeconds: number;
  timeAtCornerSeconds: number | null;
};

// Eine Verleitung der gelegten Fährte im Ablauf (nur Fährte): erreicht, gehalten (der Hund blieb auf der Linie) oder
// abgewichen (maxDeviationMeters über der Grenze, siehe GpsTrackEvaluator.VerleitungAbweichungMeters).
export type GpsWalkRunDistraction = {
  number: number;
  latitude: number;
  longitude: number;
  reached: boolean;
  held: boolean;
  maxDeviationMeters: number | null;
  holdSeconds: number;
};

// Was der Hund mit einem Gegenstand gemacht hat: 0 = verwiesen, 1 = aufgenommen, 2 = überlaufen.
export type GegenstandsErgebnis = 0 | 1 | 2;

export type GpsWalkRunArticle = {
  pointId: string;
  result: GegenstandsErgebnis;
};

export type GpsWalkRun = {
  id: string;
  trackId: string;
  createdAt: string;
  lengthMeters: number | null;
  comment: string | null;
  points: GpsWalkPoint[];
  // Auswertung (null, solange nicht ausgewertet). Gemessen wird die Linie des
  // HUNDEFÜHRERS - der Hund kann im Leinenradius abweichen, ohne dass es hier
  // sichtbar wird; dafür gibt es die Stockungen (stops).
  avgDeviationMeters: number | null;
  maxDeviationMeters: number | null;
  onTrackPercent: number | null;
  articlesFound: number | null;
  articlesTotal: number | null;
  evaluatedAt: string | null;
  stops: GpsWalkStop[];
  // Schenkel und Winkel der Fährte. Optional, weil ältere Stände (Read-Cache, Backend vor
  // Fassung 1.0) die Felder nicht kennen; beim Mantrailing leer.
  legs?: GpsWalkRunLeg[];
  corners?: GpsWalkRunCorner[];
  // Nur Fährte: die Verleitungen der Legung in Reihenfolge entlang der Linie (ab Fassung 1.12).
  distractions?: GpsWalkRunDistraction[];
  // Nur Fährte: die Angaben der Hundeführer:in je Gegenstand (articles; fehlt ein Gegenstand, gibt es keine
  // Angabe). articlesFound bleibt die GPS-Zahl; articlesConfirmedFound zählt verwiesen + aufgenommen und ist
  // null ohne jede Angabe. reachedArticleIds: die Gegenstände, denen das Gespann per GPS nahe kam (null: nicht ausgewertet).
  articles?: GpsWalkRunArticle[];
  articlesConfirmedFound?: number | null;
  reachedArticleIds?: string[] | null;
  // Davon die Gegenstände in einer Lücke der Aufzeichnung: "GPS: keine Aufzeichnung" statt "nicht erreicht".
  unrecordedArticleIds?: string[] | null;
  // Nur Mantrailing: Ergebnis des Laufs. Optional, weil ältere Stände (Read-Cache,
  // Backend vor Fassung 0.46) die Felder nicht kennen.
  /** Person gefunden - bei einem Negativ-Trail: korrekt angezeigt, dass niemand da ist. */
  personFound?: boolean | null;
  /** Anzeigeverhalten (siehe ANZEIGEVERHALTEN in lib/mantrailing.ts); null = nicht angegeben. */
  indication?: number | null;
  // Nur Schweißfährte (Paket SF2; sonst fehlend oder null): Zahl der Rückrufe und wo sie fielen, vom Server aus
  // den vollständigen Punkten berechnet; endReached: ein Ablaufpunkt lag am Ende der Legung ("GPS: Ende erreicht").
  recalls?: number | null;
  /** Ob der Anschuss gefunden wurde (nur Schweißfährte); sonst zählen keine Rückrufe. */
  anschussFound?: boolean | null;
  recallPoints?: { latitude: number; longitude: number }[] | null;
  endReached?: boolean | null;
  /** Woher die Linie stammt: 0 aufgezeichnet, 1 aus einer GPX-Datei (ABLAUF_QUELLE_GPX in lib/gpx.ts); fehlt bei älteren Ständen. */
  source?: number;
};

export type GpsTrack = {
  id: string;
  trainingSessionId: string;
  lengthMeters: number | null;
  /** Alter der Spur in Minuten; beim Mantrailing das Trailalter (die Oberfläche zeigt Stunden). */
  ageMinutes: number | null;
  surface: string | null;
  /** Bodenzustand beim Legen (Mehrfachauswahl als Text, nur Fährte). Optional wie die Felder darunter. */
  groundCondition?: string | null;
  weather: string | null;
  wind: string | null;
  comment: string | null;
  points: GpsPoint[];
  walkRuns: GpsWalkRun[];
  // Art der Aufzeichnung: 0 = Fährte, 1 = Mantrailing, 2 = Schweißfährte (ART_* in lib/spurart.ts). Wie die
  // Angaben darunter optional - ältere Stände kennen sie nicht und gelten als Fährte.
  kind?: number;
  /** Beim Mantrailing "Doppelblind", bei der Fährte "Verdeckt absuchen": Beim Absuchen sind Verlauf, Marker und Haptik aus. */
  doubleBlind?: boolean;
  negativeTrail?: boolean;
  scentArticle?: string | null;
  /** Bewusst schwere Übungsfährte: zählt nicht in die Entwicklung des Hundes. Optional wie die Felder darüber. */
  excludeFromStats?: boolean;
  /** Nur Fährte: die Prüfungsstufe, auf die gelegt wurde (Kennung aus lib/faehrte-leitfaden.ts, z. B. "igp1"); null = keine. */
  pruefungsstufe?: string | null;
  // Nur Schweißfährte (alles freiwillig): Verfahren und Wildart (deutscher Begriff aus lib/spurart.ts),
  // Schweißmenge in ml und Mindest-Stehzeit des Leitfadens in Stunden.
  verfahren?: string | null;
  wildart?: string | null;
  schweissMl?: number | null;
  stehzeitStunden?: number | null;
  // Automatisch ermitteltes Wetter beim Legen und beim Suchen. Fachlich am
  // wichtigsten ist temperatureDeltaC - die Änderung dazwischen bestimmt
  // maßgeblich, wie sich die Geruchsspur hält.
  laidTemperatureC: number | null;
  laidRelativeHumidity: number | null;
  laidWindSpeedKmh: number | null;
  laidWeatherCode: number | null;
  searchTemperatureC: number | null;
  searchRelativeHumidity: number | null;
  searchWindSpeedKmh: number | null;
  searchWeatherCode: number | null;
  /** Windrichtung in Grad, AUS der der Wind kommt (lib/wind.ts); fehlt bei Fährten, deren Wetter vor Paket F4 geholt wurde. */
  laidWindDirectionDeg?: number | null;
  searchWindDirectionDeg?: number | null;
  temperatureDeltaC: number | null;
  weatherFetchedAt: string | null;
  /** Nur Schweißfährte und Trail: Regensumme (mm) und niedrigste/höchste Temperatur zwischen Legen und erstem Ablauf. */
  standRegenMm?: number | null;
  standTempMinC?: number | null;
  standTempMaxC?: number | null;
};

// Treffer der Ortssuche (Open-Meteo Geocoding, siehe WeatherController).
export type GeocodeResult = {
  /** Zeile, die man wiedererkennt - z.B. "Hundesportverein". */
  name: string;
  /** Einordnung darunter, z.B. "Pforzheimer Straße 78 · 76275 Ettlingen". */
  detail: string | null;
  latitude: number;
  longitude: number;
};

/** Ein Ort, an dem schon trainiert wurde (Schnellauswahl statt Suche). */
export type RecentLocation = {
  name: string;
  latitude: number;
  longitude: number;
  lastUsed: string;
};

export type Notification = {
  id: string;
  message: string;
  linkPath: string | null;
  isRead: boolean;
  createdAt: string;
};

export type Profile = {
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  // Nur beim Gastzugang ("App ausprobieren"): wann er samt allen Daten gelöscht wird (ISO).
  guestUntil?: string | null;
};

// Ein vom Trainer zu bewertendes Training eines betreuten Hundes: Gesamt-
// Feedback + alle Übungen in einer Ansicht. rating je Übung = Selbstbewertung
// des Hundeführers, trainerRating = Bewertung des Trainers (null = offen).
export type TrainerSessionExercise = {
  exerciseId: string;
  exerciseName: string;
  exerciseNameEn?: string | null;
  rating: number;
  success: boolean;
  trainerRating: number | null;
  trainerNote: string | null;
};

export type TrainerSessionToRate = {
  sessionId: string;
  dogId: string;
  dogName: string;
  handlerName: string;
  date: string;
  durationMinutes: number;
  trainerFeedback: string | null;
  exercises: TrainerSessionExercise[];
};

export type DogOwnerRole = 0 | 1; // 0 = Owner, 1 = Trainer

export type DogOwner = {
  userId: string;
  email: string;
  // Bei offenen Einladungen leer - den Namen erfährt man erst mit der Zusage.
  firstName: string;
  lastName: string;
  role: DogOwnerRole;
  addedAt: string;
  isInvited: boolean;
};

/** Eine Trainer:in, die den Hund betreut und Tagebuch, Ziele und Fährten sieht - die Sicht der Besitzer:innen. */
export type DogBetreuung = {
  trainerId: string;
  trainerName: string;
  /** Beginn der Betreuung als ISO-Datum (YYYY-MM-DD). */
  startDate: string;
  /** Die Gruppe, über die sie läuft; null, wenn sich keine ermitteln lässt. */
  groupName: string | null;
};

/** Offene Einladung, einen Hund mitzuverwalten - die Sicht der eingeladenen Person. */
export type DogInvitation = {
  dogId: string;
  dogName: string;
  invitedByName: string | null;
  invitedAt: string;
};

export type WeeklyActivity = {
  week: string;
  count: number;
};

export type DogStats = {
  dogId: string;
  dogName: string;
  sessionCount: number;
  sessionsLast30d: number;
  activeGoals: number;
  avgRating30d: number | null;
  planItemsCompleted: number;
  planItemsTotal: number;
};

export type DashboardStats = {
  weeklyActivity: WeeklyActivity[];
  perDog: DogStats[];
};

// Kennzahlen pro Übung eines Hundes - schwächste zuerst (aufsteigend nach
// avgRating). Grundlage der lokalen, regelbasierten Fokus-Empfehlung.
export type DogExerciseStat = {
  exerciseName: string;
  exerciseNameEn?: string | null;
  count: number;
  avgRating: number;
  successRate: number; // 0..1
  ratingTrend: number | null; // Ø jüngere Hälfte − Ø ältere Hälfte, null bei <4 Durchgängen
  lastTrained: string;
};

// Fährten-Entwicklung eines Hundes (siehe StatsService.GetDogTrackStatsAsync).
export type DogTrackRun = {
  date: string;
  avgDeviationMeters: number;
  onTrackPercent: number;
  articlesFound: number;
  articlesTotal: number;
  unexplainedStops: number;
};

// Anteil sauber abgelaufener Winkel einer Gruppe (0 = links, 1 = rechts, 2 = spitz); ein spitzer
// Winkel zählt in seiner Richtung und bei "spitz". reached = Zahl der erreichten Winkel.
export type DogTrackCornerGroup = {
  group: 0 | 1 | 2;
  reached: number;
  cleanPercent: number;
};

// Fundquote eines Materials: rated bewertete Gegenstände, davon foundPercent verwiesen oder aufgenommen.
export type DogTrackMaterialGroup = {
  material: string;
  rated: number;
  foundPercent: number;
};

// Verleitungen der angezeigten Abläufe: reached erreichte, davon held gehalten; fehlt unter drei erreichten.
export type DogTrackDistractions = { reached: number; held: number };

// Merkmale der Bedingungen (0 Untergrund, 1 Bodenzustand, 2 Temperatur, 3 Wind, 4 Liegezeit) und was ein Satz vergleicht
// (0 Abweichung, 1 Fundquote); siehe StatsService.BerechneBedingungen.
export type ConditionFeature = 0 | 1 | 2 | 3 | 4;
export type ConditionMetric = 0 | 1;

// key: bei Untergrund und Bodenzustand der deutsche Begriff, sonst die Kennung des Bereichs (lib/faehrten-bedingungen.ts).
export type DogTrackConditionGroup = {
  key: string;
  runs: number;
  avgDeviationMeters: number;
  foundPercent: number | null;
  cleanCornerPercent: number | null;
};

export type DogTrackConditionFeature = { feature: ConditionFeature; groups: DogTrackConditionGroup[] };

export type DogTrackConditionNote = {
  feature: ConditionFeature;
  metric: ConditionMetric;
  bestKey: string;
  bestValue: number;
  worstKey: string;
  worstValue: number;
};

export type DogTrackConditions = { features: DogTrackConditionFeature[]; notes: DogTrackConditionNote[] };

export type DogTrackStats = {
  runs: DogTrackRun[];
  // Optional: ältere Stände kennen Verleitungen und Bedingungen nicht; null, solange zu wenige Daten da sind.
  distractions?: DogTrackDistractions | null;
  conditions?: DogTrackConditions | null;
  // Optional: ältere Stände kennen die Fundquote je Material nicht.
  materialGroups?: DogTrackMaterialGroup[];
  // Optional: ältere Stände kennen die Winkel nicht.
  cornerGroups?: DogTrackCornerGroup[];
  // Negativ = Abweichung sinkt = Verbesserung.
  deviationTrend: number | null;
  // Positiv = mehr Zeit auf der Fährte = Verbesserung.
  onTrackTrend: number | null;
};

// Verfassung des Hundes an einem Trainingstag. Optional - wer nichts angibt,
// taucht in der Auswertung gar nicht auf, statt als "ausgeglichen" zu zählen.
//
// Zahlen, keine Namen: Die API überträgt Enums durchgehend numerisch (siehe
// ExerciseDifficulty, GoalStatus). Die Zuordnung zu Beschriftungen steht an
// genau einer Stelle - components/dogs/condition-picker.tsx.
export const DOG_CONDITION = {
  Motivated: 0,
  Settled: 1,
  Distracted: 2,
  Tired: 3,
  Stressed: 4,
} as const;

export type DogCondition = (typeof DOG_CONDITION)[keyof typeof DOG_CONDITION];

export type ConditionRating = {
  condition: DogCondition;
  sessionCount: number;
  avgRating: number | null;
  successRate: number | null;
};

// Bewertungen danach gruppiert, wie viele Tage unmittelbar davor schon
// trainiert wurde: 0 = am Vortag Pause, 1, 2 = zwei oder mehr am Stück.
export type TrainingDensity = {
  precedingTrainingDays: number;
  sessionCount: number;
  avgRating: number | null;
  tiredOrStressedShare: number | null;
};

export type DogConditionStats = {
  byCondition: ConditionRating[];
  byPrecedingDays: TrainingDensity[];
  sessionsWithCondition: number;
  sessionsTotal: number;
};

export type GroupJoinRequest = {
  memberId: string;
  email: string;
  firstName: string;
  lastName: string;
  requestedAt: string;
};

// ---- Sachkunde-Fragentrainer ----

export type QuizSection = {
  key: string;
  name: string;
  questionCount: number;
};

export type QuizCatalog = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  publisher: string;
  sourceUrl: string | null;
  edition: string | null;
  audience: "Adults" | "Youth";
  questionCount: number;
  sections: QuizSection[];
  // Kurzinfo zur Übungsprüfung; null = dieser Katalog hat keine. Fehlt das Feld
  // (ältere, noch zwischengespeicherte Antwort), gilt es wie null.
  exam?: QuizExamInfo | null;
};

export type QuizExamInfo = {
  questionCount: number;
  maxPoints: number;
  passPoints: number;
  passPercent: number;
};

export type QuizOption = {
  id: string;
  text: string;
  isCorrect: boolean;
  // Gesetzt, wenn die Antwort selbst ein Bild ist ("Welcher Hund zeigt eine
  // Spielhaltung?" - drei Zeichnungen, je eine je Antwort).
  imageName: string | null;
};

// Ein zuzuordnender Begriff ("Boxer", "Angst") samt richtigem Schlüssel.
export type QuizTerm = {
  id: string;
  text: string;
  solutionKey: string;
};

// Ein wählbarer Schlüssel. label ist leer, wenn die Schlüssel aus einer
// Abbildung stammen - dann sind es die Ziffern im Bild.
export type QuizKey = {
  key: string;
  label: string | null;
};

// Zuordnungen werden zugeordnet (Begriff -> Schlüssel) und vom Server geprüft.
// Nur die offenen Freitextfragen tragen statt Antworten eine Musterlösung, die
// man sich selbst abnimmt - die kann niemand automatisch prüfen.
export type QuizQuestionKind = "SingleChoice" | "MultipleChoice" | "Assignment" | "FreeText";

export type QuizQuestionState = {
  box: number;
  lastWasCorrect: boolean;
  correctCount: number;
  wrongCount: number;
  dueAt: string | null;
};

export type QuizQuestion = {
  id: string;
  number: string;
  section: string;
  sectionName: string;
  kind: QuizQuestionKind;
  text: string;
  imageName: string | null;
  sampleSolution: string | null;
  options: QuizOption[];
  terms: QuizTerm[];
  keys: QuizKey[];
  state: QuizQuestionState | null;
};

export type QuizSectionProgress = {
  key: string;
  name: string;
  total: number;
  answered: number;
  correct: number;
  mastered: number;
  inMistakes: number;
};

export type QuizProgress = {
  catalogCode: string;
  total: number;
  answered: number;
  // Fragen, deren letzte Antwort richtig war - bewegt sich mit jeder Antwort.
  correct: number;
  // Fragen ab Leitner-Fach 4, also mehrfach richtig an verschiedenen Tagen.
  mastered: number;
  inMistakes: number;
  dueNow: number;
  neverSeen: number;
  percentCorrect: number;
  percentMastered: number;
  sections: QuizSectionProgress[];
};

export type QuizSession = {
  catalogCode: string;
  mode: QuizMode;
  questions: QuizQuestion[];
  progress: QuizProgress;
  // Nichts mehr fällig und nichts mehr offen - der Moment für "von vorne".
  roundComplete: boolean;
};

export type QuizMode = "learn" | "mistakes" | "all";

export type QuizAnswerResult = {
  correct: boolean;
  box: number;
  dueAt: string | null;
  correctOptionIds: string[];
  // Bei Zuordnungen: je Begriffs-Id, ob sie richtig zugeordnet war.
  termResults: Record<string, boolean>;
  // Der Lernstand NACH dieser Antwort - damit der Balken sich sofort bewegt.
  progress: QuizProgress | null;
};

// ---- Sachkunde-Übungsprüfung ----

// Die gezogene Prüfung: Fragen OHNE Lösungen.
export type QuizExam = {
  catalogCode: string;
  // Zufällige Abgabe-Kennung vom Server: schließt die Doppelabgabe. Optional,
  // weil eine vor dem Ausrollen gezogene Prüfung (sessionStorage) sie noch nicht trägt.
  submissionId?: string;
  questionCount: number;
  maxPoints: number;
  passPoints: number;
  passPercent: number;
  questions: QuizExamQuestion[];
};

export type QuizExamQuestion = {
  id: string;
  number: string;
  section: string;
  sectionName: string;
  kind: QuizQuestionKind;
  text: string;
  imageName: string | null;
  options: { id: string; text: string; imageName: string | null }[];
  terms: { id: string; text: string }[];
  keys: QuizKey[];
};

// Antwort auf eine Frage der Prüfung; leer = unbeantwortet.
export type QuizExamAnswer = {
  questionId: string;
  selectedOptionIds: string[];
  assignments: Record<string, string>;
};

export type QuizExamSectionResult = {
  key: string;
  name: string;
  points: number;
  maxPoints: number;
};

export type QuizExamQuestionResult = {
  questionId: string;
  correct: boolean;
  points: number;
  maxPoints: number;
  correctOptionIds: string[];
  // Bei Zuordnungen: Begriffs-Id -> richtiger Schlüssel.
  correctAssignments: Record<string, string>;
};

export type QuizExamResult = {
  points: number;
  maxPoints: number;
  passPoints: number;
  passPercent: number;
  percent: number;
  passed: boolean;
  questionCount: number;
  correctCount: number;
  saved: boolean;
  sections: QuizExamSectionResult[];
  questions: QuizExamQuestionResult[];
};

export type QuizExamAttempt = {
  id: string;
  submittedAt: string;
  points: number;
  maxPoints: number;
  percent: number;
  passed: boolean;
  questionCount: number;
  correctCount: number;
  sections: QuizExamSectionResult[];
};

export type QuizExamHistory = {
  catalogCode: string;
  attempts: QuizExamAttempt[];
  passedOfLastFive: number;
  lastFiveCount: number;
};

// ---- Sachkunde-Verwaltung (nur Admin) ----

export type AdminQuizOption = {
  id: string;
  kind: "Answer" | "Term" | "Label";
  text: string;
  isCorrect: boolean;
  matchKey: string | null;
  imageName: string | null;
  sortOrder: number;
  // Hinweise auf auffällige Textstellen - kein Urteil, nur ein Wink.
  flags: string[];
};

export type AdminQuizQuestion = {
  id: string;
  catalogCode: string;
  catalogName: string;
  number: string;
  section: string;
  sectionName: string;
  kind: QuizQuestionKind;
  text: string;
  sampleSolution: string | null;
  imageName: string | null;
  // Gesetzt, sobald jemand die Frage von Hand überarbeitet hat - der Seeder
  // lässt sie dann in Ruhe.
  editedAt: string | null;
  options: AdminQuizOption[];
  flags: string[];
};

// ---- Geführter Erststart ----

// Woran der Erststart gerade steht. Nach dem Hund gabelt sich der Weg: selbst
// loslegen (Ziel, erstes Training) oder über den Verein (beitreten, Gruppe).
// Beides führt ans Ziel - erledigt ist der Erststart, sobald EINER gegangen ist.
export type OnboardingStatus = {
  hasDog: boolean;
  firstDogId: string | null;
  hasGoal: boolean;
  hasTraining: boolean;
  hasClubMembership: boolean;
  // Anfrage gestellt, Freigabe steht aus - kein offener Schritt mehr.
  hasPendingClubRequest: boolean;
  hasGroupMembership: boolean;
  hasPendingGroupRequest: boolean;
  isDismissed: boolean;
  isComplete: boolean;
  // Wann das erste Training angelegt wurde (nicht: für welchen Tag). Fehlt bei
  // einem Zwischenstand aus der Zeit davor.
  firstTrainingAt?: string | null;
};

// ---- Startseite ----

// Die gelegte Spur, wie Recorder und Ergebnis-Fenster sie brauchen: die Legung mit den Angaben, die sie
// lesen - ohne Abläufe, Wetter, Kommentar und Entwicklungs-Schalter. Die Startseite bekommt nur das
// (DashboardSpurDto); eine volle GpsTrack passt auch hierher.
export type AblaufSpur = Pick<
  GpsTrack,
  | "id"
  | "trainingSessionId"
  | "lengthMeters"
  | "ageMinutes"
  | "surface"
  | "points"
  | "kind"
  | "doubleBlind"
  | "negativeTrail"
  | "scentArticle"
  | "verfahren"
  | "wildart"
  | "schweissMl"
  | "stehzeitStunden"
>;

// Was der Server nach dem Ändern einer einzelnen Angabe einer Fährte zurückgibt (PUT .../trail, .../verdeckt,
// .../stats): nur diese Angaben, ohne Punkte und Abläufe. Die Aufrufer legen sie über die geladene Fährte.
export type GpsTrackAngaben = Pick<GpsTrack, "id" | "ageMinutes" | "doubleBlind" | "negativeTrail" | "scentArticle" | "excludeFromStats" | "pruefungsstufe">;

// Ein Hund mit allem, was die Startseite von ihm braucht (GET /api/dashboard,
// siehe DashboardService). Ein Aufruf statt einer Anfrage je Hund und Abschnitt.
export type DashboardHund = {
  dog: Dog;
  // Wirksame Sportarten des Hundes; leer heißt "keine Einschränkung".
  sportIds: string[];
  // Aktive Ziele mit Trainingsplan - Quelle für "Diese Woche".
  activeGoals: Goal[];
  // Noch suchbare Spuren ohne Ablauf (Fährte 4, Trail 48, Schweißfährte 72 Stunden nach dem Legen) - Quelle für
  // "Heute gelegt" / "Zuletzt gelegt"; der Name stammt aus der Zeit, als es nur die von heute waren.
  tracksToday: AblaufSpur[];
  // Fehlen, wenn die Antwort aus dem Lesecache von vor diesen Feldern stammt.
  lastTraining?: LetztesTraining | null;
  hasTrainingRhythm?: boolean;
  // Gewählte Trainingstage als Bitmaske (Mo = 1 ... So = 64); 0 = keine.
  trainingDays?: number;
};

/** Das jüngste Training eines Hundes (Backend: LetztesTrainingDto). */
export type LetztesTraining = {
  sessionId: string;
  date: string;
  // exerciseId null: Freitext, der Name ist dann der Freitext.
  exercises: { exerciseId: string | null; name: string; nameEn: string | null }[];
};

// Trainer-Feedback, auf das noch nicht reagiert wurde (Danke/Verstanden/
// Rückfrage) - Quelle der Feedback-Karte. Spiegel von Application/Training/OpenFeedbackDto.
export type OffenesFeedback = {
  sessionId: string;
  dogId: string;
  dogName: string;
  // null, wenn das Konto der Trainer:in nicht mehr existiert.
  trainerName: string | null;
  feedback: string;
  feedbackAt: string | null;
};

export type DashboardDaten = {
  dogs: DashboardHund[];
  openFeedback: OffenesFeedback[];
  /** Eigene offene Gruppeneinladungen (als Mitglied). */
  groupInvitations: DashboardGruppeneinladung[];
  /** Eigene offene Vereinseinladungen. */
  clubInvitations: DashboardVereinseinladung[];
};

/** Eine offene Einladung in eine Trainingsgruppe (Backend: DashboardGroupInvitationDto). */
export type DashboardGruppeneinladung = {
  groupId: string;
  groupName: string;
  clubName: string | null;
};

/** Eine offene Einladung in einen Verein (Backend: DashboardClubInvitationDto). */
export type DashboardVereinseinladung = {
  clubId: string;
  clubName: string;
};

/**
 * Persönliche Einstellungen (siehe docs/VERBAENDE_SPRACHEN_MODULE.md).
 *
 * Zwei verschiedene Modelle, absichtlich: `disabledModules` ist eine
 * NEGATIV-Liste - gespeichert wird, was abgewählt wurde, damit ein künftig
 * hinzukommendes Modul bei allen von selbst erscheint. `sportIds` ist eine
 * POSITIV-Liste - die Aussage ist "ich mache genau das", eine neue Sportart
 * soll sich niemandem aufdrängen. Leer heißt dort "keine Einschränkung".
 */
export type UserPreferences = {
  locale: string | null;
  /** Geltungsbereich der Prüfungsordnungen (ISO 3166-1 alpha-2), null = Vorgabe. */
  country: string | null;
  /** Schriftgröße der Oberfläche (siehe lib/schriftgroesse.ts), null = Vorgabe. */
  fontScale: string | null;
  disabledModules: string[];
  sportIds: string[];
  /** Ob wichtige Benachrichtigungen (Einladungen, Entscheidungen) auch per E-Mail kommen. Vorgabe: ja. */
  emailNotifications: boolean;
  /** Erinnerungen (Glocke + Push): Termin am Vortag, noch nicht abgelaufene Fährte, offene Rückmeldungen. Vorgabe: alle an. */
  reminderSessions: boolean;
  reminderTracks: boolean;
  reminderTrainerSummary: boolean;
  /** Wochentage der Zusammenfassung für Trainer:innen als Bitmaske (Mo = 1 ... So = 64, lib/erinnerungen.ts). Vorgabe: Sonntag. */
  trainerSummaryDays: number;
  /** Uhrzeit der Zusammenfassung, volle Stunde 8 bis 21 (Vereinszeit). Vorgabe: 18. */
  trainerSummaryHour: number;
  /** Erinnerung an ablaufende Impfungen, fällige Entwurmung und Tierarzttermine. Vorgabe: ja. */
  reminderHealth: boolean;
  /** Erinnerung vor dem Training an den Merkzettel des Hundes. Vorgabe: ja. */
  reminderTrainingNotes: boolean;
  /** Trainingstag, Nachfrage zum zweiten Training und nach einer Pause. Vorgabe: ja. */
  reminderTrainingDays: boolean;
  /** Wochenrückblick am Sonntagabend. Vorgabe: ja. */
  reminderWeeklyReview: boolean;
  /** Schrittlänge in cm (40 bis 120) für die Umrechnung der Fährtenlänge in Schritte, null = Standard (lib/schritte.ts). */
  stepLengthCm: number | null;
  /** Farbsichere Darstellung (Ampel in Blau, Gelb, Rot) für Rot-Grün-Schwäche, siehe lib/farbsicher.ts. Vorgabe: aus. */
  colorSafe: boolean;
  /** Zeitzone des Geräts (IANA-Kennung), vom Gerät gemeldet; null = noch nicht gemeldet, es gilt Europe/Berlin. */
  timeZone: string | null;
  /** Gewählte Einträge der unteren Leiste am Telefon (siehe lib/leiste.ts); null = Vorgabe. */
  bottomNavItems: string[] | null;
};

/** Ein wählbarer Geltungsbereich - Spiegel von Application/Sports/CountryDto. */
export type Country = {
  code: string;
  regulationCount: number;
};

/** Schlüssel der abschaltbaren Module - Spiegel von Application/Preferences/Modules.cs. */
export const MODULE = {
  faehrte: "faehrte",
  sachkunde: "sachkunde",
  gruppentraining: "gruppentraining",
  wetter: "wetter",
  statistik: "statistik",
  gesundheit: "gesundheit",
} as const;

/**
 * Antrag auf einen neuen Verein.
 *
 * `status` kommt NUMERISCH: 0 = offen, 1 = freigegeben, 2 = abgelehnt.
 * Die API hat keinen JsonStringEnumConverter (wie bei DogCondition und
 * ExerciseDifficulty) - ein Textvergleich ginge hier still schief.
 */
export type ClubRegistration = {
  id: string;
  name: string;
  description: string | null;
  requestedByUserId: string;
  requestedByEmail: string;
  requestedByName: string;
  status: 0 | 1 | 2;
  requestedAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  clubId: string | null;
};

export const CLUB_REGISTRATION_STATUS = { offen: 0, freigegeben: 1, abgelehnt: 2 } as const;

/** Antwort von POST /api/admin/testmail ("Testmail senden" im Adminbereich). */
export type AdminTestmailErgebnis = {
  /** false: kein SMTP konfiguriert - es wurde nichts verschickt. */
  versandEingerichtet: boolean;
  /** Ob der Mailserver die Mail angenommen hat (zugestellt ist sie damit noch nicht). */
  versendet: boolean;
  /** Antwort bzw. Fehler des Mailservers, wenn er die Mail nicht angenommen hat. */
  fehler: string | null;
};

/** Antwort von POST /api/admin/testpush ("Test-Push an mich" im Adminbereich). */
export type AdminTestpushErgebnis = {
  /** false: Server ohne VAPID-Schlüssel oder ohne Frontend-Adresse - nichts verschickt. */
  pushEingerichtet: boolean;
  /** Auf wie vielen eigenen Geräten Push eingeschaltet ist - an die geht die Meldung. */
  geraete: number;
};


// ---- Prüfungen des Vereins (Backend: ClubExamDtos.cs) ----

// Zahlen, keine Namen - die API überträgt Enums numerisch.
export const PRUEFUNG_STATUS = { Geplant: 0, Fertig: 1, Abgesagt: 2 } as const;
export type PruefungStatus = (typeof PRUEFUNG_STATUS)[keyof typeof PRUEFUNG_STATUS];

export const PRUEFUNG_ERGEBNIS = { Offen: 0, Bestanden: 1, NichtBestanden: 2, NichtAngetreten: 3 } as const;
export type PruefungErgebnis = (typeof PRUEFUNG_ERGEBNIS)[keyof typeof PRUEFUNG_ERGEBNIS];

export const TEAM_ART = { Mitglied: 0, Gast: 1, EhemaligesMitglied: 2 } as const;
export type TeamArt = (typeof TEAM_ART)[keyof typeof TEAM_ART];

/** Eine Ordnung eines Prüfungstags; maxPoints nur im Detail (null = keine Punktwertung). */
export type PruefungOrdnung = { id: string; name: string; nameEn?: string | null; maxPoints?: number | null };

/** Datum, Ort und Ordnungen des nächsten Prüfungstags (ClubExamHinweisDto). */
export type VereinsPruefungHinweis = { date: string; location: string; regulations: PruefungOrdnung[] };

export type VereinsPruefungListe = {
  id: string;
  date: string;
  /** "HH:mm:ss" */
  startTime: string | null;
  location: string;
  status: PruefungStatus;
  teamCount: number;
  passedCount: number;
  regulations: PruefungOrdnung[];
};

export type PruefungReifeUebung = { exerciseId: string; name: string; nameEn?: string | null; isMandatory: boolean; zustand: ReifeZustand };

/** Prüfungsreife für die Prüfungsleitung: Ampel, Zählung, was noch fehlt - sonst nichts (ClubExamReifeDto). */
export type PruefungReife = { ampel: ReifeAmpel; sicher: number; wackelig: number; offen: number; fehlend: PruefungReifeUebung[] };

export type PruefungTeam = {
  id: string;
  regulationId: string;
  /** Platz in der Starterliste der Ordnung, von 1 an. */
  startNumber: number;
  kind: TeamArt;
  handlerName: string | null;
  dogName: string | null;
  breed: string | null;
  birthday: string | null;
  /** Verein und Rasse eines Gast-Teams, frei geschrieben. */
  info: string | null;
  /** Nur bei Mitglied-Teams ohne Ergebnis und mit laufendem Ziel zur Ordnung. */
  reife: PruefungReife | null;
  result: PruefungErgebnis;
  score: number | null;
  resultNote: string | null;
};

export type VereinsPruefung = {
  id: string;
  clubId: string;
  clubName: string;
  date: string;
  startTime: string | null;
  location: string;
  judgeName: string | null;
  registrationDeadline: string | null;
  note: string | null;
  status: PruefungStatus;
  offeredRegulations: PruefungOrdnung[];
  /** Angebotene und die der Teams zusammen. */
  regulations: PruefungOrdnung[];
  entries: PruefungTeam[];
};

export type PruefungKandidat = {
  userId: string;
  firstName: string;
  lastName: string;
  dogs: { id: string; name: string; breed: string | null; birthday: string | null }[];
};

/** "Gemeldet: ..." auf der Hundeseite (DogExamRegistrationDto). */
export type HundMeldung = { entryId: string; date: string; clubName: string; regulation: PruefungOrdnung };

// Arbeitseinsätze des Vereins (ClubWorkService): Verwaltung schreibt, Verwaltung und Vorstand lesen.

export type ArbeitseinsatzListe = {
  id: string;
  date: string;
  title: string;
  durationMinutes: number;
  helperCount: number;
  totalMinutes: number;
};

/** Eine abgehakte Person; `former`: nicht mehr im Verein (Namen leer, Anzeige "Ehemaliges Mitglied"). */
export type ArbeitseinsatzHelfer = {
  /** Id der Teilnahme, nicht der Person. */
  id: string;
  userId: string | null;
  firstName: string;
  lastName: string;
  former: boolean;
  /** Die Minuten, die zählen: die abweichenden, sonst die Dauer des Einsatzes. */
  minutes: number;
  /** Die Minuten weichen von der Dauer des Einsatzes ab. */
  custom: boolean;
  /** Gesetzt bei einer Person ohne Dogity-Konto (`guest`); dann ist `userId` leer. */
  guestId: string | null;
  guest: boolean;
};

/** Eine Person, die zu einem Arbeitseinsatz zugesagt hat ("Ich helfe mit"). */
export type ArbeitseinsatzZusage = { userId: string; firstName: string; lastName: string };

export type Arbeitseinsatz = {
  id: string;
  clubId: string;
  clubName: string;
  date: string;
  title: string;
  note: string | null;
  durationMinutes: number;
  participants: ArbeitseinsatzHelfer[];
  /** Zusagen und Absagen (Vorschau Vereinsleben): Zahlen; die Namen nur der Zusagen, ohne Schalter `null`. */
  comingCount?: number;
  notComingCount?: number;
  coming?: ArbeitseinsatzZusage[] | null;
};

export type ArbeitseinsatzKandidat = { userId: string; firstName: string; lastName: string };

/** Eine Helfer:in ohne Dogity-Konto, von der Verwaltung angelegt; der Nachname kann leer sein. */
export type ArbeitseinsatzGast = { id: string; firstName: string; lastName: string };

/**
 * Eine Zeile der Vereinsliste (VL8): ein Dogity-Konto mit Mitgliedschaft (`recordId` leer, solange keine Stammdaten
 * angelegt sind) oder eine Person ohne Konto (`userId` leer). `familySize`: beim Hauptmitglied es selbst plus
 * Angehörige, sonst 0; `familyHeadId` ist die `recordId` des Hauptmitglieds.
 */
export type VereinsMitglied = {
  recordId: string | null;
  userId: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  hasAccount: boolean;
  memberNumber: string | null;
  joinedOn: string | null;
  leftOn: string | null;
  familyHeadId: string | null;
  familyHeadName: string | null;
  familySize: number;
  isFormer: boolean;
  /** Notiz der Verwaltung (Teil B); die Liste sehen ohnehin nur Mitgliederverwaltung, Verwaltung und Vorstand. */
  note: string | null;
  /** Der Beitrag im gewählten Jahr: bezahlt, offen, über das Hauptmitglied (Angehörige) oder nicht aktiv (Ein-/Austritt). */
  feeStatus: BeitragsStatus;
};

export type BeitragsStatus = "paid" | "open" | "viaFamily" | "notActive";

/** Eine Zeile des CSV-Imports und was der Server dazu sagt (Backend: ClubImportStatus); `account`: Angaben für ein Konto-Mitglied angelegt. */
export type MitgliederImportStatus = "new" | "updated" | "account" | "unchanged" | "error";

export type MitgliederImportErgebnis = {
  rows: { status: MitgliederImportStatus; message: string | null }[];
  new: number;
  updated: number;
  account: number;
  unchanged: number;
  errors: number;
};

/** Eine Zeile der Jahresauswertung; in der Sammelzeile der Ehemaligen sind die Namen leer, `guest`: ohne Dogity-Konto. */
export type ArbeitseinsatzZeile = {
  firstName: string;
  lastName: string;
  eventCount: number;
  minutes: number;
  guest?: boolean;
  /** Soll erfüllt; `null`/fehlt, wenn der Verein kein Soll gesetzt hat. */
  met?: boolean | null;
};

export type ArbeitseinsatzAuswertung = {
  year: number;
  /** Jahre mit Einsätzen, das neueste zuerst. */
  years: number[];
  eventCount: number;
  participationCount: number;
  totalMinutes: number;
  rows: ArbeitseinsatzZeile[];
  former: ArbeitseinsatzZeile | null;
  /** Soll in Stunden je Mitglied und Jahr (Vorschau Vereinsleben); `null` = kein Soll. */
  targetHours?: number | null;
};

export type MeinArbeitseinsatz = { id: string; date: string; title: string; minutes: number };

export type MeineArbeitseinsaetze = {
  year: number;
  yearEventCount: number;
  yearMinutes: number;
  items: MeinArbeitseinsatz[];
  /** Soll des Vereins in Stunden (Vorschau Vereinsleben); `null` = keins. */
  targetHours?: number | null;
};

/** Antwort von GET /api/wartungshinweis; die Schnittstelle liefert 204, solange nichts anzuzeigen ist. */
export type Wartungshinweis = {
  /** Eigener Text des Betreibers; null = Standardtext. */
  text: string | null;
  beginn: string;
  ende: string | null;
  /** Die Wartung hat begonnen. */
  laeuft: boolean;
  /** Schlüssel fürs Wegklicken: ein geänderter Hinweis erscheint wieder. */
  geaendertAm: string;
};

/** Der gespeicherte Hinweis im Adminbereich (GET/PUT /api/admin/wartungshinweis); alles leer, solange keiner gesetzt wurde. */
export type WartungshinweisAdmin = {
  text: string | null;
  beginn: string | null;
  ende: string | null;
  aktiv: boolean;
  geaendertAm: string | null;
};

// Mitteilungen an Verein oder Gruppe (ClubAnnouncementDto); groupId/groupName leer = ganzer Verein.
export type Mitteilung = {
  id: string;
  title: string;
  body: string;
  isImportant: boolean;
  createdAt: string;
  groupId: string | null;
  groupName: string | null;
  /** Leer nach der Kontolöschung der Verfasser:in. */
  authorName: string | null;
  canDelete: boolean;
};

/** Wohin die Person schreiben darf (AnnouncementTargetsDto). */
export type MitteilungsZiele = {
  canWriteClub: boolean;
  groups: { id: string; name: string }[];
};

// Vereinskalender (ClubCalendarEntryDto): nur Eckdaten, nach Zeit sortiert.
export type KalenderArt = "gruppentermin" | "vereinstermin" | "pruefung" | "arbeitseinsatz";

export type KalenderEintrag = {
  art: KalenderArt;
  id: string;
  /** Beim Prüfungstag leer - die Oberfläche benennt ihn. */
  titel: string | null;
  /** Der Tag in Vereinszeit, "JJJJ-MM-TT". */
  date: string;
  /** Beginn; leer bei ganztägigen Einträgen. */
  startsAt: string | null;
  durationMinutes: number | null;
  ganztags: boolean;
  ort: string | null;
  notiz: string | null;
  abgesagt: boolean;
  groupId: string | null;
  groupName: string | null;
  /** Eigene Zu-/Absage (Gruppen- und Vereinstermin): true = kommt, false = kann nicht, null = offen. */
  myResponse: boolean | null;
  /** Vereinstermin: nur für die Verwaltung; Arbeitseinsatz: für alle Vereinsleute (nur Zahlen). */
  zusagen: number | null;
  absagen: number | null;
  kannVerwalten: boolean;
  /** Ob man zu- oder absagen kann - beim Gruppentermin nur als Gruppenmitglied, nicht als Leitung. */
  kannAntworten: boolean;
  ordnungen: PruefungOrdnung[] | null;
  meldeschluss: string | null;
};
