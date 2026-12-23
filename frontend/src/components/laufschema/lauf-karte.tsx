"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { punktAuf, wegVon, type Gangart, type LaufUebung, type Marke, type Punkt } from "@/lib/laufschema";
import { cn } from "@/lib/utils";

const STRICH: Record<Gangart, string | undefined> = { normal: undefined, lauf: "0.1 2", langsam: "2.2 1.8" };
const alsWeg = (punkte: Punkt[]) => `M${punkte.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

/**
 * Der Laufweg einer Übung von oben: durchgezogen = Normalschritt, gepunktet = Laufschritt, gestrichelt = langsam.
 * Der Punkt folgt dem Ton (liest die Stelle direkt aus dem Audio-Element, ohne die Seite neu zu zeichnen).
 */
export function LaufKarte({ uebung, marken, aktuell, ton, laeuft, zeit, verdeckt }: {
  uebung: LaufUebung;
  /** Die Marken dieser Übung, eine je Schritt. */
  marken: Marke[];
  aktuell: number;
  ton: RefObject<HTMLAudioElement | null>;
  laeuft: boolean;
  zeit: number;
  /** Aus dem Kopf: Diese Wegstücke werden nicht gezeichnet; der Ausschnitt bleibt derselbe. */
  verdeckt?: (schritt: number) => boolean;
}) {
  const punkt = useRef<SVGCircleElement>(null);
  const weg = useMemo(() => wegVon(uebung), [uebung]);
  const alle = weg.flatMap((w) => [...w.punkte, ...(w.personen ?? [])]);
  const [xs, ys] = [alle.map((p) => p[0]), alle.map((p) => p[1])];
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Mindestens 24 Schritte breit: Übungen ohne Laufweg wären sonst ein riesiger Punkt.
  const b = Math.max(24, maxX - minX) + 8;
  const h = Math.max(12, maxY - minY) + 8;
  const hund = weg.slice(0, aktuell + 1).findLast((w) => w.hund)?.hund;

  useEffect(() => {
    let bild = 0;
    const setze = () => {
      const t = laeuft ? (ton.current?.currentTime ?? zeit) : zeit;
      const i = Math.max(0, marken.findIndex((m) => t < m.bis));
      const m = marken[i];
      const [x, y] = punktAuf(weg[m.schritt].punkte, (t - m.ab) / (m.bis - m.ab));
      punkt.current?.setAttribute("cx", String(x));
      punkt.current?.setAttribute("cy", String(y));
      if (laeuft) bild = requestAnimationFrame(setze);
    };
    setze();
    return () => cancelAnimationFrame(bild);
  }, [weg, marken, ton, laeuft, zeit]);

  return (
    <svg
      viewBox={`${(minX + maxX) / 2 - b / 2} ${(minY + maxY) / 2 - h / 2} ${b} ${h}`}
      className="h-32 w-full sm:h-56"
      aria-hidden
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {weg.map((w, i) =>
        verdeckt?.(i) ? null : w.gang ? (
          <path
            key={i}
            d={alsWeg(w.punkte)}
            strokeWidth={0.9}
            strokeDasharray={STRICH[w.gang]}
            className={cn("transition-colors duration-200", i === aktuell ? "stroke-primary" : i < aktuell ? "stroke-primary/45" : "stroke-muted-foreground/45")}
          />
        ) : (
          <rect key={i} x={w.punkte[0][0] - 0.8} y={w.punkte[0][1] - 0.8} width={1.6} height={1.6} rx={0.4} className={i <= aktuell ? "fill-primary/60" : "fill-muted-foreground/50"} />
        ),
      )}
      {weg.flatMap((w) => w.personen ?? []).map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={1.3} className="fill-warnung" />
      ))}
      {hund && <path d={`M${hund[0] - 1.3} ${hund[1] + 1.1}h2.6l-1.3-2.5z`} className="fill-erfolg stroke-erfolg" strokeWidth={0.5} />}
      <circle ref={punkt} r={1.7} className="fill-primary stroke-background" strokeWidth={0.7} />
    </svg>
  );
}
