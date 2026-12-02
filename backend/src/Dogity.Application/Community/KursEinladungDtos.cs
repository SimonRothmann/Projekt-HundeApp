namespace Dogity.Application.Community;

/// <summary>Der persönliche Link einer Kursanmeldung: Pfad (/kurs/{code}) und Ablauf.</summary>
public record KursEinladungDto(string Pfad, DateTimeOffset GueltigBis);

/// <summary>
/// Was die öffentliche Seite hinter dem Link ohne Anmeldung erfährt: Verein, Gruppe, Rufname. Bewusst nichts
/// weiter - wer den Link hat, soll weder Telefon noch Namen der angemeldeten Person erfahren.
/// </summary>
public record KursEinladungVorschauDto(string? ClubName, string GroupName, string DogName);

/// <param name="JoinClub">Haken "Ich möchte auch dem Verein beitreten": daraus wird eine normale Beitrittsanfrage.</param>
public record AcceptKursEinladungRequest(bool JoinClub);

/// <summary>Was aus der Anmeldung für "Hund anlegen" vorbelegt wird - ohne Telefon und Notiz.</summary>
public record KursHundDto(string Name, string Breed, DateOnly BirthDate);

/// <param name="HatHundGleichenNamens">Die Person hat schon einen aktiven Hund mit diesem Rufnamen (Groß-/Kleinschreibung egal).</param>
public record AcceptKursEinladungResultDto(Guid GroupId, string GroupName, string? ClubName, KursHundDto Hund, bool HatHundGleichenNamens);
