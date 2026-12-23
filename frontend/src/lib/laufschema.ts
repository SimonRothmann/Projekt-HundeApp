import { uebersetzbar } from "@/lib/i18n/sprachen";
import type { Clip } from "@/lib/ansagen";

/**
 * Laufschemata: die Übungen der Unterordnung als Folge von Schritten, für die Karte, die Vorschau und die Ansage.
 * Quelle: FCI-Prüfungsordnung 2025 (BH/VT S. 22-23, IBGH S. 26-35, IGP S. 44-53), in eigenen Worten.
 *
 * Die Stimme sagt nie ein Hörzeichen ("Sitz", "Platz", "Fuß", …) - der Hund hört mit. Sie sagt "Jetzt dein Hörzeichen".
 */

export type Gangart = "normal" | "lauf" | "langsam";

export type Schritt = {
  text: string;
  /** Sagt in der Prüfung die Richter:in - bleibt deshalb auch im Modus "Wie in der Prüfung" hörbar. */
  richter?: Clip[];
  /** Nur im Modus "Mit Ansage". */
  ansage?: Clip[];
  /** Wendung vor dem ersten Schritt. */
  wende?: "kehrt" | "rechts" | "links";
  gang?: Gangart;
  schritte?: number;
  /** Geradewegs zurück zum Ausgangspunkt der Übung (nur für die Zeichnung). */
  heim?: true;
  /** Um eine Person herum (halber Kreis), Drehrichtung. */
  um?: "links" | "rechts";
  /** Stehen: Dauer samt Ansage. */
  sekunden?: number;
  /** Der Hund bleibt an der Stelle zurück, an der dieser Schritt beginnt. */
  hundBleibt?: true;
};

export type LaufUebung = {
  id: string;
  titel: string;
  /** So kann die Übung im Katalog heißen (je Prüfungsordnung verschieden) - zum Eintragen ins Tagebuch. */
  katalog: string[];
  schritte: Schritt[];
};

export type Laufprogramm = {
  slug: string;
  titel: string;
  beschreibung: string;
  uebungen: LaufUebung[];
  /** Wo die Hundeführer:in während der Ablage steht. */
  ablage: string;
};

// ---- Bausteine ----

const HALT = uebersetzbar("Halt. Der Hund setzt sich von selbst.");
const GRUND = uebersetzbar("Grundstellung, etwa 3 Sekunden.");
const ANLAUF = uebersetzbar("Anlaufen: 10 bis 15 Schritte Normalschritt.");

const grund = (ansage: Clip, text: string = GRUND): Schritt => ({ text, ansage: [ansage], sekunden: 5 });
const ende: Schritt = { text: uebersetzbar("Grundstellung, etwa 3 Sekunden. Dann kurz loben."), ansage: ["grund"], sekunden: 5 };
/** Nach dem Vorsitz. In der IBGH darf der Hund auch gleich in die Grundstellung kommen (S. 26). */
const endeVorsitz = (pflicht: boolean): Schritt => ({
  text: pflicht
    ? uebersetzbar("Nach etwa 3 Sekunden holst du ihn mit einem Hörzeichen in die Grundstellung. Wieder etwa 3 Sekunden warten, dann kurz loben.")
    : uebersetzbar("Sitzt er vor dir, holst du ihn nach etwa 3 Sekunden mit einem Hörzeichen in die Grundstellung. Wieder etwa 3 Sekunden warten, dann kurz loben."),
  ansage: ["grund"],
  sekunden: 6,
});
const heranrufen = (vorsitz: boolean): Schritt => ({
  text: vorsitz
    ? uebersetzbar("Auf Anweisung den Hund heranrufen. Er setzt sich dicht und gerade vor dich.")
    : uebersetzbar("Auf Anweisung den Hund heranrufen. Er setzt sich gerade vor dich oder geht gleich in die Grundstellung."),
  richter: ["rufen"],
  sekunden: 9,
});
const anlauf: Schritt = { text: ANLAUF, richter: ["beginn"], gang: "normal", schritte: 12 };

/** 50 Schritte, Kehrtwendung, die drei Gangarten. */
const tempowechsel = (geradeaus: Schritt[]): Schritt[] => [
  ...geradeaus,
  { text: uebersetzbar("Kehrtwendung nach links, dann 10 bis 15 Schritte Normalschritt."), ansage: ["kehrt"], wende: "kehrt", gang: "normal", schritte: 12 },
  { text: uebersetzbar("10 bis 15 Schritte Laufschritt."), ansage: ["lauf"], gang: "lauf", schritte: 12 },
  { text: uebersetzbar("10 bis 15 Schritte langsamer Schritt, ohne Übergang."), ansage: ["langsam"], gang: "langsam", schritte: 12 },
  { text: uebersetzbar("10 bis 15 Schritte Normalschritt."), ansage: ["normal"], gang: "normal", schritte: 12 },
];

const GERADEAUS: Schritt[] = [
  { text: uebersetzbar("Mindestens 50 Schritte geradeaus im Normalschritt, ohne anzuhalten."), richter: ["beginn"], gang: "normal", schritte: 50 },
];

const GERADEAUS_SCHUSS: Schritt[] = [
  { text: uebersetzbar("Mindestens 50 Schritte geradeaus im Normalschritt. Auf dieser Geraden fallen zwei Schüsse."), richter: ["beginn"], gang: "normal", schritte: 20 },
  { text: uebersetzbar("Erster Schuss. Einfach weitergehen."), richter: ["schuss1"], gang: "normal", schritte: 10 },
  { text: uebersetzbar("Zweiter Schuss, etwa 5 Sekunden später. Weitergehen bis zur Wendung."), richter: ["schuss2"], gang: "normal", schritte: 20 },
];

