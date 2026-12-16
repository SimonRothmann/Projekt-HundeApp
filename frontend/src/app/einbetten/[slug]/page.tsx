import type { Metadata } from "next";
import { VereinsseiteInhalt } from "@/components/oeffentlich/vereinsseite-inhalt";
import { EinbettungHuelle } from "@/components/oeffentlich/einbettung-huelle";
import { ladeOeffentlicheVereinsseite } from "@/lib/oeffentliche-seite-server";
import { leseBereiche, leseFarbe } from "@/lib/oeffentliche-seite";

// In fremden Seiten eingebettet: nicht in Suchmaschinen aufnehmen (die Vollseite ist die indexierbare).
export const metadata: Metadata = { title: "Training", robots: { index: false, follow: false } };

export default async function EinbettenPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ zeige?: string; farbe?: string }>;
}) {
  const { slug } = await params;
  const { zeige, farbe } = await searchParams;
  const daten = await ladeOeffentlicheVereinsseite(slug);

  return (
    <EinbettungHuelle farbe={leseFarbe(farbe)}>
      <main className="min-w-0 bg-transparent px-1 py-2 text-foreground">
        {daten ? (
          <VereinsseiteInhalt daten={daten} bereiche={leseBereiche(zeige)} eingebettet />
        ) : (
          <p className="text-sm text-muted-foreground">Diese Seite ist nicht (mehr) öffentlich.</p>
        )}
        <p className="mt-6 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          {daten && (
            <a href={`/vereine/${encodeURIComponent(slug)}`} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center underline coarse:min-h-11">
              Alle Termine
            </a>
          )}
          <a href="https://dogity.net" target="_blank" rel="noopener" className="inline-flex min-h-9 items-center underline coarse:min-h-11">
            mit Dogity
          </a>
        </p>
      </main>
    </EinbettungHuelle>
  );
}
