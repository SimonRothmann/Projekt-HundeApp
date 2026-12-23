import type { NextConfig } from "next";

// Content-Security-Policy, seit 2026-09-09 DURCHSETZEND (vorher Report-Only).
//
// Die ursprünglich geplante "Beobachtungswoche" konnte nie zustande kommen:
// die Reports gehen nach stdout in die Frontend-Container-Logs, und jeder
// Deploy erzeugt den Container neu und wirft sie damit weg. Nach Wochen im
// Report-Only-Modus lagen null auswertbare Meldungen vor - nicht weil nichts
// verletzt wurde, sondern weil nichts überdauert hat.
//
// Statt weiter zu warten wurde der Nachweis aktiv geführt: Produktionsbau mit
// durchsetzendem Header, dann 17 Routen durchgefahren - alle öffentlichen
// Seiten, vollständiger Anmeldevorgang, Dashboard, Hundeseite mit vier
// Leaflet-Karten und geladenen Kacheln, Druckansicht, Trainerbereich. Null
// Verletzungen am /csp-report-Endpunkt, null in der Browserkonsole.
//
// report-uri bleibt bewusst bestehen: jetzt, wo blockiert statt nur gemeldet
// wird, ist es die einzige Spur, falls doch etwas hängenbleibt. Nach einem
// Deploy lohnt ein Blick (siehe docs/BETRIEB.md).
//
// Bewusste Entscheidungen:
// - script-src 'unsafe-inline': der Next.js App Router injiziert
//   Inline-Bootstrap-Skripte für die Hydration; eine Nonce-Infrastruktur
//   (Middleware + überall dynamisches Rendering) wäre dafür nötig und steht
//   in keinem Verhältnis. Externe Skript-Quellen bleiben trotzdem blockiert.
// - style-src 'unsafe-inline': MapLibre setzt style-Attribute auf Marker-,
//   Popup- und Canvas-Elemente.
// - img-src https:: Avatar-URLs sind bewusst freie https-Links (Profil ohne
//   Datei-Upload). Bilder können kein Skript ausführen, das Risiko ist
//   begrenzt. Die Karte braucht es nicht mehr: MapLibre holt Kacheln per
//   fetch im Worker, nicht als Bild.
// - connect-src enthält deshalb auch die Kachelhosts der Karte:
//   vector.openstreetmap.org (Vektorkacheln und TileJSON) und
//   server.arcgisonline.com (Esri-Luftbild, nur auf eigene Wahl). Beide senden
//   access-control-allow-origin: *.
// - worker-src 'self': MapLibre startet seinen Worker als Modul-Worker aus
//   public/karte/maplibre-<Version>/ - ohne Blob, deshalb kein blob: nötig.
// - connect-src statisch mit BEIDEN API-Domains: NEXT_PUBLIC_API_URL ist
//   ein Docker-Build-ARG der Build-Stage und steht zur Laufzeit von
//   `next start` (liest diese Config beim Serverstart) nicht zur Verfügung.

/**
 * Zusätzlich erlaubte API-Adresse für die lokale Prüfung.
 *
 * Die Richtlinie gilt nur im Produktionsbau - und genau der ist die einzige
 * Art, die App auf dem eigenen Rechner realistisch durchzuklicken (mit
 * `next dev` hydratisiert die Seite im Browser-Pane nicht). Ohne diesen
 * Zusatz blockierte die eigene Richtlinie dabei jeden Aufruf ans lokale
 * Backend, angefangen bei der Anmeldung.
 *
 * Greift ausschließlich lokal: auf dem Server steht in NEXT_PUBLIC_API_URL
 * die öffentliche API-Adresse, im Container zur Laufzeit gar nichts. Nur ein
 * ausdrücklich auf den eigenen Rechner zeigender Wert kommt hier durch.
 */
function lokaleApiQuelle(): string[] {
  const wert = process.env.NEXT_PUBLIC_API_URL;
  if (!wert) return [];
  try {
    const { hostname, origin } = new URL(wert);
    return ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ? [origin] : [];
  } catch {
    return [];
  }
}

