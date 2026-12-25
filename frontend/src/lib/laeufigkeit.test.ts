import { describe, expect, it } from "vitest";
import { pruefungInLaeufigkeit, schaetzeLaeufigkeit } from "./laeufigkeit";
import { plusTage } from "./kalendertag";
import { PAUSE_GRUND } from "./types";

const HEUTE = "2026-12-22";
const laeufig = (...tage: string[]) => tage.map((startDate) => ({ reason: PAUSE_GRUND.Laeufig, startDate }));
const schaetze = (...tage: string[]) => schaetzeLaeufigkeit(laeufig(...tage), 1, HEUTE);
/** Läufigkeiten, deren letzte am 01.12.2026 begann, mit diesen Abständen davor. */
function mitAbstaenden(...abstaende: number[]) {
  const tage = ["2026-12-01"];
  for (const a of [...abstaende].reverse()) tage.unshift(plusTage(tage[0], -a));
  return schaetze(...tage);
}
const spanne = (mitte: number, halb: number) => ({
  von: plusTage("2026-12-01", mitte - halb),
  bis: plusTage("2026-12-01", mitte + halb),
});

describe("schaetzeLaeufigkeit", () => {
  it("rechnet bei einer Läufigkeit grob mit 200 Tagen ± 30", () => {
    expect(schaetze("2026-12-01")).toEqual({ ...spanne(200, 30), anzahl: 1, eigeneAbstaende: false });
  });

  it("nimmt den Median der letzten vier Abstände, Spanne mindestens 14 und höchstens 30", () => {
    expect(mitAbstaenden(180)).toMatchObject({ ...spanne(180, 14), anzahl: 2, eigeneAbstaende: true });
    // Der erste Abstand (400) ist der fünftletzte und zählt nicht.
    expect(mitAbstaenden(400, 180, 190, 200, 210)).toMatchObject(spanne(195, 15));
    expect(mitAbstaenden(150, 300)).toMatchObject(spanne(225, 30));
  });

  it("zählt einen geteilten Eintrag einmal, mit dem früheren Beginn", () => {
    expect(schaetze("2026-12-01", "2026-12-20")).toMatchObject({ ...spanne(200, 30), anzahl: 1 });
  });

  it("lässt Lücken und zu kurze Abstände aus", () => {
    expect(mitAbstaenden(180, 500)).toMatchObject(spanne(180, 14));
    expect(mitAbstaenden(500)).toMatchObject({ ...spanne(200, 30), eigeneAbstaende: false });
    expect(mitAbstaenden(80)).toMatchObject({ eigeneAbstaende: false });
  });

  it("übergeht künftige Einträge und andere Pausen", () => {
    expect(schaetze("2027-02-01")).toBeNull();
    expect(schaetze("2026-12-01", "2027-02-01")).toMatchObject({ anzahl: 1 });
    expect(schaetzeLaeufigkeit([{ reason: PAUSE_GRUND.Krank, startDate: "2026-12-01" }, { reason: null, startDate: "2026-12-01" }], 1, HEUTE)).toBeNull();
  });

  it("zeigt nichts, wenn die Spanne ganz vorbei ist", () => {
    expect(schaetze(plusTage(HEUTE, -230))).toMatchObject({ bis: HEUTE });
    expect(schaetze(plusTage(HEUTE, -231))).toBeNull();
  });

  it("zeigt bei Rüden nichts", () => {
    expect(schaetzeLaeufigkeit(laeufig("2026-12-01"), 0, HEUTE)).toBeNull();
  });
});

describe("pruefungInLaeufigkeit", () => {
  const fenster = { von: "2027-03-12", bis: "2027-04-09" };
  const pruefe = (targetDate: string, status: 0 | 1 | 2 = 0, heute = HEUTE) =>
    pruefungInLaeufigkeit(fenster, [{ status, targetDate }], heute);

  it("gilt vom frühesten Beginn bis 21 Tage nach dem spätesten, Ränder eingeschlossen", () => {
    expect(pruefe("2027-03-11")).toBeNull();
    expect(pruefe("2027-03-12")).toBe("2027-03-12");
    expect(pruefe("2027-04-30")).toBe("2027-04-30");
    expect(pruefe("2027-05-01")).toBeNull();
  });

  it("zählt nur aktive, noch kommende Termine", () => {
    expect(pruefe("2027-03-20", 1)).toBeNull();
    expect(pruefe("2027-03-20", 0, "2027-03-21")).toBeNull();
  });
});
