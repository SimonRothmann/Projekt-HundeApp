"use client";

import { useLayoutEffect } from "react";

import { istHundeStartseite } from "@/lib/zurueck";

/**
 * Reiterwechsel wie in einer nativen App (2026-12-20): Der Reiter leuchtet sofort beim Tippen auf
 * und liegt danach wieder dort, wo man ihn verlassen hat. Next springt bei jedem Link nach oben;
 * für die Leisten-Links ist deshalb `scroll={false}` gesetzt, und diese Datei stellt die Lage selbst her.
 *
 * Die Seite scrollt am Fenster (kein innerer Scrollbereich in (app)/app-shell.tsx).
 * Gemerkt wird je Reiter (dessen href), nicht je Pfad: "/dogs" leitet auf "/dogs/<id>" weiter.
 * Nur im Speicher des Tabs - nach einem Neuladen beginnt jeder Reiter oben.
 */

/**
 * Wie lange nach dem Wechsel auf eine ausreichend hohe Seite gewartet wird (Daten kommen nach). Die
 * Hundeseite erreicht ihre volle Höhe auf test erst nach rund 1 s (frische Daten); 600 ms reichten nicht.
 */
const FRIST_MS = 2000;
/** Wer in der Zwischenzeit selbst scrollt oder tippt, hat Vorrang - dann springt nichts mehr. */
const EINGABEN = ["touchstart", "wheel", "keydown", "pointerdown"] as const;

const gemerkt = new Map<string, number>();
let ausstehend: string | null = null;
let lauf = 0;

/** Zuletzt angetippter Reiter, gebunden an den Pfad, von dem aus getippt wurde. */
export type Angetippt = { href: string; ausPfad: string };

/** Nur ein einfacher Linksklick/Tipp wechselt hier die Seite - mit Umschalttaste & Co. öffnet der Browser etwas anderes. */
export function istEinfacherKlick(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

/**
 * Ob ein Reiter hervorgehoben ist. Solange der Pfad derselbe ist wie beim Tippen, zählt allein der
 * angetippte Reiter - die Seite hat noch nicht gewechselt. Danach gilt wieder der Pfad.
 */
export function aktivesZiel(pathname: string, href: string, angetippt: Angetippt | null): boolean {
  if (angetippt && angetippt.ausPfad === pathname) return angetippt.href === href;
  return pathname.startsWith(href);
}

/** Reicht die Seite schon, um bis `ziel` zu scrollen? */
export function kannScrollen(scrollHoehe: number, fensterHoehe: number, ziel: number): boolean {
  return scrollHoehe - fensterHoehe >= ziel;
}

/**
 * Tipp auf einen Reiter. `aktuell` ist der Reiter, auf dem man gerade ist (href, sonst der Pfad).
 * Derselbe Reiter noch einmal führt wie bisher nach oben: sofort ("oben"), wenn man schon auf seiner
 * Startseite steht, sonst erst nach dem Wechsel - die alte Unterseite soll nicht vorher sichtbar
 * springen. Ein anderer Reiter: Lage des alten merken, die des neuen nach dem Wechsel herstellen.
 */
export function reiterAngetippt(aktuell: string, href: string, scrollY: number, pathname: string): "oben" | "wechsel" {
  lauf++;
  if (aktuell === href) {
    gemerkt.delete(href);
    ausstehend = pathname === href ? null : href;
    return pathname === href ? "oben" : "wechsel";
  }
  gemerkt.set(aktuell, scrollY);
  ausstehend = href;
  return "wechsel";
}

/**
 * Ob man auf der Startseite des Reiters steht (dort, wo ein Tipp auf ihn hinführt). Nur sie behält
 * ihre Lage - jeder Reiter beginnt auf seiner Startseite, eine verlassene Unterseite wird nicht
 * wiederhergestellt (Betreiber 20.12.). Beim Reiter "Hunde" ist das die Hundeseite mit ?from=/dogs,
 * die Hundeliste mit ?liste=1 dagegen eine Unterseite.
 */
export function istReiterStartseite(pathname: string, aktuell: string, search: string): boolean {
  const p = new URLSearchParams(search);
  return (pathname === aktuell && !p.has("liste")) || istHundeStartseite(pathname, p.get("from"));
}

/** Für den Onclick der Leisten-Links. */
export function beiReiterTipp(aktuell: string, href: string, pathname: string) {
  const y = istReiterStartseite(pathname, aktuell, window.location.search) ? window.scrollY : 0;
  if (reiterAngetippt(aktuell, href, y, pathname) === "oben") window.scrollTo(0, 0);
}

/** Der Reiter, auf dem man steht: der Eintrag, dessen href den Pfad einleitet. */
export function aktuellerReiter(pathname: string, hrefs: readonly string[]): string {
  return hrefs.find((h) => pathname.startsWith(h)) ?? pathname;
}

/**
 * Nach dem Wechsel auf den angetippten Reiter die gemerkte Lage herstellen (oder nach oben). Die
 * Seite ist im ersten Bild oft noch kürzer (Daten kommen nach) - daher wiederholen, bis sie hoch
 * genug ist, höchstens FRIST_MS. In beiden Leisten eingehängt; wer zuerst läuft, verbraucht den Auftrag.
 */
export function useReiterScroll(pathname: string) {
  useLayoutEffect(() => {
    const href = ausstehend;
    ausstehend = null;
    if (!href || !pathname.startsWith(href)) return;
    const ziel = gemerkt.get(href) ?? 0;
    window.scrollTo(0, ziel);
    if (ziel === 0) return;
    const meiner = ++lauf;
    const start = performance.now();
    const abbrechen = () => lauf++;
    const optionen = { passive: true, capture: true } as const;
    for (const t of EINGABEN) window.addEventListener(t, abbrechen, optionen);
    const aufraeumen = () => {
      for (const t of EINGABEN) window.removeEventListener(t, abbrechen, optionen);
    };
    const schritt = () => {
      // Inzwischen wieder ein Reiter getippt oder selbst gescrollt: nicht mehr eingreifen.
      if (meiner !== lauf) return aufraeumen();
      const reicht = kannScrollen(document.documentElement.scrollHeight, window.innerHeight, ziel);
      if (reicht || performance.now() - start > FRIST_MS) {
        window.scrollTo(0, ziel);
        return aufraeumen();
      }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  }, [pathname]);
}
