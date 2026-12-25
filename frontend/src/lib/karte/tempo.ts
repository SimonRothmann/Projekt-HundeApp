import { haversineMeters } from "@/lib/geo";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import type { AbspielPunkt } from "@/lib/karte/abspielen";
import type { Linie, Merkmale, TextUebersetzer } from "@/lib/karte/spur-daten";

/**
 * Die Ablauflinie nach Tempo, gemessen am eigenen üblichen Tempo des Ablaufs: Gleichmäßigkeit zählt,
 * nicht Geschwindigkeit. Nicht die Ampelfarben (die bedeuten Abweichung) und kein Magenta (Legung);
 * Blau/Hell/Orange bleiben auch bei Farbschwäche unterscheidbar.
 */
export const TEMPO_STUFEN = {
  langsamer: { farbe: "#3b82f6", label: uebersetzbar("langsamer") },
  gleich: { farbe: "#e2e8f0", label: uebersetzbar("gleichmäßig") },
  schneller: { farbe: "#f97316", label: uebersetzbar("schneller") },
} as const;
export type TempoStufe = keyof typeof TEMPO_STUFEN;

/** GPS rauscht: je Segment das Tempo über rund dieses Zeitfenster. */
const FENSTER_MS = 10_000;
/** Darunter steht das Team (Meter je Sekunde): zählt nicht ins übliche Tempo. */
const HALT_UNTER = 0.15;

/** Tempo je Segment i → i+1 in m/s, geglättet; null über Lücken und ohne Zeit. */
export function segmentTempi(punkte: AbspielPunkt[]): (number | null)[] {
  const segmente = punkte.slice(1).map((b, i) => {
    const von = Date.parse(punkte[i].timestamp);
    const bis = Date.parse(b.timestamp);
    return b.afterGap ? null : { meter: haversineMeters(punkte[i], b), ms: bis - von, mitte: (von + bis) / 2 };
  });
  return segmente.map((s, i) => {
    if (!s) return null;
    let { meter, ms } = s;
    // Nach beiden Seiten, bis zum Fensterrand oder zur nächsten Lücke.
    for (const richtung of [-1, 1]) {
      for (let j = i + richtung; ; j += richtung) {
        const n = segmente[j];
        if (!n || Math.abs(n.mitte - s.mitte) > FENSTER_MS / 2) break;
        meter += n.meter;
        ms += n.ms;
      }
    }
    return ms > 0 ? (meter / ms) * 1000 : null;
  });
}

/** Median der Segmenttempi ohne Halte und Lücken; null, wenn nichts übrig bleibt. */
export function ueblichesTempo(tempi: (number | null)[]): number | null {
  const gehend = tempi.filter((v): v is number => v !== null && v >= HALT_UNTER).sort((a, b) => a - b);
  if (gehend.length === 0) return null;
  const mitte = Math.floor(gehend.length / 2);
  return gehend.length % 2 ? gehend[mitte] : (gehend[mitte - 1] + gehend[mitte]) / 2;
}

export function tempoStufe(tempo: number, ueblich: number): TempoStufe {
  return tempo < ueblich * 0.7 ? "langsamer" : tempo > ueblich * 1.3 ? "schneller" : "gleich";
}

/** Je Segment ein Merkmal mit Farbe und Popup-Text; Lücken zeichnet weiterhin ablaufDaten. */
export function tempoDaten(punkte: AbspielPunkt[], t: TextUebersetzer, ort: string): Merkmale<Linie> {
  const tempi = segmentTempi(punkte);
  const ueblich = ueblichesTempo(tempi);
  return {
    type: "FeatureCollection",
    features: tempi.flatMap((tempo, i) => {
      if (tempo === null) return [];
      const stufe = TEMPO_STUFEN[tempoStufe(tempo, ueblich ?? tempo)];
      const kmh = (tempo * 3.6).toLocaleString(ort, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      return [
        {
          type: "Feature" as const,
          properties: { farbe: stufe.farbe, text: `${t("{n} km/h", { n: kmh })} · ${t(stufe.label)}` },
          geometry: {
            type: "LineString" as const,
            coordinates: [punkte[i], punkte[i + 1]].map((p): [number, number] => [p.longitude, p.latitude]),
          },
        },
      ];
    }),
  };
}
