import { describe, expect, it } from "vitest";
import { groupIntoFamilies, neuesteFassung, type CatalogEntry } from "./public-catalog";

function entry(name: string, gueltigAb: string | null = null): CatalogEntry {
  return {
    slug: name.toLowerCase(),
    sport: { id: "s", name: "Sport", description: null },
    regulation: {
      id: name,
      name,
      description: null,
      latestKnownVersionLabel: null,
      sourceUrl: null,
      currentVersionValidFrom: gueltigAb,
    },
  };
}

const titles = (names: string[]) => groupIntoFamilies(names.map((n) => entry(n))).map((f) => f.title);

describe("groupIntoFamilies", () => {
  it("bündelt die Stufen einer Prüfungsfamilie unter einer Überschrift", () => {
    const families = groupIntoFamilies(["IBGH1", "IBGH3", "IBGH2"].map((n) => entry(n)));

    expect(families).toHaveLength(1);
    expect(families[0].title).toBe("IBGH – Internationale Begleithundeprüfung");
    // Innerhalb der Familie aufsteigend, damit Stufe 1 vor 2 vor 3 steht.
    expect(families[0].entries.map((e) => e.regulation.name)).toEqual(["IBGH1", "IBGH2", "IBGH3"]);
  });

  it("ordnet Turnierhundsport und Agility ihren eigenen Familien zu", () => {
    expect(titles(["VDH-VK1", "VDH-CSC"])).toEqual(["Turnierhundsport"]);
    expect(titles(["Agility 1 (A1)", "Jumping (JP0-JP3)"])).toEqual(["Agility"]);
  });

  it("gibt Hoopers eine eigene Familie, getrennt vom Agility", () => {
    expect(titles(["Hoopers 0 (H0)", "Hoopers 3 (H3)", "Agility 1 (A1)"])).toEqual(["Agility", "Hoopers"]);
  });

  it("gibt Mantrailing und Jagd eigene Familien statt „Weitere“", () => {
    expect(titles(["JGHV VGP", "SV-MT 1", "DVG MT-III"])).toEqual(["Mantrailing", "Jagd – JGHV"]);
  });

  it("bündelt die österreichischen Ordnungen unter „Österreich – ÖKV“ statt unter „Weitere“", () => {
    expect(titles(["ÖKV BH/VT (Mensch-Hund-Team-Prüfung)", "ÖKV Agility LK 1 (A 1)", "ÖKV Hoopers 1 (H1)", "ÖKV Slalomlauf"])).toEqual([
      "Österreich – ÖKV",
    ]);
  });

  it("bündelt die schweizerischen Ordnungen unter „Schweiz – SKG“, auch die Agility-Ordnungen", () => {
    expect(titles(["SKG BH 1", "SKG BH 3", "SKG Agility Klasse 2", "SKG Jumping (Klasse 1-3)"])).toEqual(["Schweiz – SKG"]);
    // Dazwischen bleiben die Familien der anderen Länder getrennt.
    expect(titles(["Agility 1 (A1)", "ÖKV Agility LK 1 (A 1)", "SKG Agility Klasse 1"])).toEqual([
      "Agility",
      "Österreich – ÖKV",
      "Schweiz – SKG",
    ]);
  });

  it("bündelt Obedience: FCI-Klassen und VDH-Einsteigerklassen zusammen, die von ÖKV und SKG bei ihrem Land", () => {
    expect(titles(["FCI-Obedience 1", "FCI-Obedience 3", "VDH Obedience Beginner (O-B)", "VDH Obedience Senioren (O-S)"])).toEqual([
      "Obedience",
    ]);
    expect(titles(["ÖKV Obedience Beginner", "ÖKV Obedience Senior"])).toEqual(["Österreich – ÖKV"]);
    expect(titles(["SKG Obedience Beginners"])).toEqual(["Schweiz – SKG"]);
    // Nicht verwechseln mit der Unterordnung der IGP (FCI-UPr) und dem Turnierhundsport (VDH-...).
    expect(titles(["FCI-UPr 1", "VDH-VK1", "FCI-Obedience 2"])).toEqual(["Einzelprüfungen", "Obedience", "Turnierhundsport"]);
  });

  it("sortiert die Stufen der Obedience-Familie aufsteigend", () => {
    const families = groupIntoFamilies(["VDH Obedience Senioren (O-S)", "FCI-Obedience 2", "FCI-Obedience 1"].map((n) => entry(n)));

    expect(families[0].entries.map((e) => e.regulation.name)).toEqual([
      "FCI-Obedience 1",
      "FCI-Obedience 2",
      "VDH Obedience Senioren (O-S)",
    ]);
  });

  it("bündelt Rally Obedience: FCI-Klasse und VDH-Klassen zusammen, die des ÖKV bei Österreich", () => {
    expect(
      titles(["FCI-Rally Obedience International", "VDH Rally Obedience Beginner (RO B)", "VDH Rally Obedience 2 (RO 2)"]),
    ).toEqual(["Rally Obedience"]);
    expect(titles(["ÖKV Rally Obedience 1 (RO 1)", "ÖKV Rally Obedience Senior (RO S)"])).toEqual(["Österreich – ÖKV"]);
    // Nicht verwechseln mit Obedience (FCI-Obedience, VDH Obedience ...) und Turnierhundsport (VDH-...).
    expect(titles(["FCI-Obedience 1", "VDH Obedience Beginner (O-B)", "FCI-Rally Obedience International", "VDH-VK1"])).toEqual([
      "Obedience",
      "Rally Obedience",
      "Turnierhundsport",
    ]);
  });

  it("trennt die Fährten von den Einzelprüfungen", () => {
    // "FCI-FPr 1" enthält kein "Fährte" im Namen und gehört zu den
    // Einzelprüfungen - sonst stünde dieselbe Prüfung in zwei Familien.
    expect(titles(["IGP 1 - Fährte", "FCI-IFH 1"])).toEqual(["Fährtenarbeit"]);
    expect(titles(["FCI-FPr 1", "FCI-UPr 1"])).toEqual(["Einzelprüfungen"]);
  });

  it("sammelt Unbekanntes am Ende unter „Weitere“ statt es zu verlieren", () => {
    const families = groupIntoFamilies([entry("BH"), entry("Irgendwas Neues")]);

    expect(families.map((f) => f.title)).toEqual(["BH – Begleithundeprüfung", "Weitere"]);
    expect(families[1].entries).toHaveLength(1);
  });

  it("liefert nur Familien, zu denen es auch Einträge gibt", () => {
    expect(titles(["BH"])).toEqual(["BH – Begleithundeprüfung"]);
  });
});

describe("neuesteFassung", () => {
  it("nimmt das jüngste Fassungsdatum, nicht das zuletzt einsortierte", () => {
    const katalog = [entry("BH", "2019-01-01"), entry("IBGH1", "2025-01-01"), entry("IGP 1", "2022-06-30")];

    expect(neuesteFassung(katalog)).toBe("2025-01-01");
  });

  it("übergeht Ordnungen ohne Fassung, statt an ihnen zu scheitern", () => {
    expect(neuesteFassung([entry("BH", null), entry("IBGH1", "2021-03-01")])).toBe("2021-03-01");
  });

  it("liefert nichts, wenn keine einzige Fassung ein Datum trägt", () => {
    // Undefiniert und nicht "heute": lieber gar kein lastmod in der Sitemap
    // als ein erfundenes - siehe Kommentar an der Funktion.
    expect(neuesteFassung([entry("BH", null)])).toBeUndefined();
    expect(neuesteFassung([])).toBeUndefined();
  });
});
