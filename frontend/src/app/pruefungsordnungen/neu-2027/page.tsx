import type { Metadata } from "next";
import Link from "next/link";
import { TeilenKnopf } from "@/components/laufschema/teilen-knopf";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { buttonVariants } from "@/components/ui/button";
import { getCatalog } from "@/lib/public-catalog";
import { absoluteUrl, SITE } from "@/lib/seo";
import { cn } from "@/lib/utils";

const titel = "Neu ab 2027: Rally Obedience und Hoopers";
const beschreibung =
  "Was sich im VDH ab 1. Januar 2027 ändert: Rally Obedience ohne Zeitlimit, neue Schilder und Sprunghöhen, Hoopers mit H0, Größenklassen und 3 Minuten.";
const PFAD = "/pruefungsordnungen/neu-2027";

export const metadata: Metadata = {
  title: titel,
  description: beschreibung,
  alternates: { canonical: PFAD },
  openGraph: { type: "article", title: titel, description: beschreibung, url: absoluteUrl(PFAD), images: SITE.bild },
  twitter: { card: "summary_large_image", title: titel, description: beschreibung, images: SITE.bild },
};

type Aenderung = { was: string; bisher: string; neu: string };

/**
 * Selbst verglichen, Satz für Satz an den vier Originalen: VDH-Regelwerk Rally Obedience 2022 und 2027,
 * VDH-Prüfungsordnung Hoopers 2023 (samt Ergänzungen bis 12.06.2025) und 2027. Quellen und Seiten in
 * docs/PO_VERIFIKATION.md, Abschnitt „Neu ab 2027“.
 */
