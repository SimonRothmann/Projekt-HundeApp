using Dogity.Application.Abstractions;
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
using Dogity.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Infrastructure.Persistence;

/// <summary>
/// Zentraler DbContext. Erbt von IdentityDbContext, damit Identity-Tabellen
/// (users/roles/user_roles) und Domain-Tabellen in derselben Datenbank
/// verwaltet werden - passend zum "modularer Monolith"-Prinzip aus
/// ARCHITECTURE.md.
/// </summary>
public class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options), IApplicationDbContext
{
    public DbSet<Dog> Dogs => Set<Dog>();
    public DbSet<DogOwner> DogOwners => Set<DogOwner>();
    public DbSet<DogImage> DogImages => Set<DogImage>();
    public DbSet<DogPause> DogPauses => Set<DogPause>();
    public DbSet<DogHealthRecord> DogHealthRecords => Set<DogHealthRecord>();
    public DbSet<DogTrainingRhythm> DogTrainingRhythms => Set<DogTrainingRhythm>();

    public DbSet<Country> Countries => Set<Country>();
    public DbSet<Sport> Sports => Set<Sport>();
    public DbSet<Regulation> Regulations => Set<Regulation>();
    public DbSet<RegulationVersion> RegulationVersions => Set<RegulationVersion>();
    public DbSet<Exercise> Exercises => Set<Exercise>();
    public DbSet<RegulationExercise> RegulationExercises => Set<RegulationExercise>();

    public DbSet<TrainingSession> TrainingSessions => Set<TrainingSession>();
    public DbSet<TrainingExercise> TrainingExercises => Set<TrainingExercise>();
    public DbSet<TrainingNote> TrainingNotes => Set<TrainingNote>();

    public DbSet<Goal> Goals => Set<Goal>();
    public DbSet<GoalExerciseScore> GoalExerciseScores => Set<GoalExerciseScore>();
    public DbSet<TrainingPlan> TrainingPlans => Set<TrainingPlan>();
    public DbSet<TrainingPlanItem> TrainingPlanItems => Set<TrainingPlanItem>();
    public DbSet<TrainingPlanWeekConfig> TrainingPlanWeekConfigs => Set<TrainingPlanWeekConfig>();
    public DbSet<ExerciseMastery> ExerciseMasteries => Set<ExerciseMastery>();

    public DbSet<Club> Clubs => Set<Club>();
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<GroupTrainer> GroupTrainers => Set<GroupTrainer>();
    public DbSet<GroupRegistration> GroupRegistrations => Set<GroupRegistration>();
    public DbSet<GroupRegistrationAttendance> GroupRegistrationAttendances => Set<GroupRegistrationAttendance>();
    public DbSet<TrainerAssignment> TrainerAssignments => Set<TrainerAssignment>();
    public DbSet<ClubTrainer> ClubTrainers => Set<ClubTrainer>();
    public DbSet<ClubMembership> ClubMemberships => Set<ClubMembership>();
    public DbSet<ClubRegistration> ClubRegistrations => Set<ClubRegistration>();
    public DbSet<GroupTrainingExercise> GroupTrainingExercises => Set<GroupTrainingExercise>();
    public DbSet<GroupTrainingUnit> GroupTrainingUnits => Set<GroupTrainingUnit>();
    public DbSet<GroupTrainingUnitItem> GroupTrainingUnitItems => Set<GroupTrainingUnitItem>();
    public DbSet<GroupTrainingSession> GroupTrainingSessions => Set<GroupTrainingSession>();
    public DbSet<GroupTrainingSessionItem> GroupTrainingSessionItems => Set<GroupTrainingSessionItem>();
    public DbSet<GroupTrainingSessionTrainer> GroupTrainingSessionTrainers => Set<GroupTrainingSessionTrainer>();
    public DbSet<GroupTrainingSessionResponse> GroupTrainingSessionResponses => Set<GroupTrainingSessionResponse>();
    public DbSet<GroupTrainingAttendance> GroupTrainingAttendances => Set<GroupTrainingAttendance>();
    public DbSet<ClubExam> ClubExams => Set<ClubExam>();
    public DbSet<ClubExamRegulation> ClubExamRegulations => Set<ClubExamRegulation>();
    public DbSet<ClubExamEntry> ClubExamEntries => Set<ClubExamEntry>();
    public DbSet<ClubExamEntryExerciseScore> ClubExamEntryExerciseScores => Set<ClubExamEntryExerciseScore>();
    public DbSet<ClubEvent> ClubEvents => Set<ClubEvent>();
    public DbSet<ClubEventResponse> ClubEventResponses => Set<ClubEventResponse>();
    public DbSet<ClubAnnouncement> ClubAnnouncements => Set<ClubAnnouncement>();
    public DbSet<ClubWorkEvent> ClubWorkEvents => Set<ClubWorkEvent>();
    public DbSet<ClubWorkParticipation> ClubWorkParticipations => Set<ClubWorkParticipation>();
    public DbSet<ClubWorkGuest> ClubWorkGuests => Set<ClubWorkGuest>();
    public DbSet<ClubWorkSignup> ClubWorkSignups => Set<ClubWorkSignup>();
    public DbSet<ClubMemberRecord> ClubMemberRecords => Set<ClubMemberRecord>();
    public DbSet<ClubMemberFee> ClubMemberFees => Set<ClubMemberFee>();

