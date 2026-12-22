using Dogity.Application.Account;
using Dogity.Application.Admin;
using Dogity.Application.Betrieb;
using Dogity.Application.Community;
using Dogity.Application.Dashboard;
using Dogity.Application.Dogs;
using Dogity.Application.Learning;
using Dogity.Application.Notifications;
using Dogity.Application.Onboarding;
using Dogity.Application.Planning;
using Dogity.Application.Reminders;
using Dogity.Application.Sports;
using Dogity.Application.Stats;
using Dogity.Application.Tracking;
using Dogity.Application.Weather;
using Dogity.Application.Training;
using Microsoft.Extensions.DependencyInjection;

using Dogity.Application.Preferences;

namespace Dogity.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<IDogService, DogService>();
        services.AddScoped<IDogPauseService, DogPauseService>();
        services.AddScoped<IDogHealthService, DogHealthService>();
        services.AddScoped<IMerkzettelService, MerkzettelService>();
        services.AddScoped<ISportCatalogService, SportCatalogService>();
        services.AddScoped<IExerciseManagementService, ExerciseManagementService>();
        services.AddScoped<IRegulationManagementService, RegulationManagementService>();
        services.AddScoped<IGpsTrackEvaluationBackfill, GpsTrackEvaluationBackfill>();
        services.AddScoped<IGpsTrackOrphanCleanup, GpsTrackOrphanCleanup>();
        services.AddScoped<IAufbewahrungCleanup, AufbewahrungCleanup>();
        services.AddScoped<IWeatherEnrichmentService, WeatherEnrichmentService>();
        services.AddScoped<WetterNachtrag>();
        services.AddScoped<IRegulationImportService, RegulationImportService>();
        services.AddScoped<ITrainingService, TrainingService>();
        services.AddScoped<IExerciseMasteryService, ExerciseMasteryService>();
        services.AddScoped<IGoalService, GoalService>();
        services.AddScoped<IGpsTrackService, GpsTrackService>();
        services.AddScoped<IGroupService, GroupService>();
        services.AddScoped<ITrainerRoleService, TrainerRoleService>();
        services.AddScoped<ITrainerOpenCountsService, TrainerOpenCountsService>();
        services.AddScoped<IGroupTrainingService, GroupTrainingService>();
        services.AddScoped<IGroupTrainingScheduleService, GroupTrainingScheduleService>();
        services.AddScoped<IClubService, ClubService>();
        services.AddScoped<IVereinspaketService, VereinspaketService>();
        services.AddScoped<IClubInviteService, ClubInviteService>();
        services.AddScoped<IClubOverviewService, ClubOverviewService>();
        services.AddScoped<IClubSetupService, ClubSetupService>();
        services.AddScoped<IOeffentlicheVereinsseiteService, OeffentlicheVereinsseiteService>();
        services.AddScoped<IClubExamService, ClubExamService>();
        services.AddScoped<IClubWorkService, ClubWorkService>();
        services.AddScoped<IClubMemberRecordService, ClubMemberRecordService>();
        services.AddScoped<IClubCalendarService, ClubCalendarService>();
        services.AddScoped<IClubAnnouncementService, ClubAnnouncementService>();
        services.AddScoped<IGroupTrainingAttendanceService, GroupTrainingAttendanceService>();
        services.AddScoped<IGroupTrainingPlanService, GroupTrainingPlanService>();
        services.AddScoped<IClubWorkRetention, ClubWorkRetention>();
        services.AddScoped<IGroupRegistrationService, GroupRegistrationService>();
        services.AddScoped<IGroupRegistrationFormService, GroupRegistrationFormService>();
        services.AddScoped<IKursEinladungService, KursEinladungService>();
        services.AddScoped<IGroupRegistrationRetention, GroupRegistrationRetention>();
        services.AddScoped<ICommunityOrphanCleanup, CommunityOrphanCleanup>();
        services.AddScoped<IAdminService, AdminService>();
        services.AddScoped<IAdminUsageService, AdminUsageService>();
        services.AddScoped<IWartungshinweisService, WartungshinweisService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddSingleton<MailDrossel>();
        services.AddScoped<IAccountMailService, AccountMailService>();
        services.AddScoped<IMailTestService, MailTestService>();
        services.AddScoped<IEmailAbmeldungService, EmailAbmeldungService>();
        services.AddScoped<IPushTestService, PushTestService>();
        services.AddScoped<IPushSubscriptionService, PushSubscriptionService>();
        services.AddScoped<IPushDispatcher, PushDispatcher>();
        services.AddScoped<IStatsService, StatsService>();
        services.AddScoped<IPreferenceService, PreferenceService>();
        services.AddScoped<IErinnerungService, ErinnerungService>();
        services.AddScoped<IClubRegistrationService, ClubRegistrationService>();
        services.AddScoped<IOnboardingService, OnboardingService>();
        services.AddScoped<ISachkundeService, SachkundeService>();
        services.AddScoped<ISachkundeAdminService, SachkundeAdminService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IAccountDataService, AccountDataService>();
        return services;
    }
}
