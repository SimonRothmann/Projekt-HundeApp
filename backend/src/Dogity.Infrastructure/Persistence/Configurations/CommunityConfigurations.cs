using Dogity.Application.Common;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Planning;
using Dogity.Domain.Sports;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dogity.Infrastructure.Persistence.Configurations;

public class ClubConfiguration : IEntityTypeConfiguration<Club>
{
    public void Configure(EntityTypeBuilder<Club> builder)
    {
        builder.ToTable("clubs");
        builder.Property(c => c.Name).HasMaxLength(Textlaengen.VereinsName).IsRequired();

        // Nur über gesetzte Codes eindeutig: Vereine ohne Link haben null (oder
        // leer) und dürfen sich darin beliebig oft gleichen.
        builder.Property(c => c.InviteCode).HasMaxLength(32);
        builder.Property(c => c.PaketRechnungsname).HasMaxLength(Textlaengen.PaketRechnungsname);
        builder.Property(c => c.PaketRechnungsanschrift).HasMaxLength(Textlaengen.PaketRechnungsanschrift);
        builder.Property(c => c.PaketRechnungsEmail).HasMaxLength(Textlaengen.PaketRechnungsEmail);
        builder.Property(c => c.PaketNotiz).HasMaxLength(Textlaengen.PaketNotiz);
        builder.Property(c => c.OeffentlichSlug).HasMaxLength(60);
        builder.Property(c => c.OeffentlichKontakt).HasMaxLength(Textlaengen.OeffentlichKontakt);
        builder.HasIndex(c => c.OeffentlichSlug)
            .IsUnique()
            .HasFilter("\"OeffentlichSlug\" IS NOT NULL");
        builder.HasIndex(c => c.InviteCode)
            .IsUnique()
            .HasFilter("\"InviteCode\" IS NOT NULL AND \"InviteCode\" <> ''");
    }
}

public class GroupConfiguration : IEntityTypeConfiguration<Group>
{
    public void Configure(EntityTypeBuilder<Group> builder)
    {
        builder.ToTable("groups");
        builder.Property(g => g.Name).HasMaxLength(150).IsRequired();

        builder.HasOne(g => g.Club)
            .WithMany(c => c.Groups)
            .HasForeignKey(g => g.ClubId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(g => g.TrainerId);

        // Wie Club.InviteCode: nur über gesetzte Codes eindeutig.
        builder.Property(g => g.RegistrationCode).HasMaxLength(32);
        builder.HasIndex(g => g.RegistrationCode)
            .IsUnique()
            .HasFilter("\"RegistrationCode\" IS NOT NULL AND \"RegistrationCode\" <> ''");
    }
}

public class GroupRegistrationConfiguration : IEntityTypeConfiguration<GroupRegistration>
{
    public void Configure(EntityTypeBuilder<GroupRegistration> builder)
    {
        builder.ToTable("group_registrations");
        builder.Property(r => r.FirstName).HasMaxLength(Textlaengen.Anmeldename).IsRequired();
        builder.Property(r => r.LastName).HasMaxLength(Textlaengen.Anmeldename).IsRequired();
        builder.Property(r => r.DogName).HasMaxLength(Textlaengen.Anmeldename).IsRequired();
        builder.Property(r => r.DogBreed).HasMaxLength(Textlaengen.Hunderasse).IsRequired();
        builder.Property(r => r.Phone).HasMaxLength(Textlaengen.Telefon).IsRequired();
        builder.Property(r => r.Notes).HasMaxLength(Textlaengen.AnmeldeNotiz);
        // Wie das Nachbar-Enum GroupMember.Role als Text gespeichert.
        builder.Property(r => r.Source).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(r => r.Group)
            .WithMany()
            .HasForeignKey(r => r.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(r => r.GroupId);

        // Wie Club.InviteCode: nur über gesetzte Codes eindeutig.
        builder.Property(r => r.InviteCode).HasMaxLength(32);
        builder.HasIndex(r => r.InviteCode)
            .IsUnique()
            .HasFilter("\"InviteCode\" IS NOT NULL AND \"InviteCode\" <> ''");
    }
}

public class GroupRegistrationAttendanceConfiguration : IEntityTypeConfiguration<GroupRegistrationAttendance>
{
    public void Configure(EntityTypeBuilder<GroupRegistrationAttendance> builder)
    {
        builder.ToTable("group_registration_attendances");

        builder.HasOne(a => a.Registration)
            .WithMany(r => r.Attendances)
            .HasForeignKey(a => a.RegistrationId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Zeile je Anmeldung und Tag. Der Index kennt kein DeletedAt -
        // deshalb ändert der Service eine vorhandene (auch entfernte) Zeile,
        // statt eine zweite anzulegen (SoftDeleteRevival).
        builder.HasIndex(a => new { a.RegistrationId, a.Date }).IsUnique();
    }
}

public class GroupMemberConfiguration : IEntityTypeConfiguration<GroupMember>
{
    public void Configure(EntityTypeBuilder<GroupMember> builder)
    {
        builder.ToTable("group_members");
        builder.Property(m => m.Role).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.InvitedEmail).HasMaxLength(256);

