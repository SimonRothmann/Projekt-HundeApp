import type { Metadata } from "next";
import Link from "next/link";
import { getCatalog, groupIntoFamilies } from "@/lib/public-catalog";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { buttonVariants } from "@/components/ui/button";
import { absoluteUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Prüfungsordnungen im Hundesport – BH, IBGH, IGP und mehr",
  description:
    "Prüfungsordnungen zum Nachschlagen: BH, IBGH, IGP, Fährte, Obedience, Rally Obedience, Agility, Hoopers, Turnierhundsport, Mantrailing und Jagd.",
  alternates: { canonical: "/pruefungsordnungen" },
};

export default async function RegulationsIndexPage() {
  const catalog = await getCatalog();
  const groups = groupIntoFamilies(catalog);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Prüfungsordnungen im Hundesport",
    url: absoluteUrl("/pruefungsordnungen"),
    inLanguage: "de",
    hasPart: catalog.map((entry) => ({
      "@type": "WebPage",
      name: entry.regulation.name,
      url: absoluteUrl(`/pruefungsordnungen/${entry.slug}`),
    })),
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <MarketingHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          Prüfungsordnungen im Hundesport
        </h1>
        <p className="mt-4 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Die Prüfungen im Hundesport mit ihren Übungen, von der BH bis zum Mantrailing. In Dogity dienen sie als
          Grundlage für Ziele und Trainingsplanung – hier stehen sie zum Nachschlagen offen.
        </p>

        <Link
          href="/pruefungsordnungen/neu-2027"
          className="mt-6 flex max-w-2xl flex-col rounded-lg border border-surface-border bg-surface px-4 py-3 transition-colors hover:bg-muted"
        >
          <span className="font-medium">Neu ab 2027: Rally Obedience und Hoopers</span>
          <span className="text-sm text-muted-foreground">Was sich am 1. Januar ändert, alt und neu nebeneinander.</span>
        </Link>

        {groups.length === 0 ? (
          <p className="mt-10 text-sm text-muted-foreground">
            Die Übersicht ist gerade nicht abrufbar. Bitte später erneut versuchen.
          </p>
        ) : (
          <>
            <nav aria-label="Sportarten" className="mt-6 flex flex-wrap gap-2">
              {groups.map((group) => (
                <a key={group.key} href={`#${group.key}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full coarse:min-h-11")}>
                  {/* "BH – Begleithundeprüfung" → "BH" */}
                  {group.title.split(" – ")[0]}
                </a>
              ))}
            </nav>
            <div className="mt-10 flex flex-col gap-9">
              {groups.map((group) => (
                // scroll-mt: Der Kopfbereich klebt oben.
                <section key={group.key} id={group.key} className="min-w-0 scroll-mt-20">
                  <h2 className="text-xl font-bold tracking-tight">{group.title}</h2>
                  {group.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>
                  )}
                  <ul className="mt-3 flex flex-col gap-2">
                    {group.entries.map((entry) => (
                      <li key={entry.slug} className="min-w-0">
                        <Link
                          href={`/pruefungsordnungen/${entry.slug}`}
                          className="block rounded-lg border border-border/60 px-3 py-2.5 transition-colors hover:bg-muted coarse:min-h-11"
                        >
                          <span className="block font-medium [overflow-wrap:anywhere]">{entry.regulation.name}</span>
                          {entry.regulation.description && (
                            <span className="mt-0.5 block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              {entry.regulation.description.split("\n")[0]}
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </main>

      <MarketingFooter />
    </div>
  );
}