const GRUPPE: Schritt[] = [
  { text: uebersetzbar("In der Gruppe links um eine Person herum."), ansage: ["person-links"], um: "links", gang: "normal", schritte: 10 },
  { text: uebersetzbar("Rechts um eine andere Person herum."), ansage: ["person-rechts"], um: "rechts", gang: "normal", schritte: 10 },
  { text: uebersetzbar("In der Gruppe anhalten. Der Hund setzt sich von selbst."), ansage: ["halt"], sekunden: 4 },
  { text: uebersetzbar("Auf Anweisung aus der Gruppe heraus und zur letzten Grundstellung."), richter: ["gruppe-raus"], gang: "normal", schritte: 15 },
  ende,
];

const ABLEINEN: Schritt = { text: uebersetzbar("Ableinen und kurz loben. Ab hier geht es ohne Leine weiter."), ansage: ["ableinen"], sekunden: 8 };
const mit = (uebung: LaufUebung, danach: Schritt): LaufUebung => ({ ...uebung, schritte: [...uebung.schritte, danach] });

/** Die kurze Form (BH/VT vor der Gruppe, IBGH 1 Freifolge, IBGH 2 Leinenführigkeit): endet mit dem Halt. */
const kurz = (id: string, titel: string, katalog: string[], clip: Clip, danach: Schritt[]): LaufUebung => ({
  id,
  titel,
  katalog,
  schritte: [grund(clip), ...tempowechsel(GERADEAUS), { text: HALT, ansage: ["halt"], sekunden: 4 }, ...danach],
});

/** Die lange Form: zwei Rechtswendungen, zweite Kehrtwendung, Halt, Linkswendung, Gruppe. */
const lang = (id: string, titel: string, katalog: string[], clip: Clip, geradeaus: Schritt[] = GERADEAUS): LaufUebung => ({
  id,
  titel,
  katalog,
  schritte: [
    grund(clip),
    ...tempowechsel(geradeaus),
    { text: uebersetzbar("Rechtswendung, etwa 15 Schritte."), ansage: ["rechts"], wende: "rechts", gang: "normal", schritte: 15 },
    { text: uebersetzbar("Noch eine Rechtswendung, etwa 15 Schritte."), ansage: ["rechts"], wende: "rechts", gang: "normal", schritte: 15 },
    { text: uebersetzbar("Zweite Kehrtwendung nach links, ein paar Schritte."), ansage: ["kehrt"], wende: "kehrt", gang: "normal", schritte: 8 },
    { text: HALT, ansage: ["halt"], sekunden: 4 },
    { text: uebersetzbar("Weiter geradeaus."), ansage: ["weiter"], gang: "normal", schritte: 9 },
    { text: uebersetzbar("Linkswendung, dann auf die Gruppe zu."), ansage: ["links"], wende: "links", gang: "normal", schritte: 25 },
    ...GRUPPE,
  ],
});

const FUSSARBEIT = ["Fußarbeit", "Freifolge mit Leine"];

const sitz = (katalog: string[], darfStehen: boolean): LaufUebung => ({
  id: "sitz",
  titel: uebersetzbar("Sitz aus der Bewegung"),
  katalog,
  schritte: [
    grund("u-hinsetzen"),
    anlauf,
    {
      text: darfStehen
        ? uebersetzbar("Hörzeichen geben (kurz stehen bleiben ist erlaubt), dann mindestens 15 Schritte weitergehen.")
        : uebersetzbar("Hörzeichen aus der Bewegung geben, ohne langsamer zu werden. Mindestens 15 Schritte weitergehen."),
      ansage: ["hz"],
      gang: "normal",
      schritte: 16,
      hundBleibt: true,
    },
    { text: uebersetzbar("Zum Hund umdrehen und warten."), ansage: ["umdrehen"], sekunden: 4 },
    { text: uebersetzbar("Auf Anweisung zurück zum Hund, direkt in die Grundstellung."), richter: ["zum-hund"], wende: "kehrt", gang: "normal", schritte: 16 },
    ende,
  ],
});

const ablegen = (katalog: string[], darfStehen: boolean, vorsitz: boolean, laufschritt = false): LaufUebung => ({
  id: "ablegen",
  titel: uebersetzbar("Ablegen mit Herankommen"),
  katalog,
  schritte: [
    grund("u-ablegen"),
    anlauf,
    ...(laufschritt ? [{ text: uebersetzbar("10 bis 15 Schritte Laufschritt."), ansage: ["lauf"], gang: "lauf", schritte: 12 } satisfies Schritt] : []),
    {
      text: laufschritt
        ? uebersetzbar("Hörzeichen aus dem Laufen geben, mindestens 30 Schritte weiterlaufen.")
        : darfStehen
          ? uebersetzbar("Hörzeichen geben (kurz stehen bleiben ist erlaubt), dann mindestens 30 Schritte weitergehen.")
          : uebersetzbar("Hörzeichen aus der Bewegung geben, mindestens 30 Schritte weitergehen."),
      ansage: ["hz"],
      gang: laufschritt ? "lauf" : "normal",
      schritte: 32,
      hundBleibt: true,
    },
    { text: uebersetzbar("Zum Hund umdrehen und warten."), ansage: ["umdrehen"], sekunden: 4 },
    heranrufen(vorsitz),
    endeVorsitz(vorsitz),
  ],
});

