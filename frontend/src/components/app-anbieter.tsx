"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/lib/auth-context";
import { PreferencesProvider } from "@/lib/preferences-context";
import { SprachProvider } from "@/lib/i18n/provider";
import { Toaster } from "@/components/ui/sonner";
import { RueckfrageProvider } from "@/components/ui/rueckfrage";
import { PwaRegister } from "@/components/pwa-register";
import { PwaInstallPrompt } from "@/components/pwa-install-prompt";
import { ChunkErrorReloader } from "@/components/chunk-error-reloader";
import { istEinbettung } from "@/lib/oeffentliche-seite";

/**
 * Alles, was die App im Hintergrund anfragt oder speichert (Anmeldung, Einstellungen, Service Worker, Installationshinweis).
 * Auf /einbetten/* bleibt es weg: Vereine binden die Seite ohne eigenen Cookie-Banner ein, dort darf nichts angefragt
 * oder gespeichert werden.
 */
export function AppAnbieter({ children }: { children: ReactNode }) {
  if (istEinbettung(usePathname())) return <>{children}</>;
  return (
    <AuthProvider>
      <PreferencesProvider>
        {/* Innerhalb der Einstellungen, weil die Sprache von dort kommt - und um alles herum, weil sie überall gilt. */}
        <SprachProvider>
          <RueckfrageProvider>{children}</RueckfrageProvider>
          <Toaster />
          <PwaRegister />
          <PwaInstallPrompt />
          <ChunkErrorReloader />
        </SprachProvider>
      </PreferencesProvider>
    </AuthProvider>
  );
}
