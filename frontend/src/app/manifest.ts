import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dogity",
    short_name: "Dogity",
    description: "Geführtes Training, Plan bis zur Prüfung, Laufschema auf der Karte und Fährten per GPS für den Hundesport.",
    start_url: "/dashboard",
    display: "standalone",
    // Markenfarbe Indigo (primary) und heller Hintergrund, siehe DESIGN.md.
    background_color: "#f7f8fa",
    theme_color: "#5146ee",
    // Langer Druck auf das App-Symbol. Die Startseite wertet `eintragen` aus (lib/trainingstage.ts).
    shortcuts: [
      { name: "Training eintragen", url: "/dashboard?eintragen=training", icons: [{ src: "/icon.svg", sizes: "192x192", type: "image/svg+xml" }] },
      { name: "Fährte legen", url: "/dashboard?eintragen=faehrte", icons: [{ src: "/icon.svg", sizes: "192x192", type: "image/svg+xml" }] },
    ],
    icons: [
      { src: "/icon.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "512x512", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
