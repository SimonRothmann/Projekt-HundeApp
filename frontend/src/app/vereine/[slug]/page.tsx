import type { Metadata } from "next";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { VereinsseiteInhalt } from "@/components/oeffentlich/vereinsseite-inhalt";
import { ladeOeffentlicheVereinsseite } from "@/lib/oeffentliche-seite-server";
import { BEREICHE } from "@/lib/oeffentliche-seite";
import { SITE } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const daten = await ladeOeffentlicheVereinsseite(slug);
  if (!daten) return { title: "Verein nicht gefunden", robots: { index: false } };
  const beschreibung = daten.beschreibung ?? `Trainingszeiten, Kurse und Termine von ${daten.name}.`;
  return {
    title: daten.name,
    description: beschreibung.slice(0, 160),
    alternates: { canonical: `/vereine/${slug}` },
    openGraph: { type: "website", title: daten.name, description: beschreibung.slice(0, 160), url: `/vereine/${slug}`, images: SITE.bild },
  };
}

export default async function VereinsseitePage({ params }: Props) {
  const { slug } = await params;
  const daten = await ladeOeffentlicheVereinsseite(slug);

  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        {daten ? (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-balance break-words sm:text-4xl">{daten.name}</h1>
            {daten.beschreibung && <p className="mt-4 whitespace-pre-line break-words text-sm sm:text-base">{daten.beschreibung}</p>}
            {daten.kontakt && <p className="mt-3 whitespace-pre-line break-words text-sm text-muted-foreground">{daten.kontakt}</p>}
            <div className="mt-8">
              <VereinsseiteInhalt daten={daten} bereiche={BEREICHE} eingebettet={false} />
            </div>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight">Verein nicht gefunden</h1>
            <p className="mt-3 text-sm text-muted-foreground">Diese Seite ist nicht (mehr) öffentlich.</p>
          </>
        )}
      </main>
      <MarketingFooter />
    </div>
  );
}