const steh = (katalog: string[], abrufen: boolean): LaufUebung => ({
  id: "steh",
  titel: uebersetzbar("Steh aus der Bewegung"),
  katalog,
  schritte: [
    grund("u-anhalten"),
    abrufen ? { text: uebersetzbar("Anlaufen: 10 bis 15 Schritte Laufschritt."), richter: ["beginn"], ansage: ["lauf"], gang: "lauf", schritte: 12 } : anlauf,
    {
      text: abrufen
        ? uebersetzbar("Hörzeichen aus dem Laufen geben, mindestens 30 Schritte weiterlaufen.")
        : uebersetzbar("Hörzeichen aus der Bewegung geben, ohne langsamer zu werden. Mindestens 15 Schritte weitergehen."),
      ansage: ["hz"],
      gang: abrufen ? "lauf" : "normal",
      schritte: abrufen ? 32 : 16,
      hundBleibt: true,
    },
    { text: uebersetzbar("Zum Hund umdrehen und warten."), ansage: ["umdrehen"], sekunden: 4 },
    ...(abrufen
      ? [heranrufen(true), endeVorsitz(true)]
      : [
          { text: uebersetzbar("Auf Anweisung zurück zum Hund und rechts neben ihn stellen."), richter: ["zum-hund"], wende: "kehrt", gang: "normal", schritte: 16 } satisfies Schritt,
          { text: uebersetzbar("Mit einem Hörzeichen in die Grundstellung. Etwa 3 Sekunden warten, dann kurz loben."), ansage: ["grund"], sekunden: 5 } satisfies Schritt,
        ]),
  ],
});

const bringen = (id: string, titel: string, katalog: string[], clip: Clip, start: string, holz: string, vorsitz: boolean): LaufUebung => ({
  id,
  titel,
  katalog,
  schritte: [
    { ...grund(clip, start), sekunden: 12 },
    { text: holz, richter: ["beginn"], ansage: ["werfen"], sekunden: 6 },
    {
      text:
        id === "bringen"
          ? uebersetzbar("Hörzeichen erst geben, wenn das Holz ruhig liegt. Der Hund bringt es.")
          : uebersetzbar("Liegt das Holz ruhig, gibst du das Hörzeichen zum Springen. Während er springt, gibst du das zum Bringen."),
      ansage: ["hz"],
      sekunden: 11,
    },
    {
      text: vorsitz
        ? uebersetzbar("Er setzt sich gerade vor dich. Nach etwa 3 Sekunden das Holz abnehmen.")
        : uebersetzbar("Nach etwa 3 Sekunden das Holz abnehmen."),
      ansage: ["abnehmen"],
      sekunden: 4,
    },
    endeVorsitz(vorsitz),
  ],
});

const eben = (holz: string, vorsitz: boolean) =>
  bringen("bringen", uebersetzbar("Bringen auf ebener Erde"), ["Bringen auf ebener Erde"], "u-holz", uebersetzbar("Holz nehmen, dann Grundstellung."), holz, vorsitz);

const HUERDE = ["Freisprünge / Bringen über eine 1 Meter hohe Hürde"];
const WAND = ["Klettersprung / Bringen über die Schrägwand", "Bringen über die Schrägwand"];

const huerdeBringen = bringen(
  "huerde",
  uebersetzbar("Bringen über die Hürde"),
  HUERDE,
  "u-huerde",
  uebersetzbar("Grundstellung, mindestens 4 Meter vor der Hürde."),
  uebersetzbar("Holz (650 Gramm) über die Hürde werfen, ruhig stehen."),
  true,
);

const wandBringen = (holz: string, vorsitz: boolean) =>
  bringen("wand", uebersetzbar("Bringen über die Schrägwand"), WAND, "u-wand", uebersetzbar("Grundstellung, mindestens 4 Meter vor der Schrägwand."), holz, vorsitz);

/** Sprünge ohne Holz: Der Hund bleibt sitzen, die Hundeführer:in geht auf die andere Seite und ruft. */
const sprung = (id: string, titel: string, katalog: string[], clip: Clip, start: string, wege: string[]): LaufUebung => ({
  id,
  titel,
  katalog,
  schritte: [
    { ...grund(clip, start), sekunden: 12 },
    // Mehrere Sprünge sind eine Übung: Den zweiten sagt niemand an, und gelobt wird erst ganz am Ende (S. 45, 50).
    ...wege.flatMap((text, i): Schritt[] => [
      { text, ...(i === 0 ? { richter: ["beginn"] } : { wende: "kehrt" }), ansage: ["seite-wechseln"], gang: "normal", schritte: 14, hundBleibt: true },
      { text: uebersetzbar("Zum Hund umdrehen und warten."), ansage: ["umdrehen"], sekunden: 3 },
      {
        text: uebersetzbar("Auf Anweisung rufst du ihn mit zwei Hörzeichen, eins für den Sprung und eins fürs Kommen. Er setzt sich gerade vor dich."),
        richter: ["rufen"],
        sekunden: 8,
      },
      i < wege.length - 1
        ? { text: uebersetzbar("Nach etwa 3 Sekunden holst du ihn mit einem Hörzeichen in die Grundstellung. Noch nicht loben, etwa 3 Sekunden später kommt der zweite Sprung."), ansage: ["grund"], sekunden: 5 }
        : endeVorsitz(true),
    ]),
  ],
});

