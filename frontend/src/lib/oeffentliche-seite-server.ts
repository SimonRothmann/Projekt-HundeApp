import type { OeffentlicheVereinsseite } from "@/lib/oeffentliche-seite";

// Wie public-catalog: zur Bauzeit eingesetzt, Rückfall Produktions-API.
const API = process.env.NEXT_PUBLIC_API_URL || "https://api.dogity.net";

/** Serverseitig geholt (kein Abruf im Browser, kein CORS); null = unbekannt, nicht öffentlich oder Schalter aus. */
export async function ladeOeffentlicheVereinsseite(slug: string): Promise<OeffentlicheVereinsseite | null> {
  try {
    const antwort = await fetch(`${API}/api/public/vereine/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!antwort.ok) return null;
    return (await antwort.json()) as OeffentlicheVereinsseite;
  } catch {
    return null;
  }
}
