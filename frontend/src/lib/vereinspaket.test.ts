import { describe, expect, it } from "vitest";
import {
  PaketStatus,
  bezahltBisPlusEinJahr,
  laeuftBald,
  paketText,
  paketZahlen,
  paketZusammenfassung,
  rechnungslisteAlsCsv,
  testzeitEnde,
  type Vereinspaket,
} from "./vereinspaket";

const t = (text: string, werte?: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(werte?.[k] ?? `{${k}}`));

const paket = (status: number, giltBis: string | null, rest: Partial<Vereinspaket> = {}): Vereinspaket => ({
  clubId: "1", clubName: "Verein", status, giltBis, testBis: null, bezahltBis: null,
  rechnungsname: null, rechnungsanschrift: null, rechnungsEmail: null, notiz: null, ...rest,
});

describe("Vereinspaket", () => {
  it("beschreibt jeden Stand in einem Satz", () => {
    expect(paketText(t, { status: PaketStatus.Test, giltBis: "2027-03-31" })).toBe("Test bis 31.03.2027");
    expect(paketText(t, { status: PaketStatus.Bezahlt, giltBis: "2027-12-31" })).toBe("Bezahlt bis 31.12.2027");
    expect(paketText(t, { status: PaketStatus.Abgelaufen, giltBis: "2026-12-31" })).toBe("Abgelaufen seit 01.01.2027");
    expect(paketText(t, { status: PaketStatus.Keins, giltBis: null })).toBe("Kein Paket");
  });

  it("zählt bald auslaufende nur unter den noch geltenden", () => {
    const heute = "2026-12-16";
    expect(laeuftBald(paket(PaketStatus.Test, "2027-01-15"), heute)).toBe(true); // genau 30 Tage
    expect(laeuftBald(paket(PaketStatus.Test, "2027-01-16"), heute)).toBe(false);
    expect(laeuftBald(paket(PaketStatus.Abgelaufen, "2026-12-01"), heute)).toBe(false);
    expect(laeuftBald(paket(PaketStatus.Keins, null), heute)).toBe(false);
    const z = paketZahlen([paket(PaketStatus.Bezahlt, "2027-12-31"), paket(PaketStatus.Test, "2026-12-20"), paket(PaketStatus.Keins, null)], heute);
    expect(z).toEqual({ bezahlt: 1, test: 1, bald: 1 });
    expect(paketZusammenfassung(t, z)).toBe("1 mit Paket · 1 in Testzeit · 1 laufen in 30 Tagen aus");
  });

  it("rechnet Testzeit und +1 Jahr", () => {
    expect(testzeitEnde("2026-12-16")).toBe("2027-03-16");
    expect(testzeitEnde("2026-11-30")).toBe("2027-02-28");
    expect(bezahltBisPlusEinJahr(null, "2026-12-16")).toBe("2027-12-16");
    expect(bezahltBisPlusEinJahr("2026-01-01", "2026-12-16")).toBe("2027-12-16"); // abgelaufen: ab heute
    expect(bezahltBisPlusEinJahr("2027-02-01", "2026-12-16")).toBe("2028-02-01"); // frühe Verlängerung verschenkt nichts
  });

  it("schreibt die Rechnungsliste nur für Test und Bezahlt, mit BOM und Semikolon", () => {
    const csv = rechnungslisteAlsCsv(t, [
      paket(PaketStatus.Bezahlt, "2027-12-31", { clubName: "A", rechnungsanschrift: "Weg 1\n12345 Ort", rechnungsEmail: "k@a.de" }),
      paket(PaketStatus.Abgelaufen, "2026-01-01", { clubName: "B" }),
      paket(PaketStatus.Keins, null, { clubName: "C" }),
    ]);
    expect(csv.startsWith("﻿Verein;Status;Gilt bis;Rechnungsname;Anschrift;E-Mail\r\n")).toBe(true);
    expect(csv).toContain('A;Bezahlt;31.12.2027;;"Weg 1\n12345 Ort";k@a.de');
    expect(csv).not.toContain("B;");
    expect(csv).not.toContain("C;");
  });
});