const huerdeSprung = sprung(
  "huerde",
  uebersetzbar("Zwei Sprünge über die Hürde"),
  HUERDE,
  "u-huerde",
  uebersetzbar("Grundstellung, mindestens 4 Meter vor der Hürde."),
  [
    uebersetzbar("Den Hund sitzen lassen und auf die andere Seite gehen, mindestens 5 Meter hinter die Hürde."),
    uebersetzbar("Dasselbe in die andere Richtung: Hund sitzen lassen, wieder hinüber."),
  ],
);

const wandSprung = sprung(
  "wand",
  uebersetzbar("Klettersprung über die Schrägwand"),
  WAND,
  "u-wand",
  uebersetzbar("Grundstellung, mindestens 4 Meter vor der Schrägwand."),
  [uebersetzbar("Den Hund sitzen lassen und auf die andere Seite gehen, mindestens 4 Meter hinter die Schrägwand.")],
);

const voraus: LaufUebung = {
  id: "voraus",
  titel: uebersetzbar("Voraussenden mit Hinlegen"),
  katalog: ["Voraussenden mit Hinlegen"],
  schritte: [
    grund("u-schicken"),
    anlauf,
    { text: uebersetzbar("Den Hund einmal schicken, Arm hoch, stehen bleiben. Er läuft mindestens 30 Schritte voraus."), ansage: ["schicken"], sekunden: 6 },
    { text: uebersetzbar("Auf Anweisung das Hörzeichen zum Hinlegen geben."), richter: ["hz"], sekunden: 5 },
    { text: uebersetzbar("Auf Anweisung zum Hund gehen, rechts neben ihn stellen."), richter: ["zum-hund"], gang: "normal", schritte: 32 },
    { text: uebersetzbar("Nach etwa 3 Sekunden auf Anweisung in die Grundstellung. Dann kurz loben."), richter: ["grund"], sekunden: 5 },
  ],
};

// ---- Programme ----

const SITZ = ["Sitz aus der Bewegung", "Absitzen aus der Bewegung", "Sitzübung"];
const ABLEGEN = ["Ablegen in Verbindung mit Herankommen", "Ablegen aus der Bewegung"];
const STEH = ["Steh aus der Bewegung", "Steh aus dem Schritt"];
const LEINE = uebersetzbar("Leinenführigkeit");
const FREI = uebersetzbar("Freifolge");

export const LAUFPROGRAMME: Laufprogramm[] = [
  {
    slug: "bh",
    titel: "BH/VT",
    beschreibung: uebersetzbar("Begleithundeprüfung, Teil A auf dem Übungsplatz"),
    uebungen: [
      kurz("leine", LEINE, FUSSARBEIT, "u-leine", [
        { text: uebersetzbar("Auf Anweisung in die Gruppe gehen."), richter: ["gruppe"], gang: "normal", schritte: 10 },
        ...GRUPPE.slice(0, 3),
        { text: uebersetzbar("Auf Anweisung zurück zum Ausgangspunkt."), richter: ["gruppe-raus"], gang: "normal", schritte: 20, heim: true },
        ende,
        ABLEINEN,
      ]),
      sitz(SITZ, true),
      ablegen(ABLEGEN, true, true),
    ],
    ablage: uebersetzbar("Etwa 10 Meter entfernt, seitlich zum Hund."),
  },
  {
    slug: "ibgh-1",
    titel: "IBGH 1",
    beschreibung: uebersetzbar("Internationale Begleithundeprüfung, Stufe 1"),
    uebungen: [
      mit(lang("leine", LEINE, FUSSARBEIT, "u-leine"), ABLEINEN),
      kurz("frei", FREI, ["Freifolge"], "u-frei", []),
      sitz(SITZ, true),
      ablegen(ABLEGEN, true, false),
    ],
    ablage: uebersetzbar("Mindestens 10 Meter entfernt, seitlich zum Hund."),
  },
  {
    slug: "ibgh-2",
    titel: "IBGH 2",
    beschreibung: uebersetzbar("Internationale Begleithundeprüfung, Stufe 2"),
    uebungen: [
      kurz("leine", LEINE, FUSSARBEIT, "u-leine", [ABLEINEN]),
      lang("frei", FREI, ["Freifolge"], "u-frei"),
      sitz(SITZ, false),
      ablegen(ABLEGEN, false, false),
      eben(uebersetzbar("Holz werfen, dann ruhig stehen."), false),
      voraus,
    ],
    ablage: uebersetzbar("Mindestens 20 Meter entfernt in Sicht, mit dem Rücken zum Hund."),
  },
  {
    slug: "ibgh-3",
    titel: "IBGH 3",
    beschreibung: uebersetzbar("Internationale Begleithundeprüfung, Stufe 3. In der Prüfung wird die Reihenfolge der Übungen 2 bis 6 ausgelost, das Voraussenden kommt zum Schluss."),
    uebungen: [
      lang("frei", FREI, ["Freifolge"], "u-frei"),
      sitz(SITZ, false),
      ablegen(ABLEGEN, false, false),
      steh(STEH, false),
      eben(uebersetzbar("Holz werfen, dann ruhig stehen."), false),
      wandBringen(uebersetzbar("Holz über die Schrägwand (140 cm) werfen, ruhig stehen."), false),
      voraus,
    ],
    ablage: uebersetzbar("Mindestens 30 Meter entfernt, außer Sicht des Hundes."),
  },
  {
    slug: "igp-1",
    titel: "IGP 1",
    beschreibung: uebersetzbar("Unterordnung der Gebrauchshundeprüfung, Stufe 1 (auch UPr 1)"),
    uebungen: [
      lang("frei", FREI, ["Freifolge"], "u-frei", GERADEAUS_SCHUSS),
      sitz(SITZ, true),
      ablegen(ABLEGEN, true, true),
      eben(uebersetzbar("Holz (650 Gramm) werfen, dann ruhig stehen."), true),
      huerdeSprung,
      wandSprung,
      voraus,
    ],
    ablage: uebersetzbar("Mindestens 10 Meter entfernt, seitlich zum Hund."),
  },
  {
    slug: "igp-2",
    titel: "IGP 2",
    beschreibung: uebersetzbar("Unterordnung der Gebrauchshundeprüfung, Stufe 2 (auch UPr 2)"),
    uebungen: [
      lang("frei", FREI, ["Freifolge", "Freifolge mit Leine"], "u-frei", GERADEAUS_SCHUSS),
      sitz(SITZ, false),
      ablegen(ABLEGEN, false, true),
      steh(STEH, false),
      eben(uebersetzbar("Holz (1000 Gramm) werfen, dann ruhig stehen."), true),
      huerdeBringen,
      wandSprung,
      voraus,
    ],
    ablage: uebersetzbar("Mindestens 20 Meter entfernt in Sicht, mit dem Rücken zum Hund."),
  },
  {
    slug: "igp-3",
    titel: "IGP 3",
    beschreibung: uebersetzbar("Unterordnung der Gebrauchshundeprüfung, Stufe 3 (auch UPr 3)"),
    uebungen: [
      lang("frei", FREI, ["Freifolge"], "u-frei", GERADEAUS_SCHUSS),
      sitz(SITZ, false),
      ablegen(ABLEGEN, false, true, true),
      steh(STEH, true),
      eben(uebersetzbar("Holz (2000 Gramm) werfen, dann ruhig stehen."), true),
      huerdeBringen,
      wandBringen(uebersetzbar("Holz (650 Gramm) über die Schrägwand werfen, ruhig stehen."), true),
      voraus,
    ],
    ablage: uebersetzbar("Mindestens 30 Meter entfernt, außer Sicht des Hundes."),
  },
];