    public DbSet<UserPreference> UserPreferences => Set<UserPreference>();
    public DbSet<UserDisabledModule> UserDisabledModules => Set<UserDisabledModule>();
    public DbSet<UserSportSelection> UserSportSelections => Set<UserSportSelection>();
    public DbSet<DogSportSelection> DogSportSelections => Set<DogSportSelection>();

    public DbSet<GpsTrack> GpsTracks => Set<GpsTrack>();
    public DbSet<GpsPoint> GpsPoints => Set<GpsPoint>();
    public DbSet<GpsWalkRun> GpsWalkRuns => Set<GpsWalkRun>();
    public DbSet<GpsWalkPoint> GpsWalkPoints => Set<GpsWalkPoint>();
    public DbSet<GpsWalkStop> GpsWalkStops => Set<GpsWalkStop>();
    public DbSet<GpsWalkRunLeg> GpsWalkRunLegs => Set<GpsWalkRunLeg>();
    public DbSet<GpsWalkRunCorner> GpsWalkRunCorners => Set<GpsWalkRunCorner>();
    public DbSet<GpsWalkRunDistraction> GpsWalkRunDistractions => Set<GpsWalkRunDistraction>();
    public DbSet<GpsWalkRunArticle> GpsWalkRunArticles => Set<GpsWalkRunArticle>();

    public DbSet<QuizCatalog> QuizCatalogs => Set<QuizCatalog>();
    public DbSet<QuizQuestion> QuizQuestions => Set<QuizQuestion>();
    public DbSet<QuizOption> QuizOptions => Set<QuizOption>();
    public DbSet<QuizMastery> QuizMasteries => Set<QuizMastery>();
    public DbSet<QuizExamAttempt> QuizExamAttempts => Set<QuizExamAttempt>();

    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<PushSubscription> PushSubscriptions => Set<PushSubscription>();
    public DbSet<SentReminder> SentReminders => Set<SentReminder>();

    public DbSet<Wartungshinweis> Wartungshinweise => Set<Wartungshinweis>();
    public DbSet<GastzugangTag> GastzugangTage => Set<GastzugangTag>();

    public DbSet<Identity.RefreshToken> RefreshTokens => Set<Identity.RefreshToken>();

    public bool UnterstuetztMassenbefehle => Database.IsRelational();

