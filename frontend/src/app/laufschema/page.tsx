import type { Metadata } from "next";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { SachkundeAppWeiterleitung } from "@/components/sachkunde/app-weiterleitung";
import { LaufschemaListe } from "@/components/laufschema/laufschema-seite";
import { LaufschemaUeberschrift } from "@/components/laufschema/laufschema-ueberschrift";
import { absoluteUrl, SITE } from "@/lib/seo";

const title = "Laufschema zum Ablaufen: BH/VT, IBGH und IGP";
const description =
  "Das Laufschema der Begleithundeprüfung (BH/VT), IBGH 1–3 und IGP 1–3 auf der Karte: Zieh es auf euren Platz und lauf es ab. Dogity zeigt, wo du bist und was als Nächstes kommt. Kostenlos und ohne Konto.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/laufschema" },
  openGraph: { type: "website", title, description, url: absoluteUrl("/laufschema"), images: SITE.bild },
  twitter: { card: "summary_large_image", title, description, images: SITE.bild },
};

/** Öffentliche Übersicht der Laufschemata; Angemeldete landen in der App unter /lernen/laufschema. */
export default function LaufschemaUebersicht() {
  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <SachkundeAppWeiterleitung />
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">
        <LaufschemaUeberschrift className="text-3xl font-extrabold sm:text-4xl" />
        <LaufschemaListe basis="/laufschema" />
      </main>
      <MarketingFooter />
    </div>
  );
}