/** Freie Übungen neben den Prüfungen: gleiche Seite, gleicher Player. */
export const FREIE_UEBUNGEN = [
  {
    slug: "ueberraschung",
    titel: uebersetzbar("Überraschungs-Fußarbeit"),
    beschreibung: uebersetzbar("Wendungen, Tempo und Halt in zufälliger Folge. Gut für Obedience und gegen auswendig gelernte Muster."),
  },
  {
    slug: "ablage",
    titel: uebersetzbar("Ablage auf Zeit"),
    beschreibung: uebersetzbar("Ein bis zehn Minuten mit großer Uhr, auf Wunsch mit kleinen Ablenkungen."),
  },
] as const;

export const LAUFSCHEMA_SLUGS = [...LAUFPROGRAMME.map((p) => p.slug), ...FREIE_UEBUNGEN.map((f) => f.slug)];

// ---- Überraschungs-Fußarbeit ----

const ZUFALL: Record<string, Schritt> = {
  normal: { text: uebersetzbar("Normalschritt."), ansage: ["normal"], gang: "normal" },
  lauf: { text: uebersetzbar("Laufschritt."), ansage: ["lauf"], gang: "lauf" },
  langsam: { text: uebersetzbar("Langsamer Schritt."), ansage: ["langsam"], gang: "langsam" },
  kehrt: { text: uebersetzbar("Kehrtwendung."), ansage: ["kehrt"], wende: "kehrt", gang: "normal" },
  rechts: { text: uebersetzbar("Rechtswendung."), ansage: ["rechts"], wende: "rechts", gang: "normal" },
  links: { text: uebersetzbar("Linkswendung."), ansage: ["links"], wende: "links", gang: "normal" },
};

/**
 * Fußarbeit in zufälliger Folge, wie sie eine Ringsteward:in ansagt (Obedience) - gegen auswendig gelernte Muster.
 * Bleibt auf einem Feld von etwa 40 x 40 Schritten: Führt der Weg hinaus, kommt eine Kehrtwendung.
 */
export function ueberraschung(minuten: number, zufall: () => number): LaufUebung {
  const schritte: Schritt[] = [
    grund("stelle"),
    { text: uebersetzbar("Losgehen im Normalschritt."), ansage: ["los"], gang: "normal", schritte: 12 },
  ];
  let sekunden = 12 / TAKT.normal;
  let vorher = "normal";
  let ort = verschiebe({ x: 0, y: 0, winkel: 0 }, 12);
  while (sekunden < minuten * 60) {
    const anzahl = 8 + Math.floor(zufall() * 8);
    const drin = (o: Ort) => Math.abs(o.x) <= 20 && Math.abs(o.y) <= 20;
    // Nach einem anderen Tempo erst wieder Normalschritt, sonst wird gewendet, während der Hund noch rennt.
    const auswahl =
      vorher === "lauf" || vorher === "langsam"
        ? ["normal"]
        : ["lauf", "langsam", "kehrt", "rechts", "links", "halt"].filter((k) => {
            if (k === vorher) return false;
            const wende = ZUFALL[k]?.wende;
            return drin(verschiebe(wende ? drehe(ort, wende) : ort, anzahl));
          });
    const wahl = auswahl[Math.floor(zufall() * auswahl.length)] ?? "kehrt";
    if (wahl === "halt") {
      schritte.push({ text: HALT, ansage: ["halt"], sekunden: 4 }, { text: uebersetzbar("Weiter geradeaus."), ansage: ["weiter"], gang: "normal", schritte: anzahl });
      sekunden += 4;
    } else schritte.push({ ...ZUFALL[wahl], schritte: anzahl });
    const letzter = schritte[schritte.length - 1];
    if (letzter.wende) ort = drehe(ort, letzter.wende);
    ort = verschiebe(ort, anzahl);
    sekunden += anzahl / TAKT[letzter.gang ?? "normal"];
    vorher = wahl;
  }
  schritte.push({ text: HALT, ansage: ["halt"], sekunden: 4 });
  return { id: "ueberraschung", titel: uebersetzbar("Überraschungs-Fußarbeit"), katalog: ["Fußarbeit", "Freifolge"], schritte };
}

