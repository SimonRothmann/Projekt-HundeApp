using Microsoft.AspNetCore.Identity;

namespace Dogity.Infrastructure.Identity;

/// <summary>
/// Lehnt leicht zu erratende Passwörter ab. Ersetzt die Pflicht-Zeichenklassen: Die bringen Muster wie "Passwort1",
/// keine Sicherheit. Gilt nur beim Setzen, bestehende Konten melden sich weiter an.
/// </summary>
public class HaeufigePasswoerter : IPasswordValidator<ApplicationUser>
{
    public const string Meldung = "Dieses Passwort ist zu leicht zu erraten. Nimm lieber ein paar Wörter hintereinander.";

    /// <summary>Von Hand gepflegt; kürzere braucht es nicht, die scheitern schon an der Mindestlänge.</summary>
    private static readonly HashSet<string> Liste = new(StringComparer.Ordinal)
    {
        "passwort12", "passwort123", "passwort1234", "passwort12345", "passwort123456", "passwort1!", "passwort123!",
        "meinpasswort", "meinpasswort1", "meinpasswort123", "neuespasswort", "geheimespasswort", "geheim12345",
        "geheim123456", "sicherespasswort", "hallo12345", "hallo123456", "hallohallo", "hallohallo1", "hallowelt1",
        "hallowelt123", "willkommen", "willkommen1", "willkommen12", "willkommen123", "herzlichwillkommen",
        "ichliebedich", "ichliebedich1", "schatz12345", "schatzi123", "schatzi1234", "sonnenschein", "sonnenschein1",
        "sonnenschein123", "sommer2024", "sommer2025", "sommer2026", "winter2024", "winter2025", "winter2026",
        "deutschland", "deutschland1", "deutschland123", "fussball123", "fussball1234", "borussia09", "schalke0412",
        "bayernmuenchen", "schmetterling", "kuschelbaer", "hundesport", "hundesport1", "hundesport123", "meinhund123",
        "meinhund1234", "schaeferhund", "schäferhund", "schaeferhund1", "password12", "password123", "password1234",
        "password12345", "password123456", "password1!", "password123!", "passw0rd123", "p@ssw0rd123", "p@ssword123",
        "mypassword", "mypassword1", "mypassword123", "welcome123", "welcome1234", "iloveyou12", "iloveyou123",
        "iloveyou1234", "letmein123", "letmein1234", "sunshine123", "princess123", "football123", "baseball123",
        "basketball", "basketball1", "superman123", "starwars123", "trustno1234", "changeme123", "administrator",
        "admin12345", "admin123456", "whatever123", "computer123", "internet123", "qwertz1234", "qwertz12345",
        "qwertz123456", "qwerty1234", "qwerty12345", "qwerty123456", "qwertyuiop123", "1q2w3e4r5t", "1q2w3e4r5t6z",
        "1q2w3e4r5t6y", "1qaz2wsx3edc", "q1w2e3r4t5", "123456789a", "123456789q", "a123456789", "abc1234567",
        "abcd123456", "abcdefghij", "abcdefg123", "123123123123", "1234512345", "1234554321", "0123456789",
        "123456abcd",
    };

    /// <summary>Ziffern- und Tastaturreihen; rückwärts zählen sie ebenso.</summary>
    private static readonly string[] Reihen =
    [
        string.Concat(Enumerable.Repeat("1234567890", 13)),
        string.Concat(Enumerable.Repeat("0123456789", 13)),
        "qwertzuiopü", "qwertyuiop", "asdfghjklöä", "yxcvbnm", "zxcvbnm",
    ];

    public Task<IdentityResult> ValidateAsync(UserManager<ApplicationUser> manager, ApplicationUser user, string? password) =>
        Task.FromResult(IstZuLeicht(password ?? "", user.Email)
            ? IdentityResult.Failed(new IdentityError { Code = "PasswordTooCommon", Description = Meldung })
            : IdentityResult.Success);

    private static bool IstZuLeicht(string passwort, string? email)
    {
        var p = passwort.Trim().ToLowerInvariant();
        var adresse = email?.Trim().ToLowerInvariant();
        var rueckwaerts = new string(p.Reverse().ToArray());
        return p.Distinct().Count() <= 1
               || Liste.Contains(p)
               || Reihen.Any(r => r.Contains(p, StringComparison.Ordinal) || r.Contains(rueckwaerts, StringComparison.Ordinal))
               || p == adresse
               || p == adresse?.Split('@')[0]
               || (p.StartsWith("dogity", StringComparison.Ordinal) && p.Length <= "dogity".Length + 4);
    }
}
