import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { SachkundeAppWeiterleitung } from "@/components/sachkunde/app-weiterleitung";
import { LaufschemaInhalt } from "@/components/laufschema/laufschema-seite";
import { LaufschemaKopf } from "@/components/laufschema/laufschema-kopf";
import { FREIE_UEBUNGEN, LAUFPROGRAMME, LAUFSCHEMA_SLUGS } from "@/lib/laufschema";
import { absoluteUrl } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return LAUFSCHEMA_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);
  const frei = FREIE_UEBUNGEN.find((f) => f.slug === slug);
  const title = programm ? `Laufschema ${programm.titel} zum Anhören` : frei?.titel;
  const description = programm
    ? `Laufschema ${programm.titel} Schritt für Schritt mit gesprochener Ansage: ${programm.uebungen.map((u) => u.titel).join(", ")}. Nach der FCI-Prüfungsordnung 2025, kostenlos und ohne Konto.`
    : frei?.beschreibung;
  return {
    title,
    description,
    alternates: { canonical: `/laufschema/${slug}` },
    openGraph: { type: "website", title, description, url: absoluteUrl(`/laufschema/${slug}`) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function LaufschemaPage({ params }: Props) {
  const { slug } = await params;
  if (!LAUFSCHEMA_SLUGS.includes(slug)) notFound();
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);
  const jsonLd = programm && {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: `Laufschema ${programm.titel} mit Ansage`,
    url: absoluteUrl(`/laufschema/${slug}`),
    inLanguage: "de",
    isAccessibleForFree: true,
    learningResourceType: "Übungsablauf",
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col">
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <SachkundeAppWeiterleitung />
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-8">
        <LaufschemaKopf slug={slug} zurueck="/laufschema" />
        <LaufschemaInhalt slug={slug} />
      </main>
      <MarketingFooter />
    </div>
  );
}
