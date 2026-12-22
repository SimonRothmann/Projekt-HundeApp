import { describe, expect, it } from "vitest";
import { abspielPlan, minutenText, positionBei } from "./abspielen";

const p = (sekunde: number, longitude: number, afterGap?: boolean) => ({
  latitude: 50,
  longitude,
  timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, sekunde)).toISOString(),
  afterGap,
});

describe("abspielPlan", () => {
  it("braucht zwei Punkte, brauchbare aufsteigende Zeiten und eine Dauer", () => {
    expect(abspielPlan([p(0, 8)])).toBeNull();
    expect(abspielPlan([p(0, 8), { ...p(1, 9), timestamp: "" }])).toBeNull();
    expect(abspielPlan([p(5, 8), p(1, 9)])).toBeNull();
    expect(abspielPlan([p(3, 8), p(3, 9)])).toBeNull();
  });

  it("rafft auf rund 20 s, begrenzt auf 4- bis 60-fach", () => {
    expect(abspielPlan([p(0, 8), p(30, 9)])?.faktor).toBe(4);
    expect(abspielPlan([p(0, 8), p(400, 9)])?.faktor).toBe(20);
    expect(abspielPlan([p(0, 8), p(3600, 9)])?.faktor).toBe(60);
  });

  it("zählt Lücken nicht mit, der Punkt springt", () => {
    const plan = abspielPlan([p(0, 8), p(10, 9), p(300, 20, true), p(310, 21)])!;
    expect(plan.dauerMs).toBe(20_000);
    expect(positionBei(plan, 9_999)[0]).toBeCloseTo(9, 2);
    expect(positionBei(plan, 10_000)[0]).toBe(20);
  });

  it("interpoliert, bleibt am Halt stehen und am Ende", () => {
    const plan = abspielPlan([p(0, 8), p(10, 9), p(40, 9), p(50, 10), p(50, 11)])!;
    expect(positionBei(plan, 5_000)[0]).toBeCloseTo(8.5);
    expect(positionBei(plan, 25_000)[0]).toBe(9);
    expect(positionBei(plan, 99_000)[0]).toBe(11);
  });

  it("schreibt Minuten", () => {
    expect(minutenText(192_000)).toBe("3:12");
  });
});