    public async Task InTransaktionAsync(Func<Task> arbeit, CancellationToken ct = default)
    {
        if (!UnterstuetztMassenbefehle || Database.CurrentTransaction is not null)
        {
            await arbeit();
            return;
        }

        // Über die Ausführungsstrategie, damit die Transaktion auch mit einer Wiederholungsstrategie
        // (derzeit nicht eingerichtet) als Ganzes wiederholt wird.
        await Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaktion = await Database.BeginTransactionAsync(ct);
            await arbeit();
            await transaktion.CommitAsync(ct);
        });
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        // Identity-Tabellen auf die Namenskonvention aus DATABASE.md mappen
        // (Plural, snake_case).
        builder.Entity<ApplicationUser>().ToTable("users");
        builder.Entity<IdentityRole<Guid>>().ToTable("roles");
        builder.Entity<IdentityUserRole<Guid>>().ToTable("user_roles");
        builder.Entity<IdentityUserClaim<Guid>>().ToTable("user_claims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("user_logins");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("user_tokens");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("role_claims");

        builder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);

        // Soft Delete: gelöschte Datensätze werden standardmäßig aus allen
        // Abfragen ausgeblendet (siehe AI_RULES.md "Nie: Daten löschen ohne Migration").
        builder.Entity<Dog>().HasQueryFilter(e => e.DeletedAt == null);
        // Offene Einladungen gelten nirgends (siehe DogOwnerStatus.Invited) -
        // derselbe Filter hält alle Zugriffsprüfungen und Listen korrekt, ohne
        // dass jede Abfrage auf DogOwners einzeln daran denken muss. Wer
        // Einladungen sehen will, geht bewusst über IgnoreQueryFilters.
        builder.Entity<DogOwner>().HasQueryFilter(e => e.DeletedAt == null && e.Status == DogOwnerStatus.Active);
        // Zusätzlich am Hund entlang gefiltert: DogImage verlangt zwingend einen
        // Hund, und ohne diesen Zusatz warnt EF zu Recht, dass die Beziehung ins
        // Leere zeigen kann, sobald der Hund weggefiltert ist.
        builder.Entity<DogImage>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        // Wie beim Bild: Der Hund ist die Pflichtseite, sein Filter wird mitgezogen.
        builder.Entity<DogPause>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        builder.Entity<DogHealthRecord>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        builder.Entity<DogTrainingRhythm>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        builder.Entity<TrainingNote>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        // Wie beim Bild: Der Filter muss den des Hundes mittragen. Sonst
        // meldet EF zu Recht, dass die Auswahl eines weichgelöschten Hundes
        // sichtbar bliebe, obwohl der Hund es nicht ist.
        builder.Entity<DogSportSelection>().HasQueryFilter(e => e.DeletedAt == null && e.Dog!.DeletedAt == null);
        builder.Entity<ClubRegistration>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<UserPreference>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<UserDisabledModule>().HasQueryFilter(e => e.DeletedAt == null && e.UserPreference!.DeletedAt == null);
        builder.Entity<UserSportSelection>().HasQueryFilter(e => e.DeletedAt == null && e.UserPreference!.DeletedAt == null);
        builder.Entity<Sport>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Regulation>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<RegulationVersion>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Exercise>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<RegulationExercise>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<TrainingSession>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<TrainingExercise>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Goal>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GoalExerciseScore>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<TrainingPlan>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<TrainingPlanItem>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<TrainingPlanWeekConfig>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ExerciseMastery>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Club>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Group>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupMember>().HasQueryFilter(e => e.DeletedAt == null);
        // Wie bei DogImage: der Filter der Gruppe muss mitgezogen werden, weil
        // die Gruppe hier die erforderliche Seite der Beziehung ist.
        // Offene Co-Trainer-Einladungen gelten nirgends (siehe GroupTrainerStatus.Invited).
        builder.Entity<GroupTrainer>().HasQueryFilter(e => e.DeletedAt == null && e.Status == GroupTrainerStatus.Active && e.Group!.DeletedAt == null);
        // Anmeldungen zu einer Gruppe: Die Gruppe ist die erforderliche Seite der
        // Beziehung, ihr Filter wird mitgezogen - und ebenso der der Anmeldung
        // bei der Anwesenheit.
        builder.Entity<GroupRegistration>().HasQueryFilter(e => e.DeletedAt == null && e.Group!.DeletedAt == null);
        builder.Entity<GroupRegistrationAttendance>().HasQueryFilter(e => e.DeletedAt == null && e.Registration!.DeletedAt == null);
        builder.Entity<TrainerAssignment>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubTrainer>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubMembership>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingExercise>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingUnit>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingUnitItem>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingSession>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingSessionItem>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GroupTrainingSessionTrainer>().HasQueryFilter(e => e.DeletedAt == null);
        // Wie bei GroupTrainer/DogImage: der Termin ist die erforderliche Seite
        // der Beziehung, sein Filter muss mitgezogen werden.
        builder.Entity<GroupTrainingSessionResponse>().HasQueryFilter(e => e.DeletedAt == null && e.Session!.DeletedAt == null);
        builder.Entity<GroupTrainingAttendance>().HasQueryFilter(e => e.DeletedAt == null && e.Session!.DeletedAt == null);
        builder.Entity<ClubEvent>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubAnnouncement>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubEventResponse>().HasQueryFilter(e => e.DeletedAt == null && e.Event!.DeletedAt == null);
        builder.Entity<ClubExam>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubExamRegulation>().HasQueryFilter(e => e.DeletedAt == null && e.Exam!.DeletedAt == null);
        builder.Entity<ClubExamEntry>().HasQueryFilter(e => e.DeletedAt == null && e.Exam!.DeletedAt == null);
        builder.Entity<ClubExamEntryExerciseScore>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubWorkEvent>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubWorkParticipation>().HasQueryFilter(e => e.DeletedAt == null && e.Event!.DeletedAt == null);
        builder.Entity<ClubWorkGuest>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubMemberRecord>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubMemberFee>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<ClubWorkSignup>().HasQueryFilter(e => e.DeletedAt == null && e.Event!.DeletedAt == null);
        builder.Entity<GpsTrack>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsPoint>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkRun>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkPoint>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkStop>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkRunLeg>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkRunCorner>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkRunDistraction>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<GpsWalkRunArticle>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<QuizCatalog>().HasQueryFilter(e => e.DeletedAt == null);
        // Wie bei DogImage/GroupTrainer: der Filter der Pflichtbeziehung muss
        // mitgezogen werden, sonst warnt EF zu Recht vor Verweisen ins Leere.
        builder.Entity<QuizQuestion>().HasQueryFilter(e => e.DeletedAt == null && e.Catalog!.DeletedAt == null);
        builder.Entity<QuizOption>().HasQueryFilter(e => e.DeletedAt == null && e.Question!.DeletedAt == null);
        builder.Entity<QuizMastery>().HasQueryFilter(e => e.DeletedAt == null && e.Question!.DeletedAt == null);
        builder.Entity<QuizExamAttempt>().HasQueryFilter(e => e.DeletedAt == null && e.Catalog!.DeletedAt == null);
        builder.Entity<Notification>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<PushSubscription>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<SentReminder>().HasQueryFilter(e => e.DeletedAt == null);
        builder.Entity<Wartungshinweis>().HasQueryFilter(e => e.DeletedAt == null);
    }
}
