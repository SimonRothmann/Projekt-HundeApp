import type { Metadata } from "next";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/marketing-chrome";
import { SachkundeAppWeiterleitung } from "@/components/sachkunde/app-weiterleitung";
import { VierkampfSeite } from "@/components/vierkampf/vierkampf-seite";
import { absoluteUrl, SITE } from "@/lib/seo";

const title = "Vierkampf-Rechner: VK1, VK2, VK3 und S-VK";
const description =
  "Punkte im Turnierhundsport ausrechnen: Gehorsam, Laufzeiten und Fehler eintragen und sehen, was im VDH-Vierkampf zum Aufstieg fehlt. Kostenlos und ohne Konto.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/vierkampf-rechner" },
  openGraph: { type: "website", title, description, url: absoluteUrl("/vierkampf-rechner"), images: SITE.bild },
  twitter: { card: "summary_large_image", title, description, images: SITE.bild },
};

/** Öffentlicher Rechner; Angemeldete landen in der App unter /lernen/vierkampf-rechner. */
export default function VierkampfRechnerSeite() {
  return (
    <div className="flex min-h-full min-w-0 flex-col">
      <SachkundeAppWeiterleitung />
      <MarketingHeader />
      <main className="mx-auto w-full max-w-2xl min-w-0 flex-1 px-4 py-8">
        <VierkampfSeite />
      </main>
      <MarketingFooter />
    </div>
  );
}
