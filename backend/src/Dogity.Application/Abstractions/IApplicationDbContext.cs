using Dogity.Domain.Betrieb;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Preferences;
using Dogity.Domain.Learning;
using Dogity.Domain.Notifications;
using Dogity.Domain.Planning;
using Dogity.Domain.Geography;
using Dogity.Domain.Sports;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Abstractions;

/// <summary>
/// Abstraktion über die Persistenz, damit Application keine Abhängigkeit
/// zu Npgsql/Identity (Infrastructure) hat - nur zu EF Core selbst
/// (DbSet/DbContext sind reine Abstraktionen ohne Provider-Bindung).
/// </summary>
public interface IApplicationDbContext
{
    DbSet<Dog> Dogs { get; }
    DbSet<DogOwner> DogOwners { get; }
    DbSet<DogImage> DogImages { get; }
    DbSet<DogPause> DogPauses { get; }
    DbSet<DogHealthRecord> DogHealthRecords { get; }
    DbSet<DogTrainingRhythm> DogTrainingRhythms { get; }

    DbSet<Country> Countries { get; }

    DbSet<Sport> Sports { get; }
    DbSet<Regulation> Regulations { get; }
    DbSet<RegulationVersion> RegulationVersions { get; }
    DbSet<Exercise> Exercises { get; }
    DbSet<RegulationExercise> RegulationExercises { get; }

    DbSet<TrainingSession> TrainingSessions { get; }
    DbSet<TrainingExercise> TrainingExercises { get; }
    DbSet<TrainingNote> TrainingNotes { get; }

    DbSet<Goal> Goals { get; }
    DbSet<GoalExerciseScore> GoalExerciseScores { get; }
    DbSet<TrainingPlan> TrainingPlans { get; }
    DbSet<TrainingPlanItem> TrainingPlanItems { get; }
    DbSet<TrainingPlanWeekConfig> TrainingPlanWeekConfigs { get; }
    DbSet<ExerciseMastery> ExerciseMasteries { get; }

    DbSet<Club> Clubs { get; }
    DbSet<Group> Groups { get; }
    DbSet<GroupMember> GroupMembers { get; }
    DbSet<GroupTrainer> GroupTrainers { get; }
    DbSet<GroupRegistration> GroupRegistrations { get; }
    DbSet<GroupRegistrationAttendance> GroupRegistrationAttendances { get; }
    DbSet<TrainerAssignment> TrainerAssignments { get; }
    DbSet<ClubTrainer> ClubTrainers { get; }
    DbSet<ClubMembership> ClubMemberships { get; }
    DbSet<ClubRegistration> ClubRegistrations { get; }
    DbSet<GroupTrainingExercise> GroupTrainingExercises { get; }
    DbSet<GroupTrainingUnit> GroupTrainingUnits { get; }
    DbSet<GroupTrainingUnitItem> GroupTrainingUnitItems { get; }
    DbSet<GroupTrainingSession> GroupTrainingSessions { get; }
    DbSet<GroupTrainingSessionItem> GroupTrainingSessionItems { get; }
    DbSet<GroupTrainingSessionTrainer> GroupTrainingSessionTrainers { get; }
    DbSet<GroupTrainingSessionResponse> GroupTrainingSessionResponses { get; }
    DbSet<GroupTrainingAttendance> GroupTrainingAttendances { get; }
    DbSet<ClubEvent> ClubEvents { get; }
    DbSet<ClubEventResponse> ClubEventResponses { get; }
    DbSet<ClubAnnouncement> ClubAnnouncements { get; }
    DbSet<ClubExam> ClubExams { get; }
    DbSet<ClubExamRegulation> ClubExamRegulations { get; }
    DbSet<ClubExamEntry> ClubExamEntries { get; }
    DbSet<ClubExamEntryExerciseScore> ClubExamEntryExerciseScores { get; }
    DbSet<ClubWorkEvent> ClubWorkEvents { get; }
    DbSet<ClubWorkParticipation> ClubWorkParticipations { get; }
    DbSet<ClubWorkGuest> ClubWorkGuests { get; }
    DbSet<ClubMemberRecord> ClubMemberRecords { get; }
    DbSet<ClubMemberFee> ClubMemberFees { get; }
    DbSet<ClubWorkSignup> ClubWorkSignups { get; }

    DbSet<UserPreference> UserPreferences { get; }
    DbSet<UserDisabledModule> UserDisabledModules { get; }
    DbSet<UserSportSelection> UserSportSelections { get; }
    DbSet<DogSportSelection> DogSportSelections { get; }

    DbSet<GpsTrack> GpsTracks { get; }
    DbSet<GpsPoint> GpsPoints { get; }
    DbSet<GpsWalkRun> GpsWalkRuns { get; }
    DbSet<GpsWalkPoint> GpsWalkPoints { get; }
    DbSet<GpsWalkStop> GpsWalkStops { get; }
    DbSet<GpsWalkRunLeg> GpsWalkRunLegs { get; }
    DbSet<GpsWalkRunCorner> GpsWalkRunCorners { get; }
    DbSet<GpsWalkRunDistraction> GpsWalkRunDistractions { get; }
    DbSet<GpsWalkRunArticle> GpsWalkRunArticles { get; }

    DbSet<QuizCatalog> QuizCatalogs { get; }
    DbSet<QuizQuestion> QuizQuestions { get; }
    DbSet<QuizOption> QuizOptions { get; }
    DbSet<QuizMastery> QuizMasteries { get; }
    DbSet<QuizExamAttempt> QuizExamAttempts { get; }

    DbSet<Notification> Notifications { get; }
    DbSet<PushSubscription> PushSubscriptions { get; }
    DbSet<SentReminder> SentReminders { get; }

    DbSet<Wartungshinweis> Wartungshinweise { get; }
    DbSet<GastzugangTag> GastzugangTage { get; }

    /// <summary>
    /// Ob die Datenbank Massenbefehle (ExecuteUpdate/ExecuteDelete) kann: Postgres ja, der
    /// In-Memory-Ersatz der Tests nein. Wer Massenbefehle nutzt, braucht für den Ersatz einen
    /// Weg über den Change Tracker (siehe GpsTrackRemoval).
    /// </summary>
    bool UnterstuetztMassenbefehle { get; }

    /// <summary>
    /// Führt <paramref name="arbeit"/> in einer Datenbank-Transaktion aus: Massenbefehle und das SaveChanges
    /// des Aufrufers gelten ganz oder gar nicht. Ohne Massenbefehle (In-Memory-Ersatz) läuft sie einfach durch.
    /// Bei einer Wiederholung durch die Ausführungsstrategie läuft <paramref name="arbeit"/> erneut.
    /// </summary>
    Task InTransaktionAsync(Func<Task> arbeit, CancellationToken ct = default);

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