// ---- Ablage ----

export const ABLAGE_MINUTEN = [1, 2, 3, 5, 8, 10] as const;

const ABLENKUNGEN: Schritt[] = [
  { text: uebersetzbar("Ablenkung: fünf Schritte zur Seite gehen."), ansage: ["abl-seite"] },
  { text: uebersetzbar("Ablenkung: zweimal in die Hände klatschen."), ansage: ["abl-klatschen"] },
  { text: uebersetzbar("Ablenkung: ein paar Schritte auf der Stelle laufen."), ansage: ["abl-stelle"] },
  { text: uebersetzbar("Ablenkung: dem Hund den Rücken zudrehen."), ansage: ["abl-ruecken"] },
  { text: uebersetzbar("Ablenkung: kurz in die Hocke gehen."), ansage: ["abl-hocke"] },
];

/** Zu dieser Katalog-Übung passt die Ablage auf Zeit, egal in welcher Prüfung. */
export const ABLAGE_UEBUNG = "Ablegen unter Ablenkung";

export type AblageStufe = {
  minuten: number;
  abstand: 5 | 10 | 20 | 30;
  ablenkung: "keine" | "kleine" | "team";
  sicht: boolean;
};

const stufe = (minuten: number, abstand: AblageStufe["abstand"], ablenkung: AblageStufe["ablenkung"] = "keine", sicht = true): AblageStufe => ({ minuten, abstand, ablenkung, sicht });

/** Von leicht nach schwer; von Stufe zu Stufe ändert sich genau eine Sache. */
export const ABLAGE_STUFEN: readonly AblageStufe[] = [
  stufe(1, 5),
  stufe(1, 10),
  stufe(3, 10),
  stufe(3, 20),
  stufe(3, 20, "kleine"),
  stufe(5, 20, "kleine"),
  stufe(5, 30, "kleine"),
  stufe(5, 30, "team"),
  stufe(5, 30, "team", false),
  stufe(10, 30, "team", false),
];

/** Was auf Stufe `nr` (ab 1) gegenüber der davor neu ist. */
export function ablageNeu(nr: number): keyof AblageStufe | null {
  const vorher = ABLAGE_STUFEN[nr - 2];
  if (!vorher) return null;
  const jetzt = ABLAGE_STUFEN[nr - 1];
  return (Object.keys(jetzt) as (keyof AblageStufe)[]).find((k) => jetzt[k] !== vorher[k]) ?? null;
}

/** Blieb der Hund liegen, geht es eine Stufe weiter, sonst eine zurück. */
export const naechsteStufe = (nr: number, blieb: boolean) => Math.min(ABLAGE_STUFEN.length, Math.max(1, nr + (blieb ? 1 : -1)));

// shortcut: eine Stufe je Gerät statt je Hund - wer zwei Hunde übt, stellt um; je Hund, sobald das jemandem fehlt.
const STUFE_SCHLUESSEL = "dogity-ablage-stufe";

export function leseStufe(): number {
  try {
    const nr = Number(window.localStorage.getItem(STUFE_SCHLUESSEL));
    return Number.isInteger(nr) && nr >= 1 && nr <= ABLAGE_STUFEN.length ? nr : 1;
  } catch {
    return 1;
  }
}

export function merkeStufe(nr: number): void {
  try {
    window.localStorage.setItem(STUFE_SCHLUESSEL, String(nr));
  } catch {
    // Ohne Speicher gilt die Stufe nur, solange die Seite offen ist.
  }
}

const WEGGEHEN: Record<AblageStufe["abstand"], string> = {
  5: uebersetzbar("Hund ablegen und 5 Meter weggehen."),
  10: uebersetzbar("Hund ablegen und 10 Meter weggehen."),
  20: uebersetzbar("Hund ablegen und 20 Meter weggehen."),
  30: uebersetzbar("Hund ablegen und 30 Meter weggehen."),
};
/** Außer Sicht wird erst bei 30 Metern geübt (laufschema.test.ts hält das fest). */
const AUSSER_SICHT = uebersetzbar("Hund ablegen, 30 Meter weggehen und dich außer Sicht stellen.");

