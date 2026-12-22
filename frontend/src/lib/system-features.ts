"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";

/**
 * Was der Server kann - Spiegel von Application/Notifications/SystemFeaturesDto.
 * Ohne Anmeldung abrufbar und frei von Geheimnissen (nur Wahrheitswerte und der
 * öffentliche Push-Schlüssel).
 */
export type SystemFeatures = {
  /** Ob der Server E-Mails versendet. */
  email: boolean;
  /** Öffentlicher VAPID-Schlüssel; null = Push nicht eingerichtet. */
  pushPublicKey: string | null;
  /** Vorschau-Schalter "Vereinsleben" (Dogity 2.0): blendet die neuen Einstiege ein. */
  vorschauVereinsleben: boolean;
};

let abruf: Promise<SystemFeatures> | null = null;

/**
 * Einmal je Seitenaufruf holen, nicht je Komponente. Schlägt der Abruf fehl
 * (offline), wird er beim nächsten Mal neu versucht.
 */
function ladeFeatures(): Promise<SystemFeatures> {
  abruf ??= api.get<SystemFeatures>("/api/system/features").catch((fehler) => {
    abruf = null;
    throw fehler;
  });
  return abruf;
}

// Der zuletzt bekannte Stand, auch über das Neuladen hinweg (localStorage):
// Sonst startete jede Seite mit "nichts eingerichtet" und schaltete erst nach
// der Antwort um - die untere Leiste sprang dann von "Trainer" auf "Verein".
const SCHLUESSEL = "dogity_system_features";
let bekannt: SystemFeatures | null | undefined;
const hoerer = new Set<() => void>();

function stand(): SystemFeatures | null {
  if (bekannt === undefined) {
    try {
      bekannt = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "null") as SystemFeatures | null;
      // Ein gemerktes "aus" kann überholt sein (der Schalter ging inzwischen an): Die Vereinsseiten leiteten sonst weg,
      // bevor der Server geantwortet hat. Dann lieber "unbekannt".
      if (bekannt?.vorschauVereinsleben === false) bekannt = null;
    } catch {
      bekannt = null;
    }
  }
  return bekannt;
}

function abonniere(hoeren: () => void) {
  hoerer.add(hoeren);
  ladeFeatures()
    .then((f) => {
      bekannt = f;
      try {
        localStorage.setItem(SCHLUESSEL, JSON.stringify(f));
      } catch {
        // Ohne Speicher (privater Modus) gilt der Stand nur bis zum Neuladen.
      }
      hoerer.forEach((h) => h());
    })
    .catch(() => {
      // Bleibt beim zuletzt bekannten Stand.
    });
  return () => {
    hoerer.delete(hoeren);
  };
}

/**
 * Die Fähigkeiten des Servers: der zuletzt bekannte Stand, bis die Antwort da
 * ist; null, solange nie einer kam (und beim Vorab-Rendern auf dem Server).
 * Aufrufer verhalten sich bei null wie "nichts eingerichtet" - lieber eine
 * Funktion weniger anbieten als eine versprechen, die nicht läuft.
 */
export function useSystemFeatures(): SystemFeatures | null {
  return useSyncExternalStore(abonniere, stand, () => null);
}

/** Ob die Vorschau "Vereinsleben" an ist; false, solange kein Stand bekannt ist (dann bleibt alles wie bisher). */
export function useVorschauVereinsleben(): boolean {
  return useSystemFeatures()?.vorschauVereinsleben === true;
}
