import { wegVon, type Gangart, type LaufUebung, type Punkt, type Wegstueck } from "@/lib/laufschema";
import { abstand, folgeWeg, laenge, stelleVon, type Spur } from "@/lib/schema-karte";

/**
 * Das Laufschema zum Ablaufen auf der Karte: der Weg in Metern und die Stelle darauf, an der jemand gerade ist. Gezählt
 * wird nichts und bewertet auch nicht - das GPS ist auf ein paar Meter genau, das reicht für "was kommt als Nächstes".
 */

/** Länge eines Schritts im Verhältnis zum eigenen Normalschritt (75 cm: Laufschritt etwa 1 m, langsam etwa 50 cm). */
const WEITE: Record<Gangart, number> = { normal: 1, lauf: 1.35, langsam: 0.7 };

/** Ein Schritt der Übung mit seinem Wegstück in Metern; beim Stehen ist `ab` gleich `bis`. */
export type Etappe = Wegstueck & { ab: number; bis: number };
export type Laufweg = { etappen: Etappe[]; weg: Punkt[] };

export function laufweg(uebung: LaufUebung, schrittM: number): Laufweg {
  const inMetern = (p: Punkt): Punkt => [p[0] * schrittM, p[1] * schrittM];
  let ab = 0;
  const etappen = wegVon(uebung, WEITE).map((stueck): Etappe => {
    const punkte = stueck.punkte.map(inMetern);
    const beginn = ab;
    ab += laenge(punkte);
    return { ...stueck, punkte, personen: stueck.personen?.map(inMetern), hund: stueck.hund && inMetern(stueck.hund), ab: beginn, bis: ab };
  });
  return { etappen, weg: etappen.flatMap((e) => e.punkte) };
}

/** Kürzere Wege lohnen das Ablaufen auf der Karte nicht (Sprünge, Bringen, Ablage): Da wird vor allem gestanden. */
const MIN_WEG_M = 30;
export const lohntKarte = (uebung: LaufUebung) => laenge(laufweg(uebung, 0.75).weg) >= MIN_WEG_M;

export type LaufStand = {
  /** Index des Schritts, der gerade dran ist. */
  schritt: number;
  /** Meter auf dem Weg. */
  stelle: number;
  spur: Spur | null;
  ort: Punkt | null;
};
export const ANFANG: LaufStand = { schritt: 0, stelle: 0, spur: null, ort: null };

/** Positionen kommen nur alle 2 m (gps-profil.ts): So früh gilt der Halt als erreicht. */
const AM_HALT_M = 2.5;
/** So weit muss jemand gehen, damit ein Halt vor Ablauf seiner Zeit endet - weniger ist GPS-Rauschen. */
const LOSGEGANGEN_M = 5;

/** Der Stand nach einer neuen Position. Zurück geht es nur über den Knopf, nie von selbst. */
export function laufe(stand: LaufStand, ort: Punkt, { etappen, weg }: Laufweg): LaufStand {
  const spur = folgeWeg(weg, stand.spur, stand.stelle, stand.ort ? abstand(stand.ort, ort) : 0, ort);
  const stelle = stelleVon(spur);
  let schritt = stand.schritt;
  while (schritt < etappen.length - 1) {
    const e = etappen[schritt];
    if (stelle < (e.gang ? e.bis - (etappen[schritt + 1].gang ? 0 : AM_HALT_M) : e.ab + LOSGEGANGEN_M)) break;
    schritt++;
  }
  return { schritt, stelle, spur, ort };
}

/** Zu einem Schritt springen (Knopf, abgelaufene Haltezeit). */
export const springeZu = (stand: LaufStand, schritt: number, { etappen }: Laufweg): LaufStand => ({
  schritt,
  stelle: etappen[schritt].ab,
  spur: null,
  ort: stand.ort,
});