/** Die Ablage auf Zeit: jede Minute eine Zeitansage, auf Wunsch dazwischen eine kleine Ablenkung. */
export function ablageAufZeit(minuten: number, ablenkung: boolean, zufall: () => number, ort?: Pick<AblageStufe, "abstand" | "sicht">): LaufUebung {
  const los = !ort ? uebersetzbar("Hund ablegen und auf Abstand gehen.") : ort.sicht ? WEGGEHEN[ort.abstand] : AUSSER_SICHT;
  // Etwa eine Sekunde je Meter, damit die Zeit nicht schon unterwegs läuft.
  const schritte: Schritt[] = [{ text: los, ansage: ["ablage"], sekunden: Math.max(12, ort?.abstand ?? 0), hundBleibt: true }];
  let letzte = 0;
  // Halbe Minuten: volle Minuten werden angesagt, die letzte halbe auch, Ablenkungen kommen dazwischen.
  for (let halbe = 0; halbe < minuten * 2; halbe++) {
    const zuletzt = halbe === minuten * 2 - 1;
    const zeit: Clip[] = zuletzt ? ["noch30"] : halbe > 0 && halbe % 2 === 0 ? [`m${halbe / 2}` as Clip] : [];
    let extra: Schritt | undefined;
    if (ablenkung && halbe % 2 === 1 && !zuletzt) {
      letzte = (letzte + 1 + Math.floor(zufall() * (ABLENKUNGEN.length - 1))) % ABLENKUNGEN.length;
      extra = ABLENKUNGEN[letzte];
    }
    schritte.push({ text: extra?.text ?? uebersetzbar("Der Hund liegt ruhig. Du bleibst auf Abstand."), ansage: [...zeit, ...(extra?.ansage ?? [])], sekunden: 30 });
  }
  schritte.push(
    { text: uebersetzbar("Ruhig zurück zum Hund und neben ihn stellen."), richter: ["zum-hund"], sekunden: 12 },
    { text: uebersetzbar("Erst jetzt auflösen und loben."), ansage: ["neben"], sekunden: 4 },
  );
  return { id: "ablage", titel: uebersetzbar("Ablage auf Zeit"), katalog: [ABLAGE_UEBUNG], schritte };
}

