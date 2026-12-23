import { freitextZeile, katalogZeile } from "@/lib/eintragen";
import type { Sprache } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { ortsformat } from "@/lib/ortsformat";
import { istGueltigePunktzahl, type EintragEntwurf } from "@/lib/probepruefung";
import type { Exercise } from "@/lib/types";

/**
 * Rechner für den VDH-Vierkampf 1 bis 3 und den Sprint-Vierkampf, nach der VDH-PO Turnierhundsport
 * (gültig ab 01.01.2025, siehe docs/VIERKAMPF_RECHNER.md). Gerechnet wird in Hundertstelpunkten,
 * damit sich keine Rundungsreste in die zweite Nachkommastelle schleichen.
 */

export type Stufe = "vk1" | "vk2" | "vk3" | "s-vk";
export type Disziplin = "huerden" | "slalom" | "hindernis";
export type Altersklasse = "jugend" | "aktive" | "senioren";
export type Wertung = "w" | "m";

type Schwellen = Record<Altersklasse, Record<Wertung, number>>;

export const GEHORSAM_MAX = 60;
/** Unter 42 Gehorsamspunkten UND über 18 Fehlerpunkten: "Ohne Bewertung" (nur VK1 bis VK3). */
export const OHNE_BEWERTUNG = { gehorsam: 42, fehler: 18 };
export const AUFSTIEG_GEHORSAM = 48;

export const STUFEN: Record<Stufe, { titel: string; ordnung: string; basis: number; gehorsam: boolean; aufstieg?: { ziel: string; schwellen: Schwellen } }> = {
  vk1: {
    titel: "VK1",
    ordnung: "VDH-VK1",
    basis: 250,
    gehorsam: true,
    aufstieg: { ziel: "VK2", schwellen: { jugend: { w: 230, m: 235 }, aktive: { w: 245, m: 250 }, senioren: { w: 235, m: 240 } } },
  },
  vk2: {
    titel: "VK2",
    ordnung: "VDH-VK2",
    basis: 255,
    gehorsam: true,
    aufstieg: { ziel: "VK3", schwellen: { jugend: { w: 240, m: 245 }, aktive: { w: 255, m: 260 }, senioren: { w: 245, m: 250 } } },
  },
  vk3: { titel: "VK3", ordnung: "VDH-VK3", basis: 265, gehorsam: true },
  // 265 für die Sprints und 75 für den 1000-m-Lauf.
  "s-vk": { titel: "S-VK", ordnung: "VDH-S-VK", basis: 340, gehorsam: false },
};

export const STUFEN_IDS = Object.keys(STUFEN) as Stufe[];

/** Die Stufe zu einer Prüfungsordnung (Name im Katalog). */
export function stufeZu(ordnung: string | null | undefined): Stufe | undefined {
  return STUFEN_IDS.find((s) => STUFEN[s].ordnung === ordnung);
}

export type Fehlerart = { id: string; label: string; punkte: number; max: number };

const FESTGEHALTEN: Fehlerart = { id: "festgehalten", label: uebersetzbar("Hund festgehalten"), punkte: 2, max: 20 };
// Nur ein Fehlstart je Disziplin, beim zweiten ist der Wettkampf beendet.
const FEHLSTART: Fehlerart = { id: "fehlstart", label: uebersetzbar("Fehlstart"), punkte: 1, max: 1 };

