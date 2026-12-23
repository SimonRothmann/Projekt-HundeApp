import type { Metadata } from "next";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { SachkundeAppWeiterleitung } from "@/components/sachkunde/app-weiterleitung";
import { PruefungstagSeite } from "@/components/laufschema/pruefungstag-seite";
import { PRUEFUNGSTAGE } from "@/lib/pruefungstag";
import { absoluteUrl } from "@/lib/seo";

type Props = { params: Promise<{ art: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return PRUEFUNGSTAGE.map(({ art }) => ({ art }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { art } = await params;
  const name = PRUEFUNGSTAGE.find((p) => p.art === art)?.titel;
  const title = `${name}-Prüfung: Ablauf, Unterlagen und Fehler`;
  const description = `Prüfungstag ${name}: was du mitbringst, wie der Tag abläuft und wie viele Punkte ein Fehler kostet. Nach der FCI-Prüfungsordnung 2025, einfach erklärt.`;
  return {
    title,
    description,
    alternates: { canonical: `/pruefungstag/${art}` },
    openGraph: { type: "article", title, description, url: absoluteUrl(`/pruefungstag/${art}`) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PruefungstagOeffentlich({ params }: Props) {
  const { art } = await params;
  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <SachkundeAppWeiterleitung />
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8">
        <PruefungstagSeite art={art} />
      </main>
      <MarketingFooter />
    </div>
  );
}