/** Zufallsfolge aus einem Startwert (mulberry32): Server und Browser müssen beim ersten Rendern dasselbe ziehen. */
export function zufallAus(samen: number): () => number {
  let a = samen;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Das Laufschema zu einer Prüfungsordnung des Katalogs; UPr und GPr zeigen dieselbe Unterordnung wie IGP. */
export function laufschemaZu(ordnung: string | null | undefined): Laufprogramm | undefined {
  const kurzname = (ordnung ?? "").replace(/^FCI-/, "").replace(/\s+/g, "");
  const slug = kurzname === "BH" ? "bh" : /^IBGH[123]$/.test(kurzname) ? `ibgh-${kurzname[4]}` : /^(IGP|UPr|GPr)[123]$/.test(kurzname) ? `igp-${kurzname[3]}` : null;
  return LAUFPROGRAMME.find((p) => p.slug === slug);
}

/** Die Übung im Katalog des Hundes: der erste Name aus `katalog`, den es dort gibt. */
export function passendeUebung<U extends { name: string }>(uebung: LaufUebung, katalog: readonly U[]): U | undefined {
  for (const name of uebung.katalog) {
    const treffer = katalog.find((k) => k.name === name);
    if (treffer) return treffer;
  }
}

/** Eine Katalog-Übung als Laufschema: aus der ersten der genannten Prüfungen, die sie enthält. */
export function uebungImLaufschema(name: string, pruefungen: readonly (string | null)[]): LaufUebung | undefined {
  return pruefungen.flatMap((p) => laufschemaZu(p)?.uebungen ?? []).find((u) => u.katalog.includes(name));
}

// ---- Zeitplan ----

/** Schritte je Sekunde bei "normal". Eigene Annahme für Menschen mittlerer Größe, deshalb einstellbar. */
export const TAKT: Record<Gangart, number> = { normal: 112 / 60, lauf: 160 / 60, langsam: 70 / 60 };

export const TEMPO = { ruhig: 0.88, normal: 1, zuegig: 1.12 } as const;
export type Tempo = keyof typeof TEMPO;
export type Modus = "ansage" | "pruefung";

export type Marke = { uebung: number; schritt: number; ab: number; bis: number };
export type Ablauf = { marken: Marke[]; clips: { clip: Clip; ab: number }[]; takte: number[]; dauer: number };

const LUFT = 0.25;

/**
 * Legt fest, was wann zu hören ist. Beim Gehen kommt die Ansage so, dass sie mit dem letzten Schritt davor endet -
 * wie bei einer Ringsteward:in. Aus dem Stand beginnt der Schritt erst nach der Ansage.
 */
export function baueAblauf(uebungen: readonly LaufUebung[], modus: Modus, tempo: Tempo, laenge: (clip: Clip) => number): Ablauf {
  const marken: Marke[] = [];
  const clips: Ablauf["clips"] = [];
  const takte: number[] = [];
  let t = 1;
  let geht = false;
  const sage = (liste: readonly Clip[], ab: number) => {
    for (const clip of liste) {
      clips.push({ clip, ab });
      ab += laenge(clip) + LUFT;
    }
  };
  uebungen.forEach((uebung, u) =>
    uebung.schritte.forEach((s, i) => {
      const gesagt = [...(s.richter ?? []), ...(modus === "ansage" ? (s.ansage ?? []) : [])];
      const redezeit = gesagt.reduce((summe, clip) => summe + laenge(clip) + LUFT, 0);
      const ab = t;
      const letzter = clips[clips.length - 1];
      sage(gesagt, geht ? Math.max(letzter ? letzter.ab + laenge(letzter.clip) + LUFT : 0, t - redezeit) : t);
      if (s.gang) {
        if (!geht) t += redezeit;
        const abstand = 1 / (TAKT[s.gang] * TEMPO[tempo]);
        for (let n = 0; n < (s.schritte ?? 0); n++) takte.push(t + n * abstand);
        t += (s.schritte ?? 0) * abstand;
      } else t += Math.max(s.sekunden ?? 0, geht ? 0 : redezeit);
      marken.push({ uebung: u, schritt: i, ab, bis: t });
      geht = !!s.gang;
    }),
  );
  sage(["ende"], t);
  return { marken, clips, takte, dauer: t + laenge("ende") + 1 };
}

export function markeBei(ablauf: Ablauf, sekunde: number): Marke {
  return ablauf.marken.find((m) => sekunde < m.bis) ?? ablauf.marken[ablauf.marken.length - 1];
}

/** Aus dem Kopf: Was noch kommt und nicht aufgedeckt wurde, bleibt verdeckt. */
export const istVerdeckt = (schritt: number, aktuell: number, aufgedeckt: ReadonlySet<number>) => schritt > aktuell && !aufgedeckt.has(schritt);

// ---- Weg ----

type Ort = { x: number; y: number; winkel: number };
const bogen = (grad: number) => (grad * Math.PI) / 180;
/** Winkel 0 = nach oben, im Uhrzeigersinn. */
const verschiebe = (o: Ort, n: number): Ort => ({ ...o, x: o.x + Math.sin(bogen(o.winkel)) * n, y: o.y - Math.cos(bogen(o.winkel)) * n });
const drehe = (o: Ort, wende: NonNullable<Schritt["wende"]>): Ort => ({ ...o, winkel: o.winkel + { kehrt: -180, rechts: 90, links: -90 }[wende] });

export type Punkt = [number, number];
export type Wegstueck = { punkte: Punkt[]; gang: Gangart | null; personen?: Punkt[]; hund?: Punkt };

const GLEICH: Record<Gangart, number> = { normal: 1, lauf: 1, langsam: 1 };

/**
 * Der Weg einer Übung zum Zeichnen: je Schritt ein Stück, Einheit = ein Schritt. Stehen ist ein einzelner Punkt.
 * `weite` = Länge eines Schritts je Gangart im Verhältnis zum Normalschritt; gezeichnet sind alle gleich lang.
 */
export function wegVon(uebung: LaufUebung, weite: Record<Gangart, number> = GLEICH): Wegstueck[] {
  // Los geht es nach rechts: Die langen Geraden passen so auf ein hochkant gehaltenes Handy.
  let ort: Ort = { x: 0, y: 0, winkel: 90 };
  return uebung.schritte.map((s) => {
    const punkte: Punkt[] = [[ort.x, ort.y]];
    const hund: Punkt | undefined = s.hundBleibt ? [ort.x, ort.y] : undefined;
    if (!s.gang) return { punkte, gang: null, hund };
    const n = (s.schritte ?? 0) * weite[s.gang];
    let personen: Punkt[] | undefined;
    if (s.um) {
      // Halber Kreis: Umfang = Schrittzahl.
      const seite = s.um === "links" ? -1 : 1;
      const radius = n / Math.PI;
      const mitte = verschiebe({ ...ort, winkel: ort.winkel + 90 * seite }, radius);
      // Die Gruppe hat mindestens vier Personen: zwei, um die es herumgeht, und zwei daneben.
      const daneben = verschiebe({ ...mitte, winkel: ort.winkel }, -6);
      personen = [[mitte.x, mitte.y], [daneben.x, daneben.y]];
      for (let k = 1; k <= 8; k++) {
        const p = verschiebe({ ...mitte, winkel: ort.winkel - 90 * seite + (180 / 8) * k * seite }, radius);
        punkte.push([p.x, p.y]);
      }
      const letzter = punkte[punkte.length - 1];
      ort = { x: letzter[0], y: letzter[1], winkel: ort.winkel + 180 * seite };
    } else if (s.heim) {
      ort = { ...ort, x: 0, y: 3 };
      punkte.push([ort.x, ort.y]);
    } else {
      if (s.wende === "kehrt") {
        // Kleiner Bogen nach links, damit Hin- und Rückweg nebeneinander liegen.
        const mitte = verschiebe({ ...ort, winkel: ort.winkel - 90 }, 2);
        for (let k = 1; k <= 6; k++) {
          const p = verschiebe({ ...mitte, winkel: ort.winkel + 90 - 30 * k }, 2);
          punkte.push([p.x, p.y]);
        }
        const letzter = punkte[punkte.length - 1];
        ort = { x: letzter[0], y: letzter[1], winkel: ort.winkel - 180 };
      } else if (s.wende) ort = drehe(ort, s.wende);
      ort = verschiebe(ort, n);
      punkte.push([ort.x, ort.y]);
    }
    return { punkte, gang: s.gang, personen, hund };
  });
}

/** Punkt auf einem Wegstück bei Anteil 0..1, nach Länge. */
export function punktAuf(punkte: readonly Punkt[], anteil: number): Punkt {
  const laengen = punkte.slice(1).map((p, i) => Math.hypot(p[0] - punkte[i][0], p[1] - punkte[i][1]));
  let rest = Math.min(1, Math.max(0, anteil)) * laengen.reduce((a, b) => a + b, 0);
  for (let i = 0; i < laengen.length; i++) {
    if (rest <= laengen[i] && laengen[i] > 0) {
      const f = rest / laengen[i];
      return [punkte[i][0] + (punkte[i + 1][0] - punkte[i][0]) * f, punkte[i][1] + (punkte[i + 1][1] - punkte[i][1]) * f];
    }
    rest -= laengen[i];
  }
  return punkte[punkte.length - 1];
}
