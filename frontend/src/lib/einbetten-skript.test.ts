import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const { hoeheAusNachricht, istDogityFrame } = createRequire(import.meta.url)("../../public/einbetten.js") as {
  hoeheAusNachricht: (herkunft: string, ereignisHerkunft: string, daten: unknown) => number | null;
  istDogityFrame: (herkunft: string, src: string) => boolean;
};

const H = "https://dogity.net";

describe("einbetten.js", () => {
  it("nimmt die Höhe nur von der Dogity-Herkunft an", () => {
    expect(hoeheAusNachricht(H, H, { dogity: "hoehe", hoehe: 480.2 })).toBe(481);
    expect(hoeheAusNachricht(H, "https://boese.example", { dogity: "hoehe", hoehe: 480 })).toBeNull();
  });
  it("ignoriert fremde und unsinnige Nachrichten", () => {
    expect(hoeheAusNachricht(H, H, { dogity: "anderes", hoehe: 480 })).toBeNull();
    expect(hoeheAusNachricht(H, H, { dogity: "hoehe", hoehe: "480" })).toBeNull();
    expect(hoeheAusNachricht(H, H, { dogity: "hoehe", hoehe: 1e9 })).toBeNull();
    expect(hoeheAusNachricht(H, H, { dogity: "hoehe", hoehe: Number.NaN })).toBeNull();
    expect(hoeheAusNachricht(H, H, null)).toBeNull();
  });
  it("ändert nur iframes auf /einbetten/ der eigenen Herkunft", () => {
    expect(istDogityFrame(H, `${H}/einbetten/verein?zeige=training`)).toBe(true);
    expect(istDogityFrame(H, `${H}/vereine/verein`)).toBe(false);
    expect(istDogityFrame(H, "https://dogity.net.boese.example/einbetten/x")).toBe(false);
  });
});
