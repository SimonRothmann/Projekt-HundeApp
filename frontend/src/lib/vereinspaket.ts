import { csvFeld } from "@/lib/arbeitseinsaetze";
import { heuteIso, plusMonate, plusTage, tageBis } from "@/lib/kalendertag";
import { datumKurz } from "@/lib/pruefung";
import type { Sprache } from "@/lib/i18n/sprachen";

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

/**
 * Vereinspaket (Vorschau Vereinsleben): nur eine Auskunft über den Stand eines Vereins, gesperrt wird nichts.
 * Die API überträgt Aufzählungen numerisch (siehe PaketStatus im Backend).
 */
export const PaketStatus = { Keins: 0, Test: 1, Bezahlt: 2, Abgelaufen: 3 } as const;

/** Wie viele Tage vor dem Ende ein Paket als "läuft bald aus" gilt (wie die erste Erinnerung an den Betreiber). */
export const BALD_TAGE = 30;

export type Vereinspaket = {
  clubId: string;
  clubName: string;
  status: number;
  /** Das spätere der beiden Daten; bei "Abgelaufen" der letzte Tag, an dem es galt. */
  giltBis: string | null;
  testBis: string | null;
  bezahltBis: string | null;
  rechnungsname: string | null;
  rechnungsanschrift: string | null;
  rechnungsEmail: string | null;
  notiz: string | null;
};

/** Was die Verwaltung des Vereins sieht: nur der Stand. */
export type VereinspaketKurz = { status: number; giltBis: string | null };

/** "Test bis 31.03.2027" / "Bezahlt bis ..." / "Abgelaufen seit ..." / "Kein Paket". */
export function paketText(t: Uebersetzer, p: VereinspaketKurz, sprache: Sprache = "de"): string {
  if (p.giltBis === null) return t("Kein Paket");
  if (p.status === PaketStatus.Bezahlt) return t("Bezahlt bis {datum}", { datum: datumKurz(p.giltBis, sprache) });
  if (p.status === PaketStatus.Test) return t("Test bis {datum}", { datum: datumKurz(p.giltBis, sprache) });
  if (p.status === PaketStatus.Abgelaufen) return t("Abgelaufen seit {datum}", { datum: datumKurz(plusTage(p.giltBis, 1), sprache) });
  return t("Kein Paket");
}

/** Farbklassen des Zustands nach DESIGN.md (Status-Tokens): bezahlt = Erfolg, Test = Warnung, abgelaufen = Fehler. */
export function paketFarbe(status: number): string {
  if (status === PaketStatus.Bezahlt) return "text-erfolg-text";
  if (status === PaketStatus.Test) return "text-warnung-text";
  if (status === PaketStatus.Abgelaufen) return "text-destructive";
  return "text-muted-foreground";
}

/** Gilt noch und endet in höchstens BALD_TAGE Tagen. */
export function laeuftBald(p: VereinspaketKurz, heute: string = heuteIso()): boolean {
  if (p.giltBis === null || (p.status !== PaketStatus.Test && p.status !== PaketStatus.Bezahlt)) return false;
  return tageBis(p.giltBis, heute) <= BALD_TAGE;
}

export type PaketZahlen = { bezahlt: number; test: number; bald: number };

export function paketZahlen(liste: readonly Vereinspaket[], heute: string = heuteIso()): PaketZahlen {
  return {
    bezahlt: liste.filter((p) => p.status === PaketStatus.Bezahlt).length,
    test: liste.filter((p) => p.status === PaketStatus.Test).length,
    bald: liste.filter((p) => laeuftBald(p, heute)).length,
  };
}

/** "2 mit Paket · 3 in Testzeit · 1 läuft in 30 Tagen aus" - ohne Plural-Gymnastik als feste Form. */
export function paketZusammenfassung(t: Uebersetzer, z: PaketZahlen): string {
  return t("{x} mit Paket · {y} in Testzeit · {z} laufen in {tage} Tagen aus", { x: z.bezahlt, y: z.test, z: z.bald, tage: BALD_TAGE });
}

/** Knopf "3 Monate Testzeit": der Tag, an dem die Testzeit endet. */
export function testzeitEnde(heute: string = heuteIso()): string {
  return plusMonate(heute, 3);
}

/** Knopf "+1 Jahr": ab dem späteren von heute und dem bisherigen Datum, damit eine frühe Verlängerung nichts verschenkt. */
export function bezahltBisPlusEinJahr(bezahltBis: string | null, heute: string = heuteIso()): string {
  const basis = bezahltBis !== null && tageBis(bezahltBis, heute) > 0 ? bezahltBis : heute;
  return plusMonate(basis, 12);
}

/**
 * Rechnungsliste als CSV: Vereine mit Testzeit oder bezahltem Paket (Semikolon, Byte-Order-Mark für Excel),
 * für die Rechnungen von Hand. Der Status steht in Worten, nicht als Zahl.
 */
export function rechnungslisteAlsCsv(t: Uebersetzer, liste: readonly Vereinspaket[], sprache: Sprache = "de"): string {
  const zeilen = [
    [t("Verein"), t("Status"), t("Gilt bis"), t("Rechnungsname"), t("Anschrift"), t("E-Mail")],
    ...liste
      .filter((p) => p.status === PaketStatus.Test || p.status === PaketStatus.Bezahlt)
      .map((p) => [
        p.clubName,
        p.status === PaketStatus.Bezahlt ? t("Bezahlt") : t("Test"),
        p.giltBis === null ? "" : datumKurz(p.giltBis, sprache),
        p.rechnungsname ?? "",
        p.rechnungsanschrift ?? "",
        p.rechnungsEmail ?? "",
      ]),
  ];
  return "﻿" + zeilen.map((z) => z.map(csvFeld).join(";")).join("\r\n") + "\r\n";
}

export const RECHNUNGSLISTE_DATEI = "vereinspaket-rechnungsliste.csv";
