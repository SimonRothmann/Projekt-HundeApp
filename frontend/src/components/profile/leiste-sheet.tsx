"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useT } from "@/lib/i18n";
import { MAX_WAEHLBAR, WAEHLBAR, leistenEintraege, verfuegbareEintraege, type LeistenKontext, type LeistenSchluessel } from "@/lib/leiste";
import { usePreferences } from "@/lib/preferences-context";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { Button } from "@/components/ui/button";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SchalterZeile } from "@/components/ui/switch";
import { ListenGruppe } from "@/components/profile/einstellungs-liste";

const TITEL: Record<LeistenSchluessel, string> = {
  hunde: uebersetzbar("Hunde"),
  verein: uebersetzbar("Verein"),
  trainer: uebersetzbar("Trainer"),
  statistiken: uebersetzbar("Statistiken"),
  admin: uebersetzbar("Admin"),
};

/** Die Kontextwerte der Leiste aus Konto und Einstellungen - eine Stelle für Profilzeile und Sheet. */
export function useLeistenKontext(vorschau: boolean): LeistenKontext {
  const { user, isTrainer, clubMember } = useAuth();
  const { moduleEnabled } = usePreferences();
  return { vorschau, clubMember, istTrainer: isTrainer, istAdmin: !!user?.roles.includes("ADMIN"), modulAn: moduleEnabled };
}

/**
 * "Untere Leiste": je wählbarem Eintrag ein Schalter. Home und Profil sind immer da; zusammen sind es
 * höchstens sechs Einträge, bei vier gewählten sind die übrigen Schalter gesperrt. Gespeichert wird je
 * Konto (gilt auf jedem Gerät); "Zurück zur Vorgabe" löscht die Auswahl.
 */
export function LeisteSheet({ offen, onSchliessen, kontext }: { offen: boolean; onSchliessen: () => void; kontext: LeistenKontext }) {
  const t = useT();
  const { preferences, reload } = usePreferences();
  const [speichert, setSpeichert] = useState(false);

  const gewaehlt = leistenEintraege(kontext, preferences.bottomNavItems);
  const angebot = verfuegbareEintraege(kontext);
  const voll = gewaehlt.length >= MAX_WAEHLBAR;

  async function speichern(items: LeistenSchluessel[] | null) {
    setSpeichert(true);
    try {
      await api.put("/api/preferences/bottom-nav", { items });
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Einstellung konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  function umschalten(schluessel: LeistenSchluessel, an: boolean) {
    const neu = WAEHLBAR.filter((s) => (s === schluessel ? an : gewaehlt.includes(s)));
    void speichern(neu);
  }

  return (
    <Sheet open={offen} onOpenChange={(n) => !n && onSchliessen()}>
      <BottomSheetContent>
        <SheetHeader>
          <SheetTitle>{t("Untere Leiste")}</SheetTitle>
          <SheetDescription>
            {t("Welche Bereiche am Telefon unten stehen. Home und Profil sind immer dabei, dazu höchstens vier weitere.")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <ListenGruppe>
            {angebot.map((s) => {
              const an = gewaehlt.includes(s);
              return (
                <SchalterZeile key={s} an={an} disabled={speichert || (!an && voll)} onChange={(neuAn) => umschalten(s, neuAn)} titel={t(TITEL[s])} />
              );
            })}
          </ListenGruppe>
          {voll && <p className="text-sm text-muted-foreground">{t("Die Leiste ist voll. Schalte einen Eintrag aus, um einen anderen zu wählen.")}</p>}
          {preferences.bottomNavItems !== null && (
            <Button variant="ghost" size="sm" className="self-start coarse:min-h-11" disabled={speichert} onClick={() => void speichern(null)}>
              {t("Zurück zur Vorgabe")}
            </Button>
          )}
        </div>
      </BottomSheetContent>
    </Sheet>
  );
}
