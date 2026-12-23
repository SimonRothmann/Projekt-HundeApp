import { leitfadenNachId } from "@/lib/faehrte-leitfaden";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { zufallAus, type Punkt } from "@/lib/laufschema";
import { abstand, laenge, stelleAuf, type Platz } from "@/lib/schema-karte";

/**
 * Fährtenformen zum Nachlegen: Zu jeder Stufe des Leitfadens entsteht eine Form nach den Regeln der Prüfungsordnung,
 * bei jedem Mischen eine andere - "Winkel und Gegenstände dürfen nicht bei jeder Fährte an der gleichen Stelle liegen,
 * auch die Fährtenformen sollen möglichst variieren" (FCI-PO 2025, S. 37 und 70, sinngemäß).
 *
 * Länge, Zahl der Gegenstände und Winkel stehen in lib/faehrte-leitfaden.ts, hier nur, was die Form betrifft (FCI-PO 2025
 * S. 36-37 IGP, S. 69-70 IFH): mindestens 50 Schritte zwischen zwei Winkeln, kein Gegenstand näher als 20 Schritte an
 * einem Winkel, IFH 2 endet mit einem spitzen Winkel, IFH 3 hat zwei spitze Winkel und einen Halbkreis mit etwa 30 m
 * Radius, in den es im rechten Winkel hinein- und wieder hinausgeht.
 */
export type Ecke = "recht" | "spitz" | "stumpf";

/** Für alle ohne Prüfungsstufe: kurz, ein Winkel. Eigene Vorgabe, keine Ordnung. */
export const EINSTIEG = "einstieg";

type Regel = {
  ecken: readonly Ecke[];
  /** Ein Gegenstand je Schenkel von vorn (IGP 1 und 2); sonst verteilt. */
  jeSchenkel?: true;
  /** Der erste Gegenstand liegt frühestens nach so vielen Schritten ... */
  ersterAb?: number;
  /** ... und spätestens auf diesem Schenkel (0 = erster). */
  ersterBisSchenkel?: number;
  halbkreis?: true;
};

const REGELN: Record<string, Regel> = {
  [EINSTIEG]: { ecken: ["recht"] },
  igp1: { ecken: ["recht", "recht"], jeSchenkel: true },
  igp2: { ecken: ["recht", "recht"], jeSchenkel: true },
  igp3: { ecken: ["recht", "recht", "recht", "recht"], ersterAb: 100, ersterBisSchenkel: 1 },
  ifh1: { ecken: ["recht", "recht", "recht", "recht"], ersterAb: 100 },
  ifh2: { ecken: ["recht", "recht", "recht", "recht", "recht", "spitz"], ersterAb: 100 },
  ifh3: { ecken: ["recht", "recht", "recht", "recht", "recht", "spitz", "spitz"], ersterAb: 100, halbkreis: true },
  igpfh: { ecken: ["recht", "recht", "recht", "recht", "recht", "spitz", "spitz"], ersterAb: 100, halbkreis: true },
  // SKG: Zahl und Art der Winkel stehen in der Ordnung, die Reihenfolge und die Lage der Gegenstände nicht.
  skgbh1: { ecken: ["recht"] },
  skgbh2: { ecken: ["recht", "recht", "recht"] },
  skgbh3: { ecken: ["recht", "recht", "recht", "spitz", "stumpf"] },
};

export const MIN_SCHENKEL = 60;
export const ABSTAND_WINKEL = 25;
const ABSTAND_GEGENSTAENDE = 40;
/** Schenkel, die nicht aneinander grenzen, bleiben so weit auseinander - sonst zieht der Hund auf die falsche Spur. */
export const ABSTAND_SCHENKEL_M = 25;
const HALBKREIS_RADIUS_M = 30;

export type FormEreignis = { ab: number; ort: Punkt; art: "winkel" | "gegenstand"; text: string };
export type Faehrtenform = {
  /** Je Schenkel seine Punkte in Metern, Start bei 0/0. */
  schenkel: Punkt[][];
  weg: Punkt[];
  schritte: number;
  winkel: number;
  /** Winkel und Gegenstände in der Reihenfolge, in der sie kommen; der letzte Gegenstand ist das Ende. */
  ereignisse: FormEreignis[];
};

