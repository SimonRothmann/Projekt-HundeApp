"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ThemeProvider } from "@/components/theme-provider";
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
 * Alles, was die App im Hintergrund anfragt oder speichert (Anmeldung, Einstellungen, Service Worker, Installationshinweis,
 * gewählte Farbe). Auf /einbetten/* bleibt es weg: Vereine binden die Seite ohne eigenen Cookie-Banner ein, dort darf nichts
 * angefragt oder gespeichert werden - und die Farbe kommt dort allein aus der Adresse (EinbettungHuelle), sonst setzte
 * next-themes sie nach dem Laden auf die Gerätefarbe zurück.
 */
export function AppAnbieter({ children }: { children: ReactNode }) {
  if (istEinbettung(usePathname())) return <>{children}</>;
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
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
    </ThemeProvider>
  );
}
