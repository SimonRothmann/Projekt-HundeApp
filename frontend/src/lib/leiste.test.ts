import { describe, expect, it } from "vitest";
import { leistenEintraege, MAX_WAEHLBAR, vorgabeEintraege, WAEHLBAR, type LeistenKontext } from "@/lib/leiste";

const kontext = (teil: Partial<LeistenKontext> = {}): LeistenKontext => ({
  vorschau: true,
  clubMember: false,
  istTrainer: false,
  istAdmin: false,
  modulAn: () => true,
  ...teil,
});

describe("Vorgabe der unteren Leiste", () => {
  it("Mitglied ohne Rolle: Hunde, Verein, Statistiken", () => {
    expect(vorgabeEintraege(kontext({ clubMember: true }))).toEqual(["hunde", "verein", "statistiken"]);
  });

  it("ohne Verein: nur Hunde und Statistiken", () => {
    expect(vorgabeEintraege(kontext())).toEqual(["hunde", "statistiken"]);
  });

  it("Trainer:in ohne Verein bekommt Trainer", () => {
    expect(vorgabeEintraege(kontext({ istTrainer: true }))).toEqual(["hunde", "trainer", "statistiken"]);
  });

  it("Trainer:in mit Verein erreicht ihre Werkzeuge über Verein", () => {
    expect(vorgabeEintraege(kontext({ istTrainer: true, clubMember: true }))).toEqual(["hunde", "verein", "statistiken"]);
  });

  it("Admin und Trainer:in mit Verein: vier Einträge", () => {
    expect(vorgabeEintraege(kontext({ istTrainer: true, clubMember: true, istAdmin: true }))).toEqual([
      "hunde",
      "verein",
      "statistiken",
      "admin",
    ]);
  });

  it("ohne Vorschau wie bisher: kein Verein, Trainer bleibt", () => {
    expect(vorgabeEintraege(kontext({ vorschau: false, clubMember: true, istTrainer: true, istAdmin: true }))).toEqual([
      "hunde",
      "trainer",
      "statistiken",
      "admin",
    ]);
  });
});

describe("Gewählte Leiste", () => {
  it("ohne Auswahl gilt die Vorgabe", () => {
    expect(leistenEintraege(kontext({ clubMember: true }), null)).toEqual(vorgabeEintraege(kontext({ clubMember: true })));
  });

  it("Auswahl erscheint in der festen Reihenfolge, auch leer", () => {
    const k = kontext({ clubMember: true, istTrainer: true });
    expect(leistenEintraege(k, ["trainer", "hunde"])).toEqual(["hunde", "trainer"]);
    expect(leistenEintraege(k, [])).toEqual([]);
  });

  it("Rolle oder Modul fehlt: der Eintrag fehlt trotz Auswahl", () => {
    const k = kontext({ modulAn: (m) => m !== "statistik" });
    expect(leistenEintraege(k, ["verein", "trainer", "statistiken", "admin", "hunde"])).toEqual(["hunde"]);
  });

  it("höchstens vier, unbekannte Schlüssel werden ignoriert", () => {
    const k = kontext({ clubMember: true, istTrainer: true, istAdmin: true });
    expect(WAEHLBAR.length).toBeGreaterThan(MAX_WAEHLBAR);
    expect(leistenEintraege(k, [...WAEHLBAR])).toHaveLength(MAX_WAEHLBAR);
    expect(leistenEintraege(k, ["profil", "home", "hunde"])).toEqual(["hunde"]);
  });

  it("ohne Vorschau gilt die Auswahl nicht", () => {
    const k = kontext({ vorschau: false, clubMember: true });
    expect(leistenEintraege(k, ["hunde"])).toEqual(vorgabeEintraege(k));
  });
});