/** Eine auf der Karte platzierte Form. Aus Stufe, Startwert und Schrittlänge entsteht sie jedes Mal gleich. */
export type FaehrtenVorlage = { stufe: string; samen: number; schrittM: number; platz: Platz };

const WINKEL_TEXT: Record<Ecke, [string, string]> = {
  recht: [uebersetzbar("Winkel nach links"), uebersetzbar("Winkel nach rechts")],
  spitz: [uebersetzbar("Spitzer Winkel nach links"), uebersetzbar("Spitzer Winkel nach rechts")],
  stumpf: [uebersetzbar("Leichter Winkel nach links"), uebersetzbar("Leichter Winkel nach rechts")],
};
const HALBKREIS_TEXT = [uebersetzbar("Winkel, dann ein Halbkreis nach links"), uebersetzbar("Winkel, dann ein Halbkreis nach rechts")];

const drehung = (ecke: Ecke, zufall: () => number) => (ecke === "recht" ? 90 : ecke === "stumpf" ? 45 : 125 + zufall() * 20);

function mische<T>(liste: readonly T[], zufall: () => number): T[] {
  const neu = [...liste];
  for (let i = neu.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [neu[i], neu[j]] = [neu[j], neu[i]];
  }
  return neu;
}

/** Punkte alle paar Meter: genau genug, um den Abstand zweier Schenkel zu prüfen. */
const dicht = (punkte: Punkt[]) => Array.from({ length: Math.ceil(laenge(punkte) / 5) + 1 }, (_, i) => stelleAuf(punkte, i * 5));