        builder.HasOne(m => m.Group)
            .WithMany(g => g.Members)
            .HasForeignKey(m => m.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(m => new { m.GroupId, m.UserId }).IsUnique();
    }
}

public class GroupTrainerConfiguration : IEntityTypeConfiguration<GroupTrainer>
{
    public void Configure(EntityTypeBuilder<GroupTrainer> builder)
    {
        builder.ToTable("group_trainers");
        builder.Property(t => t.InvitedEmail).HasMaxLength(256);

        builder.HasOne(t => t.Group)
            .WithMany(g => g.Trainers)
            .HasForeignKey(t => t.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(t => new { t.GroupId, t.UserId }).IsUnique();
        // Eigener Index auf UserId: "welche Gruppen betreue ich?" ist die
        // Abfrage, die bei jedem Aufruf der Trainer-Übersicht läuft.
        builder.HasIndex(t => t.UserId);
    }
}

public class TrainerAssignmentConfiguration : IEntityTypeConfiguration<TrainerAssignment>
{
    public void Configure(EntityTypeBuilder<TrainerAssignment> builder)
    {
        builder.ToTable("trainer_assignments");
        builder.HasIndex(a => new { a.TrainerId, a.DogId }).IsUnique();
        builder.HasIndex(a => a.DogId);
    }
}

public class ClubTrainerConfiguration : IEntityTypeConfiguration<ClubTrainer>
{
    public void Configure(EntityTypeBuilder<ClubTrainer> builder)
    {
        builder.ToTable("club_trainers");

        // Als Zahl (Bitmenge), anders als die übrigen Aufzählungen: Die Rollen
        // sind kombinierbar, und die Rechteprüfungen fragen in der Datenbank
        // nach einzelnen Bits - in einem Text ließe sich das nicht abfragen.
        builder.Property(t => t.Role);

        builder.HasOne(t => t.Club)
            .WithMany(c => c.Trainers)
            .HasForeignKey(t => t.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(t => new { t.ClubId, t.UserId }).IsUnique();
        builder.HasIndex(t => t.UserId);
    }
}

public class ClubMembershipConfiguration : IEntityTypeConfiguration<ClubMembership>
{
    public void Configure(EntityTypeBuilder<ClubMembership> builder)
    {
        builder.ToTable("club_memberships");
        builder.Property(m => m.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Source).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.InvitedEmail).HasMaxLength(256);

