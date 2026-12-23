import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Vorschaubild geteilter Links", () => {
  it("hat jede Seite mit eigenem openGraph: selbst genannt oder als Datei daneben", () => {
    const seiten = globSync("src/app/**/page.tsx").filter((p) => readFileSync(p, "utf8").includes("openGraph:"));
    expect(seiten.length).toBeGreaterThan(0);
    const ohne = seiten.filter((p) => !/images:/.test(readFileSync(p, "utf8")) && !existsSync(join(dirname(p), "opengraph-image.tsx")));
    expect(ohne).toEqual([]);
  });
});
