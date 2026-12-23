import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, Route, Calculator } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { laufschemaZu } from "@/lib/laufschema";
import { stufeZu } from "@/lib/vierkampf";
import { pruefungstagZu } from "@/lib/pruefungstag";
import { findCatalogEntry, getCatalog, getRegulationDetail } from "@/lib/public-catalog";
import { absoluteUrl, SITE } from "@/lib/seo";

type Params = { params: Promise<{ slug: string }> };

/**
 * Erzeugt die Seiten beim Bauen vor. Damit steht der Inhalt sofort im HTML,
 * ohne dass beim ersten Aufruf erst das Backend befragt werden muss.
 */
export async function generateStaticParams() {
  return (await getCatalog()).map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const entry = await findCatalogEntry(slug);
  if (!entry) return {};

  const title = `${entry.regulation.name} – Prüfungsordnung, Übungen und Punkte`;
  // Erste Zeile der Beschreibung als Suchergebnis-Text; sie fasst die Prüfung
  // zusammen. Auf 155 Zeichen gekürzt, weil Google danach abschneidet.
  const summary = entry.regulation.description?.split("\n")[0] ?? "";
  const description =
    summary.length > 0
      ? `${summary} Übungen und Punkte der ${entry.regulation.name} im Überblick.`.slice(0, 155)
      : `Übungen, Punkte und Anforderungen der ${entry.regulation.name} (${entry.sport.name}) im Überblick.`;

  return {
    title,
    description,
    alternates: { canonical: `/pruefungsordnungen/${slug}` },
    openGraph: {
      type: "article",
      title,
      description,
      url: absoluteUrl(`/pruefungsordnungen/${slug}`),
      images: SITE.bild,
    },
  };
}