/** Die Läufe in Prüfungsreihenfolge; `uebung` ist der Name im Katalog. */
export const DISZIPLINEN: readonly { id: Disziplin; uebung: string; fehler: readonly Fehlerart[] }[] = [
  {
    id: "huerden",
    uebung: uebersetzbar("Hürdenlauf"),
    fehler: [
      { id: "abgeworfen", label: uebersetzbar("Stange abgeworfen"), punkte: 2, max: 20 },
      { id: "unterlaufen", label: uebersetzbar("Stange unterlaufen oder nicht übersprungen"), punkte: 4, max: 20 },
      { id: "vorprellen", label: uebersetzbar("Vorprellen oder Nachhängen"), punkte: 2, max: 20 },
      { id: "wende", label: uebersetzbar("Wendestange ausgelassen oder überstiegen"), punkte: 10, max: 2 },
      FESTGEHALTEN,
      FEHLSTART,
    ],
  },
  {
    id: "slalom",
    uebung: uebersetzbar("Slalomlauf"),
    fehler: [{ id: "tor", label: uebersetzbar("Tor ausgelassen"), punkte: 4, max: 5 }, FESTGEHALTEN, FEHLSTART],
  },
  {
    id: "hindernis",
    uebung: uebersetzbar("Hindernislauf"),
    fehler: [
      { id: "ausgelassen", label: uebersetzbar("Gerät ausgelassen"), punkte: 4, max: 8 },
      { id: "abgeworfen", label: uebersetzbar("Stange abgeworfen (Oxer, Hoch-Weit-Sprung)"), punkte: 1, max: 20 },
      { id: "unterlaufen", label: uebersetzbar("Stange unterlaufen (Hoch-Weit-Sprung)"), punkte: 2, max: 20 },
      { id: "auf", label: uebersetzbar("Seitlich auf den Laufdiel gesprungen"), punkte: 4, max: 1 },
      { id: "ab", label: uebersetzbar("Seitlich vom Laufdiel gesprungen"), punkte: 2, max: 1 },
      FESTGEHALTEN,
      FEHLSTART,
    ],
  },
];

export type Eingaben = {
  gehorsam: string;
  zeiten: Record<Disziplin, string>;
  fehler: Record<Disziplin, Record<string, number>>;
  /** Zeit über die Geländestrecke (S-VK), "4:30" oder Sekunden. */
  gelaende: string;
  /** Länge der Geländestrecke in Metern; leer = 1000. */
  laenge: string;
  altersklasse: Altersklasse | "";
  wertung: Wertung | "";
};

export function leereEingaben(): Eingaben {
  return {
    gehorsam: "",
    zeiten: { huerden: "", slalom: "", hindernis: "" },
    fehler: { huerden: {}, slalom: {}, hindernis: {} },
    gelaende: "",
    laenge: "",
    altersklasse: "",
    wertung: "",
  };
}

export function istGueltigerGehorsam(text: string): boolean {
  return istGueltigePunktzahl(text, GEHORSAM_MAX);
}

/** Laufzeit in Sekunden, auf Hundertstel, mit Komma oder Punkt. null = leer, NaN = unlesbar. */
export function laufzeit(text: string): number | null {
  const s = text.trim().replace(",", ".");
  if (s === "") return null;
  const n = /^\d{1,3}(\.\d{0,2})?$/.test(s) ? Number(s) : NaN;
  return n > 0 ? n : NaN;
}

/** Geländezeit in ganzen Sekunden: "4:30" oder "270". null = leer, NaN = unlesbar. */
export function gelaendeSekunden(text: string): number | null {
  const s = text.trim();
  if (s === "") return null;
  const treffer = /^(?:(\d{1,2}):([0-5]\d)|(\d{2,4}))$/.exec(s);
  if (!treffer) return NaN;
  const n = treffer[3] !== undefined ? Number(treffer[3]) : Number(treffer[1]) * 60 + Number(treffer[2]);
  return n > 0 ? n : NaN;
}

/** Streckenlänge in Metern; leer = 1000, NaN = unlesbar. */
export function streckenlaenge(text: string): number {
  const s = text.trim();
  if (s === "") return 1000;
  const n = /^\d{3,4}$/.test(s) ? Number(s) : NaN;
  return n >= 100 ? n : NaN;
}

export function fehlerpunkte(disziplin: Disziplin, anzahl: Record<string, number>): number {
  return DISZIPLINEN.find((d) => d.id === disziplin)!.fehler.reduce((summe, f) => summe + f.punkte * (anzahl[f.id] ?? 0), 0);
}

export type Ergebnis = {
  gehorsam: number | null;
  laeufe: { id: Disziplin; uebung: string; sekunden: number | null; fehler: number }[];
  /** Nur S-VK: Zeit, Länge und die Punkte, die dafür abgehen. */
  gelaende: { sekunden: number; laenge: number; abzug: number } | null;
  fehlerSumme: number;
  /** Endpunktzahl, solange etwas fehlt ein Zwischenstand. */
  punkte: number;
  /** Was noch fehlt, als Übersetzungsschlüssel. */
  fehlt: string[];
  begonnen: boolean;
  ohneBewertung: boolean;
};