const SPORTARTEN: { key: string; sport: string; kurz: string; aenderungen: Aenderung[]; bleibt: string }[] = [
  {
    key: "rally-obedience",
    sport: "Rally Obedience",
    kurz: "Kein Zeitlimit mehr, niedrigere Sprünge, mehr Arbeit auf der rechten Seite und 16 neue Übungsschilder.",
    aenderungen: [
      {
        was: "Zeitlimit",
        bisher: "In RO B bis RO 3 höchstens 4 Minuten, sonst keine Bewertung. Für Jugendliche eine Minute mehr.",
        neu: "Kein Zeitlimit. Die Zeit entscheidet nur noch die Platzierung bei gleicher Punktzahl.",
      },
      {
        was: "Sprunghöhe",
        bisher: "Vier Stufen: 10 cm unter 30 cm Schulterhöhe, 20 cm ab 30, 30 cm ab 40, 40 cm ab 50 cm.",
        neu: "Drei Stufen: 10 cm unter 35 cm Schulterhöhe, 20 cm ab 35, 30 cm ab 40 cm. Höher wird nicht mehr gesprungen.",
      },
      {
        was: "Hund auf der rechten Seite",
        bisher: "Keine Mindestzahl.",
        neu: "RO 1 mindestens ein Seitenwechsel. RO 2 dazu mindestens eine Übung rechts. RO 3 mindestens drei Übungen rechts, höchstens ein Drittel aller Schilder. In der Seniorenklasse genau ein Wechsel, am ersten oder am letzten Schild. Der Start kann auch rechts geführt sein.",
      },
      {
        was: "Neue Schilder",
        bisher: "Beginner 001 bis 032.",
        neu: "B-033 bis B-036, 1-126 bis 1-130, 2-233 und 2-234, 3-328 bis 3-332. Dazu ein Startschild für rechts und das Zusatzschild „Zurück zum Hund“. Geänderte und neue Schilder haben im Regelwerk einen roten Rahmen. Nur sprachlich überarbeitete dürfen in der alten Fassung weiter stehen.",
      },
      {
        was: "Übung wiederholen",
        bisher: "Jede Übung einmal für 5 Punkte, im Parcours ohne Obergrenze.",
        neu: "Weiter einmal je Übung für 5 Punkte, aber höchstens drei Wiederholungen im ganzen Parcours. Die vierte bedeutet: keine Bewertung.",
      },
      {
        was: "Abzüge",
        bisher: "Für schiefe Positionen und zu viel Abstand 1 bis 5 Punkte nach Ermessen.",
        neu: "Feste Werte: 1 Punkt für eine Position zwischen 30 und 90 Grad schief oder 30 bis 50 cm Abstand, 5 Punkte ab 90 Grad oder 50 cm bis 1 m Abstand. Ein falscher Tempowechsel kostet 3 statt 5 Punkte.",
      },
      {
        was: "Kinder und Jugendliche",
        bisher: "Start ab 8 Jahren.",
        neu: "Start ab 6 Jahren, wenn das Kind den Hund allein zum Start führen kann.",
      },
      {
        was: "Läufige Hündinnen",
        bisher: "Nur mit eigenem Parcoursfeld oder am Ende der Veranstaltung.",
        neu: "Start am Ende ihrer Klasse, mit Läufigkeitshose.",
      },
      {
        was: "Am Hund",
        bisher: "Tätowierung oder Chip. GPS-Tracker und Griffe waren nicht genannt.",
        neu: "Mikrochip ist Pflicht. Nicht erlaubt sind GPS-Tracker, Halsbänder und Geschirre mit Haltegriff und medizinische Hilfsmittel wie Bandagen oder Schuhe.",
      },
      {
        was: "Seniorenklasse",
        bisher: "12 Schilder.",
        neu: "12 bis 14 Schilder.",
      },
    ],
    bleibt: "Ihr startet weiter mit 100 Punkten. Für die nächste Klasse braucht ihr einmal mindestens 90 oder dreimal mindestens 70 Punkte.",
  },
  {
    key: "hoopers",
    sport: "Hoopers",
    kurz: "Eine Klasse für den Einstieg, zwei Größenklassen, eine Minute weniger Zeit und strengere Regeln beim Futter.",
    aenderungen: [
      {
        was: "Neue Klasse H0",
        bisher: "Einstieg in H1.",
        neu: "H0 als freiwillige Klasse für den Anfang, mit 10 bis 15 Geräten, das weiteste höchstens 10 m entfernt. Du kannst weiter direkt in H1 beginnen und jederzeit nach H0 zurück. H2 und H3 sind jetzt FCI-Klassen.",
      },
      {
        was: "Größenklassen",
        bisher: "Keine.",
        neu: "Small bis 40 cm Widerristhöhe, Large darüber. Vor der ersten Prüfung wird der Hund von einer Hoopers-Richterin oder einem Hoopers-Richter auf einer termingeschützten Veranstaltung gemessen, frühestens mit 18 Monaten. Ohne Messung kein Start.",
      },
      { was: "Maximalzeit", bisher: "4 Minuten.", neu: "3 Minuten." },
      {
        was: "Geräte im Parcours",
        bisher: "H1 10 bis 15, H2 15 bis 20, H3 20 bis 25.",
        neu: "H1 12 bis 18, H2 16 bis 22, H3 20 bis 26.",
      },
      {
        was: "Abstand bis zum weitesten Gerät",
        bisher: "H1 12 m, H2 18 m, H3 30 m.",
        neu: "Small: H1 12 m, H2 18 m, H3 25 m. Large: H1 15 m, H2 20 m, H3 30 m.",
      },
      {
        was: "Mehr als 25 Fehlerpunkte",
        bisher: "Ohne Bewertung.",
        neu: "Werturteil „Teilgenommen“.",
      },
      {
        was: "Belohnung im Ziel",
        bisher: "Spielzeug oder ein geschlossener Futterbeutel. Loses Futter war schon verboten.",
        neu: "Nur noch Spielzeug. Auch Futter, das dir nur herunterfällt, bedeutet: keine Bewertung.",
      },
      {
        was: "Hoop oder Tunnel außer der Reihe",
        bisher: "In allen Klassen 5 Fehlerpunkte.",
        neu: "In H0 und H1 5 Fehlerpunkte, in H2 und H3 keine Bewertung.",
      },
      {
        was: "Umgeworfenes Gerät",
        bisher: "5 Fehlerpunkte. Wurde es noch gebraucht, gab es einen Wiederholungslauf.",
        neu: "5 Fehlerpunkte nur, wenn der Hund es nicht mehr braucht. Sonst keine Bewertung.",
      },
      {
        was: "Hund absichtlich berühren",
        bisher: "5 Fehlerpunkte.",
        neu: "Keine Bewertung.",
      },
      {
        was: "Am Hund",
        bisher: "Nach Absprache auch Krallenschutz, Brille und Haarspangen.",
        neu: "Nur noch elastische Haarbänder, nach Absprache eine Läufigkeitshose.",
      },
      {
        was: "Nach dem Lauf",
        bisher: "Nicht geregelt.",
        neu: "Hund zügig anleinen. Wer das Feld mit freiem Hund verlässt, bekommt keine Bewertung.",
      },
      {
        was: "Tunnel mit Lauffläche",
        bisher: "Erlaubt.",
        neu: "Nur noch bis 31. Dezember 2029. Wichtig für Vereine, die neue Geräte kaufen.",
      },
    ],
    bleibt: "Für H2 und H3 braucht ihr weiter drei fehlerfreie Läufe an drei Tagen bei zwei verschiedenen Richter:innen.",
  },
];

