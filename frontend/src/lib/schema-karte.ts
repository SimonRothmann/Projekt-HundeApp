import type { Punkt } from "@/lib/laufschema";

/**
 * Ein Schema auf der Karte: das Laufschema einer Prüfung oder die Form einer Fährte. Beide werden in Metern
 * beschrieben (x = Richtung des ersten Wegstücks, y = rechts davon, Start bei 0/0), auf der Karte an eine Stelle
 * gelegt und dann abgelaufen. Alles rechnet das Gerät, der Standort verlässt es nicht.
 */
export type Koordinate = { latitude: number; longitude: number };

/** Wo das Schema liegt: der Start und die Himmelsrichtung des ersten Wegstücks (0 = Nord, 90 = Ost). */
export type Platz = Koordinate & { winkel: number };

const METER_JE_GRAD = 111_320;
const bogen = (grad: number) => (grad * Math.PI) / 180;
const meterJeLaengengrad = (breite: number) => METER_JE_GRAD * Math.cos(bogen(breite));

/** Ein Punkt des Schemas auf der Karte. Auf den paar hundert Metern eines Schemas genügt die flache Rechnung. */
export function aufKarte([x, y]: Punkt, platz: Platz): Koordinate {
  const w = bogen(platz.winkel);
  const ost = x * Math.sin(w) + y * Math.cos(w);
  const nord = x * Math.cos(w) - y * Math.sin(w);
  return { latitude: platz.latitude + nord / METER_JE_GRAD, longitude: platz.longitude + ost / meterJeLaengengrad(platz.latitude) };
}

/** Umkehrung von `aufKarte`: eine gemessene Position in den Metern des Schemas. */
export function vomPlatz(ort: Koordinate, platz: Platz): Punkt {
  const w = bogen(platz.winkel);
  const nord = (ort.latitude - platz.latitude) * METER_JE_GRAD;
  const ost = (ort.longitude - platz.longitude) * meterJeLaengengrad(platz.latitude);
  return [ost * Math.sin(w) + nord * Math.cos(w), ost * Math.cos(w) - nord * Math.sin(w)];
}

export const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function laenge(weg: readonly Punkt[]): number {
  let summe = 0;
  for (let i = 1; i < weg.length; i++) summe += abstand(weg[i - 1], weg[i]);
  return summe;
}

/** Der Punkt nach `meter` auf dem Weg; davor der Anfang, danach das Ende. */
export function stelleAuf(weg: readonly Punkt[], meter: number): Punkt {
  let rest = Math.max(0, meter);
  for (let i = 1; i < weg.length; i++) {
    const stueck = abstand(weg[i - 1], weg[i]);
    if (rest <= stueck && stueck > 0) {
      const f = rest / stueck;
      return [weg[i - 1][0] + (weg[i][0] - weg[i - 1][0]) * f, weg[i - 1][1] + (weg[i][1] - weg[i - 1][1]) * f];
    }
    rest -= stueck;
  }
  return weg[weg.length - 1];
}

/** Je Meter des Weges, wie wenig dafür spricht, dass man gerade dort ist (0 = am ehesten). */
export type Spur = readonly number[];

/** Streuung der Messung und der gelaufenen Strecke in Metern; am Handy im Freien üblich. */
const ORT_M = 5;
const STRECKE_M = 1;
/** Wie sicher die Stelle ist, an der es losgeht. */
const BEGINN_M = 3;

/**
 * Verfolgt, wo auf dem Weg jemand ist: `gegangen` Meter seit der letzten Messung, jetzt gemessen bei `ort`.
 *
 * Der nächstgelegene Punkt allein genügt nicht: Hin- und Rückweg liegen nach einer Kehrtwendung wenige Meter
 * nebeneinander, das GPS ist aber selbst nur auf ein paar Meter genau. Deshalb bleiben alle Stellen im Rennen, und
 * jede Messung verteuert die, die zum Ort oder zur gelaufenen Strecke schlecht passen (Viterbi).
 */
export function folgeWeg(weg: readonly Punkt[], spur: Spur | null, beginn: number, gegangen: number, ort: Punkt): Spur {
  const n = Math.floor(laenge(weg)) + 1;
  const vorher = spur ?? Array.from({ length: n }, (_, m) => (m - beginn) ** 2 / (2 * BEGINN_M ** 2));
  const weite = 2 * (STRECKE_M + 0.3 * gegangen) ** 2;
  const neu = Array.from({ length: n }, (_, m) => {
    let beste = Infinity;
    // Nie rückwärts: Sonst sähe der Rückweg zum Hund aus wie der Hinweg, rückwärts gelaufen.
    for (let von = Math.max(0, m - Math.ceil(gegangen * 2) - 6); von <= m; von++) {
      beste = Math.min(beste, vorher[von] + (m - von - gegangen) ** 2 / weite);
    }
    return beste + abstand(stelleAuf(weg, m), ort) ** 2 / (2 * ORT_M ** 2);
  });
  const kleinste = Math.min(...neu);
  return neu.map((k) => k - kleinste);
}

/** Die wahrscheinlichste Stelle in Metern. */
export const stelleVon = (spur: Spur) => spur.indexOf(0);

/** Wie viel Platz das Schema braucht, längere Seite zuerst, auf 5 m aufgerundet. */
export function platzbedarf(weg: readonly Punkt[]): [number, number] {
  const seite = (i: 0 | 1) => {
    const werte = weg.map((p) => p[i]);
    return Math.ceil((Math.max(...werte) - Math.min(...werte)) / 5) * 5;
  };
  const [a, b] = [seite(0), seite(1)];
  return a >= b ? [a, b] : [b, a];
}
