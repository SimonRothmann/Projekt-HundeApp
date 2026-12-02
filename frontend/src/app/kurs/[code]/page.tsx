import type { Metadata } from "next";
import { KursEinladungsseite } from "@/components/clubs/kurs-einladungsseite";

type Params = { params: Promise<{ code: string }> };

/**
 * Die Seite hinter dem persönlichen Link einer Kursanmeldung.
 *
 * Nicht in den Suchindex und ohne Referrer: Der Code in der Adresse ist der Schlüssel zur Gruppe (wie bei
 * /v/{code}). Dasselbe setzt next.config.ts zusätzlich als Kopfzeile.
 */
export const metadata: Metadata = {
  title: "Einladung zur Gruppe",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function KursPage({ params }: Params) {
  const { code } = await params;
  return <KursEinladungsseite code={code} />;
}
