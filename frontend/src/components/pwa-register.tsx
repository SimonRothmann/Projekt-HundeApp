"use client";

import { useEffect } from "react";

function merkeErstenBesuch() {
  const geholt = new Set<string>();
  const hole = (adresse: string) => {
    if (geholt.has(adresse)) return;
    geholt.add(adresse);
    fetch(adresse).catch(() => {});
  };
  hole(window.location.pathname);
  // Beobachten statt einmal auflisten: Was gerade noch lädt (die Ansagen), kommt so auch dran.
  new PerformanceObserver((liste) => {
    for (const { name } of liste.getEntries()) {
      if (name.startsWith(`${window.location.origin}/_next/static/`) || name.startsWith(`${window.location.origin}/ansagen/`)) hole(name);
    }
  }).observe({ type: "resource", buffered: true });
}

export function PwaRegister() {
  useEffect(() => {
    // Als App installiert: den Browser bitten, die gespeicherten Daten (auch noch nicht gesendete Einträge)
    // bei knappem Speicher nicht zu löschen. Nur installiert - im Tab würde Firefox danach fragen.
    if (window.matchMedia("(display-mode: standalone)").matches) navigator.storage?.persist?.().catch(() => {});

    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV === "production") {
      // Allererster Besuch: Die Seite ist geladen, bevor der Service Worker übernimmt, er hat also nichts davon
      // gespeichert - ein weitergeschicktes Laufschema ginge auf dem Platz ohne Netz nicht auf. Deshalb holen wir
      // Seite und Dateien einmal durch ihn (sie kommen aus dem Zwischenspeicher des Browsers).
      if (!navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener("controllerchange", merkeErstenBesuch, { once: true });

      // Die Build-Kennung steht in der Skript-Adresse: Eine andere Adresse bei
      // gleichem Scope ist für den Browser ein Update derselben Registrierung
      // (Push-Abos bleiben erhalten) und lässt den Worker pro Build einen
      // eigenen Cache anlegen, siehe public/sw.js.
      const build = encodeURIComponent(process.env.NEXT_PUBLIC_BUILD_COMMIT || "lokal");
      navigator.serviceWorker.register(`/sw.js?env=production&build=${build}`).catch(() => {
        // Registrierung optional - App funktioniert auch ohne Service Worker,
        // dann eben ohne Offline-App-Shell.
      });
      return;
    }

    // Im Dev-Modus NICHT registrieren (Versuch, das in einem früheren
    // Commit zu tun, hat einen reproduzierbaren Reload-Loop verursacht: der
    // Service Worker übernimmt per clients.claim() sofort auch bereits
    // offene Tabs und cacht dabei u.a. Next.js' RSC-/Datenabrufe bei der
    // Client-seitigen Navigation - das genügt offenbar, um den Next-Router
    // in eine Reload-Schleife zu schicken, die nur durch Löschen des
    // Cache-Storage/der Site-Daten endete. Echtes Offline-Testen läuft
    // stattdessen über den Produktions-Build, siehe README.md "Offline-
    // Verhalten testen" ("npm run build && npm run start:https").
    //
    // Einen ggf. aus einer früheren Version dieses Projekts noch aktiven
    // Worker zusätzlich aktiv entfernen - das bloße Auslassen von
    // register() entfernt ihn nicht, ein bereits installierter Worker
    // bliebe sonst bestehen und läge weiterhin veraltete, vom letzten
    // Build gecachte Antworten aus.
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => registration.unregister());
    });
    if (window.caches) {
      caches.keys().then((keys) => keys.forEach((key) => caches.delete(key)));
    }
  }, []);

  return null;
}