/** Dieselbe Richtlinie für alle Seiten; nur wer die Seite einbetten darf, unterscheidet sich. */
function baueRichtlinie(frameAncestors: string): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    // https: für die frei wählbaren Avatar-Adressen. Bilder können kein Skript
    // ausführen. Die Kartenkacheln laufen über connect-src.
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // blob: für die Tonspur der Laufschemata, die erst auf dem Gerät entsteht (lib/ansagen.ts).
    "media-src 'self' blob:",
    [
      "connect-src 'self' https://api.dogity.net https://api-test.dogity.net",
      "https://vector.openstreetmap.org https://server.arcgisonline.com",
      ...lokaleApiQuelle(),
    ].join(" "),
    "worker-src 'self'",
    "manifest-src 'self'",
    `frame-ancestors ${frameAncestors}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "report-uri /csp-report",
  ].join("; ");
}

const contentSecurityPolicy = baueRichtlinie("'none'");
// Nur die Einbettung der öffentlichen Vereinsseite (/einbetten/*) darf in fremden Seiten stehen.
const einbettRichtlinie = baueRichtlinie("https: http://localhost:*");

const nextConfig: NextConfig = {
  // Eigenständiger Server für das Docker-Image: Next legt unter
  // .next/standalone nur die Pakete ab, die der Server wirklich lädt, samt
  // server.js - das Image braucht damit kein vollständiges node_modules mehr
  // (siehe Dockerfile). `next start` funktioniert weiter wie bisher.
  output: "standalone",

  // Next.js blockt seit v15 standardmäßig Cross-Origin-Zugriffe auf
  // Dev-Server-Assets (JS-Chunks, HMR) - ruft man die App vom Smartphone im
  // selben WLAN über die LAN-IP des Rechners auf, lädt die Seite zwar (das
  // initiale HTML wird nicht geblockt), aber React hydratisiert nie, weil
  // die JS-Chunks blockiert werden. Sichtbares Symptom: Formulare lösen
  // beim Absenden einen normalen Browser-Reload aus statt den
  // JS-Submit-Handler aufzurufen, Buttons reagieren nicht auf Klicks.
  // Wildcard deckt das gesamte Heimnetz-Subnetz ab, falls der Router per
  // DHCP eine andere Adresse im letzten Octet vergibt.
  allowedDevOrigins: ["192.168.1.*"],

  // Kein "X-Powered-By: Next.js": verrät nur, wonach ein Angreifer suchen
  // müsste, und nützt niemandem sonst.
  poweredByHeader: false,

  async headers() {
    // Nur im Production-Build: der Dev-Server braucht 'unsafe-eval' und
    // WebSockets für HMR - eine Dev-Policy erzeugte nur Rausch-Reports.
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        // Alles außer /einbetten/*: nirgends einbettbar.
        source: "/((?!einbetten/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
        ],
      },
      {
        // Einbettung der öffentlichen Vereinsseite: Rest der Richtlinie gleich, nur frame-ancestors offen.
        source: "/einbetten/:path*",
        headers: [
          { key: "Content-Security-Policy", value: einbettRichtlinie },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      {
        // Einladungsseite der Vereine (/v/{code}): Der Code in der Adresse ist
        // der Schlüssel zur Beitrittsanfrage. Weder soll die Adresse beim
        // Anklicken eines Verweises an fremde Seiten weitergereicht werden
        // noch in einen Suchindex gelangen. Die Seite setzt dasselbe noch
        // einmal als Meta-Angabe (app/v/[code]/page.tsx).
        source: "/v/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Anmeldeformular der Gruppen (/anmeldung/{code}): Auch hier ist der
        // Code in der Adresse der Schlüssel - wer ihn kennt, kann sich
        // anmelden. Dieselbe Behandlung wie bei /v/{code}; die Seite setzt
        // sie zusätzlich als Meta-Angabe (app/anmeldung/[code]/page.tsx).
        source: "/anmeldung/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Persönlicher Link einer Kursanmeldung (/kurs/{code}): Der Code ist der Schlüssel zur Gruppe.
        // Dieselbe Behandlung wie bei /v/{code}; die Seite setzt sie zusätzlich als Meta-Angabe.
        source: "/kurs/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Abmelde-Seite hinter dem Link in den Mails (/email-abmelden?t=...): Das
        // Token in der Adresse ist der Schlüssel zu einer Kontoeinstellung. Dieselbe
        // Behandlung wie oben; die Seite setzt sie zusätzlich als Meta-Angabe
        // (app/email-abmelden/page.tsx).
        source: "/email-abmelden",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