export function rechne(stufe: Stufe, e: Eingaben): Ergebnis {
  const { basis, gehorsam: mitGehorsam } = STUFEN[stufe];
  const fehlt: string[] = [];

  const g = e.gehorsam.trim().replace(",", ".");
  const gehorsam = mitGehorsam && g !== "" && istGueltigerGehorsam(g) ? Number(g) : null;
  if (mitGehorsam && gehorsam === null) fehlt.push(uebersetzbar("Gehorsam"));

  const laeufe = DISZIPLINEN.map(({ id, uebung }) => {
    const zeit = laufzeit(e.zeiten[id]);
    const sekunden = zeit === null || Number.isNaN(zeit) ? null : zeit;
    if (sekunden === null) fehlt.push(uebung);
    return { id, uebung, sekunden, fehler: fehlerpunkte(id, e.fehler[id]) };
  });

  let gelaende: Ergebnis["gelaende"] = null;
  if (stufe === "s-vk") {
    const sekunden = gelaendeSekunden(e.gelaende);
    const laenge = streckenlaenge(e.laenge);
    // (Sekunden * 1000 / Länge) / 10
    if (sekunden !== null && !Number.isNaN(sekunden) && !Number.isNaN(laenge)) gelaende = { sekunden, laenge, abzug: (sekunden * 100) / laenge };
    else fehlt.push(uebersetzbar("1000-m-Lauf"));
  }

  const fehlerSumme = laeufe.reduce((summe, l) => summe + l.fehler, 0);
  const hundertstel =
    (basis + (gehorsam ?? 0) - fehlerSumme) * 100 -
    laeufe.reduce((summe, l) => summe + Math.round((l.sekunden ?? 0) * 100), 0) -
    (gelaende?.abzug ?? 0) * 100;

  return {
    gehorsam,
    laeufe,
    gelaende,
    fehlerSumme,
    punkte: Math.round(hundertstel) / 100,
    fehlt,
    begonnen: gehorsam !== null || gelaende !== null || fehlerSumme > 0 || laeufe.some((l) => l.sekunden !== null),
    ohneBewertung: mitGehorsam && gehorsam !== null && gehorsam < OHNE_BEWERTUNG.gehorsam && fehlerSumme > OHNE_BEWERTUNG.fehler,
  };
}

export type Aufstieg = {
  ziel: string;
  schwelle: number;
  /** Fehlende Gehorsamspunkte zur Mindestzahl; null = Gehorsam noch nicht eingetragen. */
  gehorsamFehlt: number | null;
  /** Solange Läufe fehlen: null. */
  punkteFehlen: number | null;
  /** Solange Läufe fehlen: was sie zusammen (Zeit und Fehler) höchstens kosten dürfen; null = alle da oder Gehorsam fehlt. */
  rest: number | null;
};

/** Abstand zum Aufstieg; null, wo die Ordnung keinen kennt (VK3, S-VK) oder Altersklasse bzw. Wertung offen sind. */
export function aufstieg(stufe: Stufe, ergebnis: Ergebnis, altersklasse: Altersklasse | "", wertung: Wertung | ""): Aufstieg | null {
  const regel = STUFEN[stufe].aufstieg;
  if (!regel || !altersklasse || !wertung) return null;
  const schwelle = regel.schwellen[altersklasse][wertung];
  const { gehorsam, punkte, laeufe } = ergebnis;
  const laeufeDa = laeufe.every((l) => l.sekunden !== null);
  const abstand = Math.round((punkte - schwelle) * 100) / 100;
  return {
    ziel: regel.ziel,
    schwelle,
    gehorsamFehlt: gehorsam === null ? null : Math.max(0, AUFSTIEG_GEHORSAM - gehorsam),
    punkteFehlen: laeufeDa && gehorsam !== null ? Math.max(0, -abstand) : null,
    rest: !laeufeDa && gehorsam !== null ? abstand : null,
  };
}