/** Alt und neu nebeneinander für die beiden VDH-Ordnungen, die zum 01.01.2027 wechseln. */
export default async function NeuAb2027Page() {
  const ordnungen = (await getCatalog()).filter((e) => e.regulation.currentVersionValidFrom === "2027-01-01");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: titel,
    description: beschreibung,
    datePublished: "2026-12-23",
    inLanguage: "de",
    url: absoluteUrl(PFAD),
    isPartOf: { "@type": "WebSite", name: "Dogity", url: absoluteUrl("/") },
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <MarketingHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <nav aria-label="Pfad" className="text-xs text-muted-foreground">
          <Link href="/pruefungsordnungen" className="hover:text-foreground">
            Prüfungsordnungen
          </Link>
          <span aria-hidden> › </span>
          <span>Neu ab 2027</span>
        </nav>

        <div className="mt-3 flex items-start justify-between gap-2">
          <h1 className="min-w-0 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{titel}</h1>
          <TeilenKnopf titel={titel} text={beschreibung} pfad={PFAD} />
        </div>
        <p className="mt-4 text-sm text-muted-foreground sm:text-base">
          Am 1. Januar 2027 wechseln im VDH zwei Regelwerke. Hier steht nebeneinander, was bisher galt und was neu ist. Für
          Prüfungen bis 31. Dezember 2026 gelten noch die alten Regeln.
        </p>
        <nav aria-label="Sportarten" className="mt-6 flex flex-wrap gap-2">
          {SPORTARTEN.map((s) => (
            <a key={s.key} href={`#${s.key}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full coarse:min-h-11")}>
              {s.sport}
            </a>
          ))}
        </nav>

        {SPORTARTEN.map((s) => (
          <section key={s.key} id={s.key} className="mt-10 min-w-0 scroll-mt-20">
            <h2 className="text-xl font-bold tracking-tight">{s.sport}</h2>
            <p className="mt-1 text-sm text-muted-foreground sm:text-base">{s.kurz}</p>
            <ul className="mt-4 flex flex-col gap-3">
              {s.aenderungen.map((a) => (
                <li key={a.was} className="min-w-0 rounded-lg border border-border/60 px-3 py-2.5">
                  <h3 className="font-medium">{a.was}</h3>
                  <dl className="mt-1.5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">Bisher</dt>
                      <dd className="text-muted-foreground">{a.bisher}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-primary-text">Ab 2027</dt>
                      <dd>{a.neu}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm">
              <span className="font-medium">Das bleibt: </span>
              {s.bleibt}
            </p>
          </section>
        ))}

        {ordnungen.length > 0 && (
          <section className="mt-10 min-w-0">
            <h2 className="text-xl font-bold tracking-tight">Die Klassen nach den neuen Regeln</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Mit Schildern, Geräten und Aufstieg. In Dogity kannst du jede davon als Ziel setzen.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {ordnungen.map((e) => (
                <li key={e.slug}>
                  <Link href={`/pruefungsordnungen/${e.slug}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "coarse:min-h-11")}>
                    {e.regulation.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-10 rounded-lg border border-surface-border bg-surface px-3 py-2.5 text-xs text-muted-foreground">
          Eigener Vergleich der VDH-Regelwerke Rally Obedience 2022 und 2027 und der VDH-Prüfungsordnungen Hoopers 2023 und
          2027, Stand 23. Dezember 2026. Auswahl der Änderungen, die Teams im Training und am Prüfungstag merken, ohne Gewähr.
          Verbindlich sind die Regelwerke auf vdh.de. Hast du schon für den Jahreswechsel gemeldet, frag deinen Verband.
        </p>
      </main>

      <MarketingFooter />
    </div>
  );
}