export default async function RegulationPage({ params }: Params) {
  const { slug } = await params;
  const entry = await findCatalogEntry(slug);
  if (!entry) notFound();

  // Folgestufen kommen mit ihren Namen aus dem Backend (Ausbildungsweg); hier
  // werden sie nur zu Seiten des Katalogs aufgelöst. Was es dort nicht gibt,
  // fällt weg.
  const katalog = await getCatalog();
  const naechsteStufen = (entry.regulation.nextStageNames ?? []).flatMap((name) => {
    // Über die Katalogkennung: Eine im Editor umbenannte Ordnung bleibt auffindbar.
    const treffer = katalog.find((eintrag) => (eintrag.regulation.seedKey ?? eintrag.regulation.name) === name);
    return treffer ? [treffer] : [];
  });

  const laufschema = laufschemaZu(entry.regulation.seedKey ?? entry.regulation.name);
  const pruefungstag = pruefungstagZu(entry.regulation.seedKey ?? entry.regulation.name);
  const vierkampf = stufeZu(entry.regulation.seedKey ?? entry.regulation.name);

  const detail = await getRegulationDetail(entry.regulation.id);
  const exercises = detail?.exercises ?? [];
  const scored = exercises.filter((exercise) => exercise.maxPoints > 0);
  const totalPoints = scored.reduce((sum, exercise) => sum + exercise.maxPoints, 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: `${entry.regulation.name} – Prüfungsordnung, Übungen und Punkte`,
    about: entry.sport.name,
    inLanguage: "de",
    url: absoluteUrl(`/pruefungsordnungen/${slug}`),
    isPartOf: { "@type": "WebSite", name: "Dogity", url: absoluteUrl("/") },
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <MarketingHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <nav aria-label="Pfad" className="text-xs text-muted-foreground">
          <Link href="/pruefungsordnungen" className="hover:text-foreground">
            Prüfungsordnungen
          </Link>
          <span aria-hidden> › </span>
          <span>{entry.sport.name}</span>
        </nav>

        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          {entry.regulation.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{entry.sport.name}</p>

        {entry.regulation.description && (
          <div className="mt-6 flex flex-col gap-2">
            {entry.regulation.description
              .split("\n")
              .filter((line) => line.trim().length > 0)
              .map((line, index) => (
                <p key={index} className="text-sm sm:text-base">
                  {line}
                </p>
              ))}
          </div>
        )}

        {entry.regulation.currentVersionValidFrom === "2027-01-01" && (
          <p className="mt-6 text-sm">
            <Link href="/pruefungsordnungen/neu-2027" className="text-primary-text hover:underline">
              Was sich 2027 gegenüber den bisherigen Regeln ändert
            </Link>
          </p>
        )}

        {naechsteStufen.length > 0 && (
          <p className="mt-6 text-sm">
            <span className="font-medium">Nächste Stufe: </span>
            {naechsteStufen.map((stufe, index) => (
              <span key={stufe.slug}>
                {index > 0 && ", "}
                <Link href={`/pruefungsordnungen/${stufe.slug}`} className="text-primary-text hover:underline">
                  {stufe.regulation.name}
                </Link>
              </span>
            ))}
          </p>
        )}

        {laufschema && pruefungstag && (
          <section className="mt-8 flex flex-col gap-3 rounded-lg border border-surface-border bg-surface p-4">
            <h2 className="font-semibold">Auf dem Platz üben, ohne Konto</h2>
            <p className="text-sm text-muted-foreground">
              Zieh den Laufweg der Unterordnung auf der Karte auf euren Platz und lauf ihn ab. Und lies nach, was am Prüfungstag
              passiert und was ein Fehler kostet.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/laufschema/${laufschema.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                <Route className="size-4" aria-hidden />
                Laufschema ablaufen
              </Link>
              <Link href={`/pruefungstag/${pruefungstag.art}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                <ClipboardCheck className="size-4" aria-hidden />
                Der Prüfungstag
              </Link>
            </div>
          </section>
        )}

        {vierkampf && (
          <Link href={`/vierkampf-rechner?stufe=${vierkampf}`} className={cn(buttonVariants({ variant: "outline" }), "mt-8 h-11 px-4")}>
            <Calculator className="size-4" aria-hidden />
            Punkte ausrechnen
          </Link>
        )}

        {exercises.length > 0 && (
          <section className="mt-10 min-w-0">
            <h2 className="text-xl font-bold tracking-tight">Übungen</h2>
            {/* Immer die GESAMTZAHL zuerst: stand hier nur "4 bewertete Übungen",
                las sich das so, als hätte die Prüfung auch nur vier - die
                zeitgewerteten Disziplinen (Turnierhundsport, Agility, BH Teil B)
                schienen dadurch zu fehlen. */}
            <p className="mt-1 text-sm text-muted-foreground">
              {exercises.length} Übungen
              {totalPoints > 0
                ? scored.length === exercises.length
                  ? `, ${totalPoints} Punkte insgesamt.`
                  : `, davon ${scored.length} mit Punktwertung (${totalPoints} Punkte insgesamt). Die übrigen werden über Zeit, Fehlerpunkte oder ein Werturteil bewertet.`
                : ". Bewertet wird nicht über Übungspunkte, sondern über Zeit, Fehlerpunkte oder ein Werturteil."}
            </p>
            <ul className="mt-4 flex flex-col gap-3">
              {exercises.map((exercise) => (
                <li
                  key={exercise.exerciseId}
                  className="min-w-0 rounded-lg border border-border/60 px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">{exercise.exerciseName}</h3>
                    {exercise.maxPoints > 0 && (
                      <span className="text-sm font-semibold text-primary-text">{exercise.maxPoints} Punkte</span>
                    )}
                  </div>
                  {exercise.scoringNotes && (
                    <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                      {exercise.scoringNotes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Rechtlich sauber UND ehrlich: die Angaben sind eine Zusammenfassung,
            verbindlich ist immer die offizielle Ordnung des Verbands. */}
        <p className="mt-10 rounded-lg border border-surface-border bg-surface px-3 py-2.5 text-xs text-muted-foreground">
          Zusammenfassung ohne Gewähr. Verbindlich ist ausschließlich die jeweils gültige Prüfungsordnung des VDH, des ÖKV,
          der SKG bzw. der FCI.
          {detail?.currentVersion?.versionLabel && ` Hinterlegter Stand: ${detail.currentVersion.versionLabel}.`}
        </p>

        <section className="mt-10 border-t border-border/60 pt-8">
          <h2 className="text-xl font-bold tracking-tight">Auf diese Prüfung hintrainieren</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            In Dogity lässt sich {entry.regulation.name} als Ziel setzen. Daraus entsteht ein Wochenplan, der schwache
            Übungen häufiger einplant, und jedes Training wird mit Bewertung und Notizen festgehalten.
          </p>
          {/* Nur das Kürzel geht mit: Die Registrierung merkt es sich und wählt beim
              ersten Ziel diese Prüfung vor (siehe lib/start-po.ts). */}
          <Link
            href={`/register?po=${encodeURIComponent(slug)}`}
            className={cn(buttonVariants({ size: "lg" }), "mt-5 inline-flex h-11 px-6 text-sm")}
          >
            Kostenlos starten
          </Link>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
