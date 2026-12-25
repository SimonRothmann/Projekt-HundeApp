"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, X } from "lucide-react";
import { toast } from "sonner";

import { mitBausteinen, useT } from "@/lib/i18n";
import { useAuth } from "@/lib/auth-context";
import { istGastAdresse } from "@/lib/gast";
import { istTouchGeraet } from "@/lib/geraet";
import { beiGespeichert } from "@/lib/installations-moment";
import { merkeWeggeklickt, warWeggeklickt } from "@/lib/weggeklickt";
// Chrome/Edge/Android fire this event before showing the native install prompt.
// iOS Safari has no equivalent — we show manual instructions there instead.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SPEICHER_SCHLUESSEL = "dogity.pwa-hinweis.weggeklickt";

// Über der unteren Navigation (rund 4,3 rem hoch, plus Sicherheitsabstand am
// iPhone), sonst läge der Hinweis darüber und verdeckte "Profil". Den Abstand
// gibt es nur, wenn die Leiste wirklich gerendert wird (data-bottom-nav): Sie
// hängt in der App-Gruppe, dieser Hinweis dagegen im Root-Layout - auf Login-
// und Passwort-Seiten schwebte er sonst grundlos über dem Rand. Ab md gibt es
// die Leiste nicht mehr.
const POSITION =
  "fixed bottom-4 left-1/2 -translate-x-1/2 z-50 [body:has([data-bottom-nav])_&]:max-md:bottom-[calc(5rem+env(safe-area-inset-bottom))]";

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isInStandaloneMode() {
  return (
    ("standalone" in navigator && (navigator as { standalone?: boolean }).standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const t = useT();
  const { user } = useAuth();
  // Erst nach dem ersten gespeicherten Eintrag dieses Besuchs (siehe installations-moment.ts), kurz nach der Bestätigung.
  const [anbieten, setAnbieten] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Bereits installiert oder weggeklickt → nichts anzeigen.
    // Nur auf Handy und Tablet - am Rechner bietet der Browser das Installieren
    // selbst an, ein eigener Hinweis wäre dort nur Lärm.
    if (isInStandaloneMode() || warWeggeklickt(SPEICHER_SCHLUESSEL) || !istTouchGeraet()) return;

    let zeitgeber: number | undefined;
    const abmelden = beiGespeichert(() => {
      window.clearTimeout(zeitgeber);
      zeitgeber = window.setTimeout(() => setAnbieten(true), 5000);
    });

    function handlePrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handlePrompt);
    return () => {
      window.clearTimeout(zeitgeber);
      abmelden();
      window.removeEventListener("beforeinstallprompt", handlePrompt);
    };
  }, []);

  async function installAndroid() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      toast.success(t("App wird installiert."));
    }
    setDeferredPrompt(null);
  }

  function wegklicken() {
    merkeWeggeklickt(SPEICHER_SCHLUESSEL);
    setDismissed(true);
  }

  // Gäste nicht: Ihr Zugang endet nach Stunden, und die App vom Home-Bildschirm hätte ihn am iPhone gar nicht.
  if (dismissed || !anbieten || !user || istGastAdresse(user.email)) return null;

  if (deferredPrompt) {
    return (
      <div className={`${POSITION} flex items-center gap-3 rounded-xl border bg-background px-4 py-3 shadow-lg text-sm max-w-sm w-[calc(100%-2rem)]`}>
        <Download className="size-5 shrink-0 text-primary-text" />
        <span className="min-w-0 flex-1">{t("Als App installieren: auch ohne Netz da, mit Erinnerung ans nächste Training.")}</span>
        <Button size="sm" onClick={installAndroid}>
          {t("Installieren")}
        </Button>
        <button
          type="button"
          onClick={wegklicken}
          aria-label={t("Schließen")}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground coarse:size-11"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  // iOS kennt kein beforeinstallprompt - dort steht der Weg von Hand.
  if (isIos()) {
    return (
      <div className={`${POSITION} flex flex-col gap-2 rounded-xl border bg-background px-4 py-3 shadow-lg text-sm max-w-sm w-[calc(100%-2rem)]`}>
        <div className="flex items-center gap-2">
          <Download className="size-5 shrink-0 text-primary-text" />
          <span className="font-medium">{t("Als App installieren")}</span>
          <button
            type="button"
            onClick={wegklicken}
            aria-label={t("Schließen")}
            className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground coarse:size-11"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          {mitBausteinen(t("Damit Dogity auch ohne Netz da ist und dich ans nächste Training erinnern kann: Tippe auf {teilen} (meist im Menü neben der Adresse) und wähle {homebildschirm}, oft erst unter „Mehr anzeigen“."), {
            teilen: (
              <span className="font-medium text-foreground">
                {t("Teilen")}{" "}
                <svg
                  className="inline size-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
              </span>
            ),
            homebildschirm: (
              <span className="font-medium text-foreground">{t("„Zum Home-Bildschirm“")}</span>
            ),
          })}
        </p>
      </div>
    );
  }

  return null;
}
