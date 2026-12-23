import { ImageResponse } from "next/og";
import { FREIE_UEBUNGEN, LAUFPROGRAMME, LAUFSCHEMA_SLUGS, wegVon, type Punkt } from "@/lib/laufschema";
import { SITE } from "@/lib/seo";

/**
 * Vorschaubild, wenn jemand ein Laufschema in die Gruppe schickt: die Prüfung und ihr Laufweg statt der allgemeinen
 * Vorschau der Startseite. Aufbau wie app/opengraph-image.tsx.
 */
export const alt = "Laufschema mit Ansage | Dogity";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;
export function generateStaticParams() {
  return LAUFSCHEMA_SLUGS.map((slug) => ({ slug }));
}

const alsWeg = (punkte: Punkt[]) => `M${punkte.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

export default async function LaufschemaBild({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);
  const titel = programm ? `Laufschema ${programm.titel}` : (FREIE_UEBUNGEN.find((f) => f.slug === slug)?.titel ?? "Laufschema");
  const weg = programm ? wegVon(programm.uebungen[0]).filter((w) => w.gang) : [];
  const [xs, ys] = [0, 1].map((i) => weg.flatMap((w) => w.punkte.map((p) => p[i])));
  const [b, h] = [Math.max(...xs) - Math.min(...xs) + 4, Math.max(...ys) - Math.min(...ys) + 4];
  const mass = Math.min(1040 / b, 210 / h);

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
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.1, marginTop: 12 }}>{titel}</div>
        <div style={{ fontSize: 34, color: "#c7d2fe", marginTop: 16 }}>
          Mit Ansage zum Anhören auf dem Platz · kostenlos, ohne Konto
        </div>
        {weg.length > 0 && (
          <svg
            width={b * mass}
            height={h * mass}
            viewBox={`${Math.min(...xs) - 2} ${Math.min(...ys) - 2} ${b} ${h}`}
            style={{ marginTop: 40 }}
            fill="none"
            stroke="#a5b4fc"
            strokeWidth={0.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {weg.map((w, i) => (
              <path key={i} d={alsWeg(w.punkte)} />
            ))}
            <circle cx={0} cy={0} r={1.6} fill="#f8fafc" stroke="none" />
          </svg>
        )}
      </div>
    ),
    size,
  );
}