/** "265,4" bzw. "265.4", höchstens zwei Nachkommastellen; `stellen` erzwingt sie. */
export function zahl(wert: number, sprache: Sprache, stellen = 0): string {
  return wert.toLocaleString(ortsformat(sprache), { minimumFractionDigits: stellen, maximumFractionDigits: 2 });
}

export const minuten = (sekunden: number) => `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, "0")}`;

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

/** Der Entwurf fürs Eintragen-Fenster: je gelaufener Disziplin eine Zeile mit Zeit und Fehlern, das Ergebnis als Notiz. */
export function entwurfAusVierkampf(t: Uebersetzer, sprache: Sprache, stufe: Stufe, e: Eingaben, katalog: readonly Exercise[]): EintragEntwurf {
  const ergebnis = rechne(stufe, e);
  const zeile = (name: string, notes: string) => {
    const treffer = katalog.find((u) => u.name === name);
    return { ...(treffer ? katalogZeile(treffer) : freitextZeile(t(name))), notes };
  };
  const zeilen = ergebnis.laeufe
    .filter((l) => l.sekunden !== null || l.fehler > 0)
    .map((l) =>
      zeile(
        l.uebung,
        [l.sekunden === null ? null : `${zahl(l.sekunden, sprache, 2)} s`, t("Fehlerpunkte: {n}", { n: l.fehler })].filter(Boolean).join(", "),
      ),
    );
  if (ergebnis.gelaende)
    zeilen.push(zeile(uebersetzbar("Geländelauf"), t("{zeit} min auf {laenge} m", { zeit: minuten(ergebnis.gelaende.sekunden), laenge: ergebnis.gelaende.laenge })));
  const teile = [
    ergebnis.fehlt.length > 0
      ? t("Zwischenstand {punkte} Punkte", { punkte: zahl(ergebnis.punkte, sprache, 2) })
      : t("{punkte} Punkte", { punkte: zahl(ergebnis.punkte, sprache, 2) }),
    ergebnis.gehorsam === null ? null : t("Gehorsam {punkte} von 60", { punkte: zahl(ergebnis.gehorsam, sprache) }),
  ].filter(Boolean);
  return { zeilen, notiz: `${t("Vierkampf-Rechner {stufe}", { stufe: STUFEN[stufe].titel })}: ${teile.join(", ")}` };
}

// ---- Zwischenstand im Gerät ----

export const SPEICHER = "dogity:vierkampf-rechner";

/**
 * Der gespeicherte Stand von heute. Zwischen den Läufen liegen Stunden, die Eingaben sollen ein Neuladen
 * überstehen; von gestern sind sie eine andere Prüfung. Alles Unbekannte fällt auf leer zurück.
 */
export function ausSpeicher(text: string | null, heute: string): { stufe: Stufe; eingaben: Eingaben } {
  const leer = { stufe: "vk1" as Stufe, eingaben: leereEingaben() };
  try {
    const roh = JSON.parse(text ?? "null") as { tag?: unknown; stufe?: unknown; eingaben?: Partial<Eingaben> } | null;
    if (!roh?.eingaben) return leer;
    const stufe = STUFEN_IDS.find((s) => s === roh.stufe) ?? leer.stufe;
    const alt = roh.eingaben;
    // Altersklasse und Wertung ändern sich nicht von Tag zu Tag.
    const eingaben = leer.eingaben;
    eingaben.altersklasse = (["jugend", "aktive", "senioren"] as const).find((a) => a === alt.altersklasse) ?? "";
    eingaben.wertung = (["w", "m"] as const).find((w) => w === alt.wertung) ?? "";
    if (roh.tag !== heute) return { stufe, eingaben };
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    eingaben.gehorsam = str(alt.gehorsam);
    eingaben.gelaende = str(alt.gelaende);
    eingaben.laenge = str(alt.laenge);
    for (const { id, fehler } of DISZIPLINEN) {
      eingaben.zeiten[id] = str(alt.zeiten?.[id]);
      for (const f of fehler) {
        const n = alt.fehler?.[id]?.[f.id];
        if (typeof n === "number" && Number.isInteger(n) && n > 0) eingaben.fehler[id][f.id] = Math.min(n, f.max);
      }
    }
    return { stufe, eingaben };
  } catch {
    return leer;
  }
}
