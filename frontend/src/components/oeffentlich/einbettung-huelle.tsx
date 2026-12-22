"use client";

import { useEffect, type ReactNode } from "react";
import type { Farbe } from "@/lib/oeffentliche-seite";

/**
 * Hülle der Einbettung: setzt die Darstellung aus der Adresse (nichts wird gespeichert) und meldet die Höhe
 * an das Elternfenster (siehe public/einbetten.js). Keine Abrufe, kein Speicher.
 */
export function EinbettungHuelle({ farbe, children }: { farbe: Farbe; children: ReactNode }) {
  useEffect(() => {
    const wurzel = document.documentElement;
    const anwenden = (dunkel: boolean) => wurzel.classList.toggle("dark", dunkel);
    if (farbe !== "auto") {
      anwenden(farbe === "dunkel");
      return;
    }
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    anwenden(system.matches);
    const beiAenderung = (e: MediaQueryListEvent) => anwenden(e.matches);
    system.addEventListener("change", beiAenderung);
    return () => system.removeEventListener("change", beiAenderung);
  }, [farbe]);

  useEffect(() => {
    if (window.parent === window) return;
    let zuletzt = 0;
    const melden = () => {
      const hoehe = document.documentElement.scrollHeight;
      if (hoehe === zuletzt) return;
      zuletzt = hoehe;
      // "*": Die Höhe ist nicht geheim; das Elternfenster prüft die Herkunft der Nachricht selbst.
      window.parent.postMessage({ dogity: "hoehe", hoehe }, "*");
    };
    const beobachter = new ResizeObserver(melden);
    beobachter.observe(document.body);
    melden();
    return () => beobachter.disconnect();
  }, []);

  return <>{children}</>;
}
