"use client";

/**
 * IndexedDB-basierter Read-Cache für API-GET-Antworten.
 *
 * Das Backend ist cross-origin zum Frontend → der Service Worker kann
 * /api/* Antworten nicht abfangen. Dieser Cache schließt die Lücke:
 * beim Mount einer Seite werden gecachte Daten sofort angezeigt (auch
 * offline), danach wird im Hintergrund die frische Version geladen und
 * der Cache aktualisiert (Stale-While-Revalidate).
 *
 * Bewusst eigene Datenbank (dogity-read-cache) statt Erweiterung der
 * Schreib-Warteschlange (dogity-offline) - keine gegenseitige Kopplung,
 * eigenständig löschbar (Clear Cache löscht Read-Cache ohne Schreibqueue
 * zu verlieren und umgekehrt).
 */

import { sharedDb } from "@/lib/idb";

const DB_NAME = "dogity-read-cache";
const STORE_NAME = "entries";
const DB_VERSION = 1;

type CacheEntry<T> = {
  key: string;
  data: T;
  cachedAt: number;
};

// Eine geteilte Verbindung statt einer pro Zugriff - Begründung in idb.ts.
const openDb = sharedDb(DB_NAME, DB_VERSION, (db) => {
  db.createObjectStore(STORE_NAME, { keyPath: "key" });
});

/**
 * Synchroner Spiegel des Caches im Speicher des Tabs (2026-12-20): Wer über die Leiste auf einen
 * Reiter zurückwechselt, soll im ersten Bild schon seine Daten sehen - IndexedDB antwortet immer
 * erst asynchron. Nur Lesen/Schreiben dieses Moduls füllen ihn; `leseCacheLeeren` leert ihn mit.
 * `generation` verhindert, dass ein vor dem Leeren gestartetes Lesen den Spiegel danach wieder füllt.
 */
const spiegel = new Map<string, unknown>();
let generation = 0;

/** Der zuletzt gesehene Stand ohne Warten - null, wenn dieser Tab ihn noch nicht gelesen oder geschrieben hat. */
export function getCachedDataSync<T>(key: string): T | null {
  return (spiegel.get(key) as T | undefined) ?? null;
}

export async function getCachedData<T>(key: string): Promise<T | null> {
  const gen = generation;
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const entry = req.result as CacheEntry<T> | undefined;
        if (entry && gen === generation) spiegel.set(key, entry.data);
        resolve(entry?.data ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** Wie `getCachedData`, aber mit dem Zeitpunkt des Schreibens - für den Vergleich zweier Quellen. */
export async function getCachedEntry<T>(key: string): Promise<{ data: T; cachedAt: number } | null> {
  const gen = generation;
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const entry = req.result as CacheEntry<T> | undefined;
        if (entry && gen === generation) spiegel.set(key, entry.data);
        resolve(entry ? { data: entry.data, cachedAt: entry.cachedAt } : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Einen Eintrag verwerfen. Gebraucht, wenn sich etwas geändert hat, das der
 * Cache nicht von selbst merkt - etwa ein ausgetauschtes Hundebild: der
 * Schlüssel bleibt gleich, der Inhalt darunter nicht.
 */
export async function clearCachedData(key: string): Promise<void> {
  spiegel.delete(key);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Wie beim Schreiben: der Cache ist Beiwerk, ein Fehler darf nichts brechen.
  }
}

/**
 * Den ganzen Zwischenspeicher leeren - beim Abmelden und wenn sich auf dem
 * Gerät eine andere Person anmeldet (siehe auth-context).
 *
 * Die Schlüssel hier sind nicht an Personen gebunden ("dogs-list",
 * "stats-dashboard", "dog-page-{id}"). Bis 2026-09-28 sah deshalb, wer sich
 * nach jemand anderem am selben Gerät anmeldete, sofort dessen Hundeliste
 * und Statistik - und über den Browserverlauf ganze Tagebücher, weil die
 * Hundeseite einen Fehler verschweigt, sobald etwas im Speicher liegt.
 */
export async function leseCacheLeeren(): Promise<void> {
  // Zuerst und synchron: Der Spiegel darf auch dann nichts Fremdes behalten, wenn IndexedDB scheitert.
  spiegel.clear();
  generation++;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Wie beim Schreiben: der Cache ist Beiwerk, ein Fehler darf nichts brechen.
  }
}

export async function setCachedData<T>(key: string, data: T): Promise<void> {
  spiegel.set(key, data);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ key, data, cachedAt: Date.now() } satisfies CacheEntry<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Schreiben in den Cache ist optional - Fehler ignorieren.
  }
}
