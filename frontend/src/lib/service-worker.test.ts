// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Wertet public/sw.js mit einem falschen self/caches/fetch aus und ruft den
// fetch-Listener auf. Gerüst bewusst minimal: nur, was der Stil-Zweig braucht.
const quelle = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");

type Speicher = Map<string, Map<string, Response>>;

function baue(speicher: Speicher, fetchFn: (r: Request) => Promise<Response>) {
  const listener: Record<string, (e: unknown) => void> = {};
  const self = {
    location: { href: "https://dogity.test/sw.js?build=neu", origin: "https://dogity.test" },
    addEventListener: (name: string, fn: (e: unknown) => void) => {
      listener[name] = fn;
    },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  const cacheVon = (name: string) => {
    if (!speicher.has(name)) speicher.set(name, new Map());
    const m = speicher.get(name)!;
    return {
      match: async (r: Request | string) => m.get(schluessel(r)),
      put: async (r: Request, res: Response) => void m.set(r.url, res),
      add: async (r: string) => {
        const anfrage = new Request(schluessel(r));
        m.set(anfrage.url, await fetchFn(anfrage));
      },
    };
  };
  const caches = {
    open: async (name: string) => cacheVon(name),
    keys: async () => [...speicher.keys()],
    delete: async (name: string) => speicher.delete(name),
    match: async (r: Request | string) => {
      for (const m of speicher.values()) {
        const treffer = m.get(schluessel(r));
        if (treffer) return treffer;
      }
      return undefined;
    },
  };
  new Function("self", "caches", "fetch", quelle)(self, caches, fetchFn);
  return listener;
}

const schluessel = (r: Request | string) => (typeof r === "string" ? new URL(r, "https://dogity.test").href : r.url);

function rufe(fetchListener: (e: unknown) => void, url: string): Promise<Response> {
  let antwort: Promise<Response> | undefined;
  fetchListener({
    request: new Request(url),
    respondWith: (p: Promise<Response>) => {
      antwort = p;
    },
    waitUntil: () => {},
  });
  if (!antwort) throw new Error("respondWith nicht aufgerufen");
  return antwort;
}

const STIL = "https://dogity.test/karte/stil-dunkel.json";

describe("Service Worker: Karten-Stil", () => {
  it("liefert den Stil aus dem Cache dieses Builds, ohne aufs Netz zu warten", async () => {
    const speicher: Speicher = new Map([
      ["dogity-build-neu", new Map([[STIL, new Response("gespeichert")]])],
    ]);
    const fetchListener = baue(speicher, () => new Promise<Response>(() => {})).fetch;
    const antwort = await Promise.race([
      rufe(fetchListener, STIL),
      new Promise<never>((_, nein) => setTimeout(() => nein(new Error("Zeitlimit: wartet aufs Netz")), 200)),
    ]);
    expect(await antwort.text()).toBe("gespeichert");
  });

  it("ignoriert den Stil des vorigen Builds und legt die Netzantwort im neuen Build ab", async () => {
    const speicher: Speicher = new Map([
      ["dogity-build-alt", new Map([[STIL, new Response("veraltet")]])],
      ["dogity-build-neu", new Map()],
    ]);
    const fetchListener = baue(speicher, async () => new Response("frisch")).fetch;
    const antwort = await rufe(fetchListener, STIL);
    expect(await antwort.text()).toBe("frisch");
    expect(await speicher.get("dogity-build-neu")!.get(STIL)!.text()).toBe("frisch");
  });

  it("legt beim Installieren beide Stile im Cache des neuen Builds ab", async () => {
    const speicher: Speicher = new Map();
    const { install } = baue(speicher, async (r) => new Response(r.url.endsWith("/offline") ? "<html></html>" : `stil ${r.url}`));
    let fertig: Promise<unknown> = Promise.resolve();
    install({ waitUntil: (p: Promise<unknown>) => (fertig = p) });
    await fertig;
    const neu = speicher.get("dogity-build-neu")!;
    expect(neu.has("https://dogity.test/karte/stil-hell.json")).toBe(true);
    expect(neu.has(STIL)).toBe(true);
  });
});

describe("Service Worker: Seiten ohne Netz", () => {
  function oeffne(speicher: Speicher, adresse: string): Promise<Response> {
    let antwort: Promise<Response> | undefined;
    const fetchListener = baue(speicher, () => Promise.reject(new TypeError("kein Netz"))).fetch;
    fetchListener({
      // Ein Request mit mode "navigate" lässt sich nicht selbst erzeugen.
      request: { url: adresse, method: "GET", mode: "navigate" },
      respondWith: (p: Promise<Response>) => {
        antwort = p;
      },
      waitUntil: () => {},
    });
    return antwort!;
  }
  const gespeichert = (): Speicher =>
    new Map([
      [
        "dogity-build-neu",
        new Map([
          ["https://dogity.test/dashboard", new Response("Startseite")],
          ["https://dogity.test/dashboard?_rsc=1", new Response("RSC")],
          ["https://dogity.test/offline", new Response("Keine Verbindung")],
        ]),
      ],
    ]);

  it("zeigt die gespeicherte Seite auch mit Parametern (Schnellzugriff am App-Symbol)", async () => {
    expect(await (await oeffne(gespeichert(), "https://dogity.test/dashboard?eintragen=faehrte")).text()).toBe("Startseite");
  });

  it("zeigt sonst die Offline-Seite", async () => {
    expect(await (await oeffne(gespeichert(), "https://dogity.test/stats")).text()).toBe("Keine Verbindung");
  });
});
