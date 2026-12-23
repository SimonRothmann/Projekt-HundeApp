import { ImageResponse } from "next/og";
import { PRUEFUNGSTAGE } from "@/lib/pruefungstag";
import { SITE } from "@/lib/seo";

/** Vorschaubild, wenn jemand den Prüfungstag in die Gruppe schickt. Aufbau wie app/opengraph-image.tsx. */
export const alt = "Der Prüfungstag | Dogity";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;
export function generateStaticParams() {
  return PRUEFUNGSTAGE.map(({ art }) => ({ art }));
}

export default async function PruefungstagBild({ params }: { params: Promise<{ art: string }> }) {
  const { art } = await params;
  const tag = PRUEFUNGSTAGE.find((p) => p.art === art);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "70px 80px",
          background: "linear-gradient(135deg, #0b0f1a 0%, #1b1740 55%, #312a6b 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 700, color: "#a5b4fc" }}>{SITE.name}</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.1, marginTop: 12 }}>{`Prüfungstag ${tag?.titel}`}</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 40, color: "#c7d2fe", marginTop: 36, lineHeight: 1.5 }}>
          <span>Was mitkommt.</span>
          <span>Wie der Tag abläuft.</span>
          <span>Was ein Fehler wirklich kostet.</span>
        </div>
      </div>
    ),
    size,
  );
}
