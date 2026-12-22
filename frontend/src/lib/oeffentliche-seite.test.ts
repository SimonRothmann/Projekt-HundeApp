import { describe, expect, it } from "vitest";
import { einbettCode, istEinbettung, leseBereiche, leseFarbe, slugGueltig, slugVorschlag } from "./oeffentliche-seite";

describe("slugVorschlag", () => {
  it("macht aus Umlauten ae/oe/ue und trennt mit Bindestrich", () => {
    expect(slugVorschlag("Hundefreunde Köln e. V.")).toBe("hundefreunde-koeln-e-v");
  });
  it("liefert nichts, wenn keine gültige Adresse entsteht", () => {
    expect(slugVorschlag("Ö")).toBe("");
    expect(slugVorschlag("!!")).toBe("");
  });
  it("begrenzt auf 60 Zeichen und ergibt immer eine gültige Adresse", () => {
    const s = slugVorschlag("a".repeat(30) + " " + "b".repeat(50));
    expect(s.length).toBeLessThanOrEqual(60);
    expect(slugGueltig(s)).toBe(true);
  });
});

describe("slugGueltig", () => {
  it.each([["abc", true], ["ab", false], ["Abc", false], ["a--b", false], ["-ab", false], ["ab-", false], ["a b", false]])("%s -> %s", (s, ok) => {
    expect(slugGueltig(s)).toBe(ok);
  });
});

describe("einbettCode", () => {
  const basis = { herkunft: "https://test.dogity.net/", slug: "verein", vereinsname: 'Verein "X"', bereiche: ["kurse", "training"] as const, farbe: "auto" as const };
  it("erzeugt den iframe in fester Reihenfolge, ohne doppelten Schrägstrich und ohne Anführungszeichen im Titel", () => {
    const code = einbettCode({ ...basis, bereiche: [...basis.bereiche], mitSkript: false });
    expect(code).toContain('src="https://test.dogity.net/einbetten/verein?zeige=training,kurse&farbe=auto"');
    expect(code).toContain('title="Training – Verein X"');
    expect(code).not.toContain("<script");
  });
  it("hängt das Höhenskript an", () => {
    expect(einbettCode({ ...basis, bereiche: [...basis.bereiche], mitSkript: true })).toContain('<script src="https://test.dogity.net/einbetten.js" async></script>');
  });
});

describe("Adressparameter", () => {
  it("leseBereiche: unbekannte weg, leer = alles", () => {
    expect(leseBereiche("kurse,unsinn")).toEqual(["kurse"]);
    expect(leseBereiche(undefined)).toHaveLength(4);
    expect(leseBereiche("x")).toHaveLength(4);
  });
  it("leseFarbe", () => {
    expect(leseFarbe("dunkel")).toBe("dunkel");
    expect(leseFarbe("pink")).toBe("auto");
  });
});

describe("istEinbettung", () => {
  it("erkennt nur /einbetten und darunter", () => {
    expect(istEinbettung("/einbetten/verein")).toBe(true);
    expect(istEinbettung("/einbetten")).toBe(true);
    expect(istEinbettung("/einbettenx")).toBe(false);
    expect(istEinbettung("/vereine/verein")).toBe(false);
    expect(istEinbettung(null)).toBe(false);
  });
});