        builder.HasOne(m => m.Club)
            .WithMany(c => c.Memberships)
            .HasForeignKey(m => m.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        // Kein Unique-Index auf (ClubId, UserId): nach einer Ablehnung soll
        // erneutes Anfragen möglich sein, ohne die alte Rejected-Zeile zu
        // löschen - der Service prüft stattdessen gezielt auf existierende
        // Pending/Approved-Zeilen vor dem Insert.
        builder.HasIndex(m => new { m.ClubId, m.UserId });
        builder.HasIndex(m => m.UserId);
    }
}

public class GroupTrainingExerciseConfiguration : IEntityTypeConfiguration<GroupTrainingExercise>
{
    public void Configure(EntityTypeBuilder<GroupTrainingExercise> builder)
    {
        builder.ToTable("group_training_exercises");
        builder.Property(e => e.Title).HasMaxLength(200).IsRequired();
        builder.Property(e => e.Focus).HasMaxLength(80);
        builder.Property(e => e.Description).HasMaxLength(2000);
        builder.Property(e => e.Category).HasConversion<string>().HasMaxLength(20);
        // Prüfungs-Tags als [Flags]-Enum in einer int-Spalte (Mehrfach-Auswahl).
        builder.Property(e => e.ExamTargets).HasConversion<int>();

        builder.HasOne(e => e.Club)
            .WithMany()
            .HasForeignKey(e => e.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(e => new { e.ClubId, e.Category });
    }
}

public class GroupTrainingUnitConfiguration : IEntityTypeConfiguration<GroupTrainingUnit>
{
    public void Configure(EntityTypeBuilder<GroupTrainingUnit> builder)
    {
        builder.ToTable("group_training_units");
        builder.Property(u => u.Title).HasMaxLength(200).IsRequired();
        builder.Property(u => u.Description).HasMaxLength(2000);
        builder.Property(u => u.Category).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(u => u.Club)
            .WithMany()
            .HasForeignKey(u => u.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(u => new { u.ClubId, u.Category });
    }
}

public class GroupTrainingUnitItemConfiguration : IEntityTypeConfiguration<GroupTrainingUnitItem>
{
    public void Configure(EntityTypeBuilder<GroupTrainingUnitItem> builder)
    {
        builder.ToTable("group_training_unit_items");

        builder.HasOne(i => i.Unit)
            .WithMany(u => u.Items)
            .HasForeignKey(i => i.GroupTrainingUnitId)
            .OnDelete(DeleteBehavior.Cascade);

        // Löschen eines Bausteins darf eine Einheit nicht kaputt machen -
        // Restrict; der Service entfernt/ersetzt die Referenz bewusst.
        builder.HasOne(i => i.Exercise)
            .WithMany()
            .HasForeignKey(i => i.GroupTrainingExerciseId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(i => i.GroupTrainingUnitId);
        builder.HasIndex(i => i.GroupTrainingExerciseId);
    }
}

public class GroupTrainingSessionConfiguration : IEntityTypeConfiguration<GroupTrainingSession>
{
    public void Configure(EntityTypeBuilder<GroupTrainingSession> builder)
    {
        builder.ToTable("group_training_sessions");
        builder.Property(s => s.Category).HasConversion<string>().HasMaxLength(20);
        builder.Property(s => s.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(s => s.Location).HasMaxLength(200);
        builder.Property(s => s.Notes).HasMaxLength(2000);

        builder.HasOne(s => s.Club)
            .WithMany()
            .HasForeignKey(s => s.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        // Wird die Gruppe gelöscht, verschwinden ihre Termine mit.
        builder.HasOne(s => s.Group)
            .WithMany()
            .HasForeignKey(s => s.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(s => new { s.ClubId, s.StartsAt });
        builder.HasIndex(s => new { s.GroupId, s.StartsAt });
        builder.HasIndex(s => s.SeriesId);
    }
}

public class GroupTrainingSessionItemConfiguration : IEntityTypeConfiguration<GroupTrainingSessionItem>
{
    public void Configure(EntityTypeBuilder<GroupTrainingSessionItem> builder)
    {
        builder.ToTable("group_training_session_items");
        builder.Property(i => i.FreeText).HasMaxLength(500);

        builder.HasOne(i => i.Session)
            .WithMany(s => s.Items)
            .HasForeignKey(i => i.GroupTrainingSessionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Baustein-Referenz optional (Freitext-Positionen haben keine);
        // Restrict, damit ein gelöschter Baustein einen Termin nicht kaputt macht.
        builder.HasOne(i => i.Exercise)
            .WithMany()
            .HasForeignKey(i => i.GroupTrainingExerciseId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(i => i.GroupTrainingSessionId);
    }
}

public class GroupTrainingSessionTrainerConfiguration : IEntityTypeConfiguration<GroupTrainingSessionTrainer>
{
    public void Configure(EntityTypeBuilder<GroupTrainingSessionTrainer> builder)
    {
        builder.ToTable("group_training_session_trainers");

        builder.HasOne(t => t.Session)
            .WithMany(s => s.Trainers)
            .HasForeignKey(t => t.GroupTrainingSessionId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(t => new { t.GroupTrainingSessionId, t.UserId }).IsUnique();
        builder.HasIndex(t => t.UserId);
    }
}

public class GroupTrainingSessionResponseConfiguration : IEntityTypeConfiguration<GroupTrainingSessionResponse>
{
    public void Configure(EntityTypeBuilder<GroupTrainingSessionResponse> builder)
    {
        builder.ToTable("group_training_session_responses");

        builder.HasOne(r => r.Session)
            .WithMany(s => s.Responses)
            .HasForeignKey(r => r.GroupTrainingSessionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Antwort je Person und Termin. Der Index kennt kein DeletedAt -
        // deshalb ändert der Service eine vorhandene Zeile (auch eine entfernte)
        // statt eine zweite anzulegen (SoftDeleteRevival).
        builder.HasIndex(r => new { r.GroupTrainingSessionId, r.UserId }).IsUnique();
        builder.HasIndex(r => r.UserId);
    }
}

public class GroupTrainingAttendanceConfiguration : IEntityTypeConfiguration<GroupTrainingAttendance>
{
    public void Configure(EntityTypeBuilder<GroupTrainingAttendance> builder)
    {
        builder.ToTable("group_training_attendances");

        builder.HasOne(a => a.Session)
            .WithMany()
            .HasForeignKey(a => a.GroupTrainingSessionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Anwesenheit je Person und Termin. Wie bei den Zu-/Absagen kennt der Index kein DeletedAt:
        // Der Service belebt eine entfernte Zeile wieder (SoftDeleteRevival), statt eine zweite anzulegen.
        builder.HasIndex(a => new { a.GroupTrainingSessionId, a.UserId }).IsUnique();
        builder.HasIndex(a => a.UserId);
    }
}

public class ClubEventConfiguration : IEntityTypeConfiguration<ClubEvent>
{
    public void Configure(EntityTypeBuilder<ClubEvent> builder)
    {
        builder.ToTable("club_events");
        builder.Property(e => e.Title).HasMaxLength(Textlaengen.VereinsterminTitel).IsRequired();
        builder.Property(e => e.Location).HasMaxLength(Textlaengen.VereinsterminOrt);
        builder.Property(e => e.Notes).HasMaxLength(Textlaengen.VereinsterminNotiz);
        builder.Property(e => e.Status).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(e => e.Club)
            .WithMany()
            .HasForeignKey(e => e.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(e => new { e.ClubId, e.StartsAt });
    }
}

public class ClubAnnouncementConfiguration : IEntityTypeConfiguration<ClubAnnouncement>
{
    public void Configure(EntityTypeBuilder<ClubAnnouncement> builder)
    {
        builder.ToTable("club_announcements");
        builder.Property(a => a.Title).HasMaxLength(Textlaengen.MitteilungTitel).IsRequired();
        builder.Property(a => a.Body).HasMaxLength(Textlaengen.MitteilungText).IsRequired();

        builder.HasOne(a => a.Club)
            .WithMany()
            .HasForeignKey(a => a.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(a => a.Group)
            .WithMany()
            .HasForeignKey(a => a.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(a => new { a.ClubId, a.CreatedAt });
    }
}

public class ClubEventResponseConfiguration : IEntityTypeConfiguration<ClubEventResponse>
{
    public void Configure(EntityTypeBuilder<ClubEventResponse> builder)
    {
        builder.ToTable("club_event_responses");

        builder.HasOne(r => r.Event)
            .WithMany(e => e.Responses)
            .HasForeignKey(r => r.ClubEventId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Antwort je Person und Termin; der Index kennt kein DeletedAt, deshalb ändert der
        // Dienst eine vorhandene (auch entfernte) Zeile, statt eine zweite anzulegen.
        builder.HasIndex(r => new { r.ClubEventId, r.UserId }).IsUnique();
        builder.HasIndex(r => r.UserId);
    }
}

public class ClubExamConfiguration : IEntityTypeConfiguration<ClubExam>
{
    public void Configure(EntityTypeBuilder<ClubExam> builder)
    {
        builder.ToTable("club_exams");
        builder.Property(e => e.Location).HasMaxLength(Textlaengen.PruefungsOrt).IsRequired();
        builder.Property(e => e.JudgeName).HasMaxLength(Textlaengen.PruefungsRichter);
        builder.Property(e => e.Note).HasMaxLength(Textlaengen.PruefungsBemerkung);
        // Wie das Nachbar-Enum GroupTrainingSession.Status als Text gespeichert.
        builder.Property(e => e.Status).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(e => e.Club)
            .WithMany()
            .HasForeignKey(e => e.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(e => new { e.ClubId, e.Date });
    }
}

public class ClubExamRegulationConfiguration : IEntityTypeConfiguration<ClubExamRegulation>
{
    public void Configure(EntityTypeBuilder<ClubExamRegulation> builder)
    {
        builder.ToTable("club_exam_regulations");

        builder.HasOne(r => r.Exam)
            .WithMany(e => e.Regulations)
            .HasForeignKey(r => r.ExamId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(r => r.Regulation)
            .WithMany()
            .HasForeignKey(r => r.RegulationId)
            .OnDelete(DeleteBehavior.Restrict);

        // Bewusst nicht eindeutig: Der Index kennt kein DeletedAt, und eine
        // entfernte Ordnung, die wieder angeboten wird, bekäme sonst keine neue
        // Zeile. Doppelte hält der Service fern.
        builder.HasIndex(r => new { r.ExamId, r.RegulationId });
    }
}

public class ClubExamEntryExerciseScoreConfiguration : IEntityTypeConfiguration<ClubExamEntryExerciseScore>
{
    public void Configure(EntityTypeBuilder<ClubExamEntryExerciseScore> builder)
    {
        builder.ToTable("club_exam_entry_exercise_scores");
        builder.HasOne<ClubExamEntry>().WithMany().HasForeignKey(s => s.ClubExamEntryId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<RegulationExercise>().WithMany().HasForeignKey(s => s.RegulationExerciseId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(s => new { s.ClubExamEntryId, s.RegulationExerciseId }).IsUnique().HasFilter("\"DeletedAt\" IS NULL");
    }
}

public class ClubExamEntryConfiguration : IEntityTypeConfiguration<ClubExamEntry>
{
    public void Configure(EntityTypeBuilder<ClubExamEntry> builder)
    {
        builder.ToTable("club_exam_entries");
        builder.Property(e => e.GuestHandlerName).HasMaxLength(Textlaengen.GastName);
        builder.Property(e => e.GuestDogName).HasMaxLength(Textlaengen.GastName);
        builder.Property(e => e.GuestInfo).HasMaxLength(Textlaengen.GastInfo);
        builder.Property(e => e.ResultNote).HasMaxLength(Textlaengen.PruefungsNotiz);
        builder.Property(e => e.Result).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(e => e.Exam)
            .WithMany(x => x.Entries)
            .HasForeignKey(e => e.ExamId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.Regulation)
            .WithMany()
            .HasForeignKey(e => e.RegulationId)
            .OnDelete(DeleteBehavior.Restrict);

        // Hund und Ziel werden beim Anonymisieren geleert; löscht jemand sie
        // endgültig (Konto löschen), räumt die Datenbank den Verweis selbst ab.
        builder.HasOne<Dog>()
            .WithMany()
            .HasForeignKey(e => e.DogId)
            .OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<Goal>()
            .WithMany()
            .HasForeignKey(e => e.GoalId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(e => new { e.ExamId, e.RegulationId, e.StartOrder });
        builder.HasIndex(e => e.MemberUserId);
        builder.HasIndex(e => e.DogId);
    }
}

public class ClubWorkEventConfiguration : IEntityTypeConfiguration<ClubWorkEvent>
{
    public void Configure(EntityTypeBuilder<ClubWorkEvent> builder)
    {
        builder.ToTable("club_work_events");
        builder.Property(e => e.Title).HasMaxLength(Textlaengen.ArbeitseinsatzTitel).IsRequired();
        builder.Property(e => e.Note).HasMaxLength(Textlaengen.ArbeitseinsatzNotiz);

        builder.HasOne(e => e.Club)
            .WithMany()
            .HasForeignKey(e => e.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(e => new { e.ClubId, e.Date });
    }
}

public class ClubWorkParticipationConfiguration : IEntityTypeConfiguration<ClubWorkParticipation>
{
    public void Configure(EntityTypeBuilder<ClubWorkParticipation> builder)
    {
        builder.ToTable("club_work_participations");

        builder.HasOne(p => p.Event)
            .WithMany(e => e.Participations)
            .HasForeignKey(p => p.ClubWorkEventId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Person steht höchstens einmal bei einem Einsatz. Zeilen ohne Person (ehemalige Mitglieder)
        // dürfen sich beliebig oft gleichen: PostgreSQL behandelt NULL in einem eindeutigen Index als verschieden.
        builder.HasIndex(p => new { p.ClubWorkEventId, p.UserId }).IsUnique();
        builder.HasIndex(p => p.UserId);

        // Dasselbe für Personen ohne Konto. Löscht die Verwaltung die Person, gehen ihre Teilnahmen mit.
        builder.HasOne(p => p.Guest)
            .WithMany()
            .HasForeignKey(p => p.GuestId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(p => new { p.ClubWorkEventId, p.GuestId }).IsUnique();
        builder.HasIndex(p => p.GuestId);
    }
}

public class ClubWorkSignupConfiguration : IEntityTypeConfiguration<ClubWorkSignup>
{
    public void Configure(EntityTypeBuilder<ClubWorkSignup> builder)
    {
        builder.ToTable("club_work_signups");

        builder.HasOne(s => s.Event)
            .WithMany(e => e.Signups)
            .HasForeignKey(s => s.ClubWorkEventId)
            .OnDelete(DeleteBehavior.Cascade);

        // Eine Antwort je Person und Einsatz; der Index kennt kein DeletedAt, deshalb ändert der
        // Dienst eine vorhandene (auch entfernte) Zeile, statt eine zweite anzulegen.
        builder.HasIndex(s => new { s.ClubWorkEventId, s.UserId }).IsUnique();
        builder.HasIndex(s => s.UserId);
    }
}

public class ClubWorkGuestConfiguration : IEntityTypeConfiguration<ClubWorkGuest>
{
    public void Configure(EntityTypeBuilder<ClubWorkGuest> builder)
    {
        builder.ToTable("club_work_guests");
        builder.Property(g => g.FirstName).HasMaxLength(Textlaengen.ArbeitseinsatzGastName).IsRequired();
        builder.Property(g => g.LastName).HasMaxLength(Textlaengen.ArbeitseinsatzGastName);

        builder.HasOne(g => g.Club)
            .WithMany()
            .HasForeignKey(g => g.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(g => g.ClubId);
    }
}

public class ClubMemberRecordConfiguration : IEntityTypeConfiguration<ClubMemberRecord>
{
    public void Configure(EntityTypeBuilder<ClubMemberRecord> builder)
    {
        builder.ToTable("club_member_records");
        builder.Property(r => r.FirstName).HasMaxLength(Textlaengen.MitgliedsName);
        builder.Property(r => r.LastName).HasMaxLength(Textlaengen.MitgliedsName);
        builder.Property(r => r.MemberNumber).HasMaxLength(Textlaengen.Mitgliedsnummer);
        builder.Property(r => r.Note).HasMaxLength(Textlaengen.MitgliedsNotiz);

        builder.HasOne(r => r.Club)
            .WithMany()
            .HasForeignKey(r => r.ClubId)
            .OnDelete(DeleteBehavior.Cascade);

        // Verweis auf das Hauptmitglied: Fällt dessen Datensatz weg, bleiben die Angehörigen als Einzelmitglieder.
        builder.HasOne<ClubMemberRecord>()
            .WithMany()
            .HasForeignKey(r => r.FamilyHeadId)
            .OnDelete(DeleteBehavior.SetNull);

        // Ein Datensatz je Konto und Verein; Personen ohne Konto (UserId leer) sind beliebig viele (NULL gilt nicht als gleich).
        builder.HasIndex(r => new { r.ClubId, r.UserId }).IsUnique();
        builder.HasIndex(r => r.FamilyHeadId);
    }
}

public class ClubMemberFeeConfiguration : IEntityTypeConfiguration<ClubMemberFee>
{
    public void Configure(EntityTypeBuilder<ClubMemberFee> builder)
    {
        builder.ToTable("club_member_fees");

        builder.HasOne(f => f.Record)
            .WithMany()
            .HasForeignKey(f => f.RecordId)
            .OnDelete(DeleteBehavior.Cascade);

        // Ein Haken je Datensatz und Jahr (zurückgenommen wird endgültig, deshalb reicht ein einfacher eindeutiger Index).
        builder.HasIndex(f => new { f.RecordId, f.Year }).IsUnique();
    }
}

public class ClubRegistrationConfiguration : IEntityTypeConfiguration<ClubRegistration>
{
    public void Configure(EntityTypeBuilder<ClubRegistration> builder)
    {
        builder.ToTable("club_registrations");
        builder.Property(r => r.Name).HasMaxLength(200).IsRequired();
        builder.Property(r => r.Description).HasMaxLength(2000);
        builder.Property(r => r.DecisionNote).HasMaxLength(1000);
        builder.Property(r => r.Status).HasConversion<string>().HasMaxLength(20);

        // Antragsteller und Status: die beiden Abfragen, die es gibt -
        // "meine Anträge" und "was liegt zur Freigabe an".
        builder.HasIndex(r => r.RequestedByUserId);
        builder.HasIndex(r => r.Status);
    }
}