function versuche(regel: Regel, vorgabe: { schritte: number; gegenstaende: number }, schrittM: number, zufall: () => number): Faehrtenform | null {
  const anzahl = regel.ecken.length + 1;
  // Der Halbkreis ist ein eigener Schenkel in der Mitte, vor und nach ihm ein rechter Winkel.
  const bogenBei = regel.halbkreis ? 2 + Math.floor(zufall() * (anzahl - 4)) : -1;
  const radius = HALBKREIS_RADIUS_M / schrittM;
  const ecken = regel.halbkreis
    ? (() => {
        const rest = mische(regel.ecken.slice(2), zufall);
        return regel.ecken.map((_, i): Ecke => (i === bogenBei - 1 || i === bogenBei ? "recht" : rest.shift()!));
      })()
    : // IFH 2: Der spitze Winkel ist immer der letzte. Bei der SKG ist die Reihenfolge frei.
      regel.ecken.includes("stumpf")
      ? mische(regel.ecken, zufall)
      : [...regel.ecken];

  // Längen: jeder Schenkel mindestens MIN_SCHENKEL, der Rest zufällig verteilt; ein paar Schritte mehr als gefordert.
  const gesamt = vorgabe.schritte * (1.02 + zufall() * 0.06);
  const gerade = anzahl - (regel.halbkreis ? 1 : 0);
  const rest = gesamt - gerade * MIN_SCHENKEL - (regel.halbkreis ? Math.PI * radius : 0);
  const gewichte = Array.from({ length: anzahl }, (_, i) => (i === bogenBei ? 0 : 0.3 + zufall()));
  const summe = gewichte.reduce((a, b) => a + b, 0);
  // Auf 5 Schritte gerundet: So zählt es sich leichter mit.
  const laengen = gewichte.map((g, i) => (i === bogenBei ? Math.PI * radius : Math.ceil((MIN_SCHENKEL + (rest * g) / summe) / 5) * 5));

  const schenkel: Punkt[][] = [];
  const texte: string[] = [];
  let ort: Punkt = [0, 0];
  let kurs = 0;
  const vorwaerts = (grad: number, n: number): Punkt => [ort[0] + Math.cos((grad * Math.PI) / 180) * n, ort[1] + Math.sin((grad * Math.PI) / 180) * n];
  for (let i = 0; i < anzahl; i++) {
    const punkte: Punkt[] = [ort];
    if (i === bogenBei) {
      const seite = zufall() < 0.5 ? -1 : 1;
      texte[i - 1] = HALBKREIS_TEXT[seite < 0 ? 0 : 1];
      const mitte = vorwaerts(kurs + 90 * seite, radius);
      for (let k = 1; k <= 12; k++) {
        const g = ((kurs - 90 * seite + 15 * k * seite) * Math.PI) / 180;
        punkte.push([mitte[0] + Math.cos(g) * radius, mitte[1] + Math.sin(g) * radius]);
      }
      kurs += 180 * seite;
    } else punkte.push(vorwaerts(kurs, laengen[i]));
    ort = punkte[punkte.length - 1];
    schenkel.push(punkte.map(([x, y]) => [x * schrittM, y * schrittM]));
    if (i < ecken.length) {
      const seite = zufall() < 0.5 ? -1 : 1;
      texte.push(WINKEL_TEXT[ecken[i]][seite < 0 ? 0 : 1]);
      kurs += drehung(ecken[i], zufall) * seite;
    }
  }

  const proben = schenkel.map(dicht);
  for (let i = 0; i < anzahl; i++)
    for (let j = i + 2; j < anzahl; j++)
      if (proben[i].some((a) => proben[j].some((b) => abstand(a, b) < ABSTAND_SCHENKEL_M))) return null;

  // Gegenstände: der letzte am Ende, die anderen mit Abstand zu Winkeln und voneinander, höchstens zwei je Schenkel.
  const beginn = laengen.map((_, i) => laengen.slice(0, i).reduce((a, b) => a + b, 0));
  const ende = beginn[anzahl - 1] + laengen[anzahl - 1];
  const stellen: { schenkel: number; ab: number }[] = [];
  for (let n = 0; n < vorgabe.gegenstaende - 1; n++) {
    const s = regel.jeSchenkel ? n : n === 0 && regel.ersterBisSchenkel != null ? Math.floor(zufall() * (regel.ersterBisSchenkel + 1)) : Math.floor(zufall() * anzahl);
    stellen.push({ schenkel: s, ab: beginn[s] + ABSTAND_WINKEL + zufall() * (laengen[s] - 2 * ABSTAND_WINKEL) });
  }
  stellen.sort((a, b) => a.ab - b.ab);
  const alle = [...stellen.map((s) => s.ab), ende];
  if (alle.some((ab, i) => i > 0 && ab - alle[i - 1] < ABSTAND_GEGENSTAENDE)) return null;
  if (regel.ersterAb != null && alle[0] < regel.ersterAb) return null;
  if (regel.ersterBisSchenkel != null && stellen[0].schenkel > regel.ersterBisSchenkel) return null;
  if (stellen.some((s) => stellen.filter((x) => x.schenkel === s.schenkel).length + (s.schenkel === anzahl - 1 ? 1 : 0) > 2)) return null;

  const weg = schenkel.flatMap((p, i) => (i ? p.slice(1) : p));
  const bei = (schritte: number) => ({ ab: schritte * schrittM, ort: stelleAuf(weg, schritte * schrittM) });
  return {
    schenkel,
    weg,
    schritte: Math.round(ende / 10) * 10,
    winkel: ecken.length,
    ereignisse: [
      ...ecken.map((_, i) => ({ ab: beginn[i + 1] * schrittM, ort: schenkel[i + 1][0], art: "winkel" as const, text: texte[i] })),
      ...alle.map((ab, i) => ({ ...bei(ab), art: "gegenstand" as const, text: i === alle.length - 1 ? uebersetzbar("Letzter Gegenstand") : uebersetzbar("Gegenstand") })),
    ].sort((a, b) => a.ab - b.ab),
  };
}

/** Eine Form zur Stufe (Kennung aus dem Leitfaden oder EINSTIEG). Gleicher Startwert = gleiche Form. */
export function faehrtenForm(stufe: string, samen: number, schrittM: number): Faehrtenform {
  const regel = REGELN[stufe] ?? REGELN[EINSTIEG];
  const vorgabe = leitfadenNachId(stufe) ?? { schritte: 150, gegenstaende: 2 };
  const zufall = zufallAus(samen);
  for (;;) {
    const form = versuche(regel, vorgabe, schrittM, zufall);
    if (form) return form;
  }
}
