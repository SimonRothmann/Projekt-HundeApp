import sprite from "./ansagen.json";
import type { Ablauf } from "./laufschema";

/**
 * Gesprochene Ansagen: alle Clips in einer Datei (public/ansagen/), dazu Anfang und Länge jedes Clips (ansagen.json).
 *
 * Abgespielt wird eine einzige fertige Tonspur (Clips + Stille + Schritt-Takt) in einem gewöhnlichen <audio>-Element.
 * Einzelne Clips per Timer oder Web Audio verstummen auf dem iPhone, sobald der Bildschirm sperrt - eine durchgehende
 * Datei läuft wie Musik weiter, und das Handy kann in die Tasche.
 */
export type Clip = keyof typeof sprite.clips;

const CLIPS: Record<Clip, { ab: number; laenge: number; text: string }> = sprite.clips;
/** Für Sprache reicht das; bei 44 100 Hz wären zehn Minuten 50 MB statt 19. */
export const RATE = 16_000;

export const clipLaenge = (clip: Clip) => CLIPS[clip].laenge;

let geladen: Promise<Float32Array> | null = null;

/** Die Clip-Datei als Abtastwerte. Der Offline-Kontext rechnet beim Dekodieren gleich auf RATE um. */
export function ladeAnsagen(): Promise<Float32Array> {
  geladen ??= fetch(sprite.datei)
    .then((antwort) => {
      if (!antwort.ok) throw new Error(`Ansagen: ${antwort.status}`);
      return antwort.arrayBuffer();
    })
    .then((daten) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(daten))
    .then((ton) => ton.getChannelData(0))
    .catch((fehler: unknown) => {
      geladen = null;
      throw fehler;
    });
  return geladen;
}

/** Mischt Clips und (auf Wunsch) einen leisen Schritt-Takt zu einer WAV-Datei. */
export function baueTonspur(ablauf: Ablauf, ansagen: Float32Array, mitTakt: boolean): ArrayBuffer {
  const anzahl = Math.ceil(ablauf.dauer * RATE);
  const puffer = new ArrayBuffer(44 + anzahl * 2);
  const kopf = new DataView(puffer);
  const text = (ort: number, wert: string) => [...wert].forEach((z, i) => kopf.setUint8(ort + i, z.charCodeAt(0)));
  text(0, "RIFF");
  kopf.setUint32(4, 36 + anzahl * 2, true);
  text(8, "WAVEfmt ");
  kopf.setUint32(16, 16, true);
  kopf.setUint16(20, 1, true); // PCM
  kopf.setUint16(22, 1, true); // mono
  kopf.setUint32(24, RATE, true);
  kopf.setUint32(28, RATE * 2, true);
  kopf.setUint16(32, 2, true);
  kopf.setUint16(34, 16, true);
  text(36, "data");
  kopf.setUint32(40, anzahl * 2, true);

  const werte = new Int16Array(puffer, 44);
  const mische = (ab: number, laenge: number, wert: (n: number) => number) => {
    const start = Math.round(ab * RATE);
    for (let n = 0; n < laenge && start + n < anzahl; n++) {
      werte[start + n] = Math.max(-32768, Math.min(32767, werte[start + n] + wert(n) * 32767));
    }
  };
  if (mitTakt) for (const ab of ablauf.takte) mische(ab, RATE * 0.03, (n) => 0.16 * Math.exp(-n / 90) * Math.sin((2 * Math.PI * 900 * n) / RATE));
  for (const { clip, ab } of ablauf.clips) {
    const von = Math.round(CLIPS[clip].ab * RATE);
    mische(ab, Math.round(CLIPS[clip].laenge * RATE), (n) => ansagen[von + n] ?? 0);
  }
  return puffer;
}
