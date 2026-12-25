"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { MODULE, type UserPreferences } from "@/lib/types";
import { VORGABE_LAND } from "@/lib/i18n/laender";
import { bestimmeSchriftgroesse, wendeSchriftgroesseAn } from "@/lib/schriftgroesse";
import { wendeFarbsicherAn } from "@/lib/farbsicher";
import { useAuth } from "@/lib/auth-context";
import { VORGABE_STUNDE, VORGABE_TAGE } from "@/lib/erinnerungen";
import { geraeteZeitzone, mussMelden } from "@/lib/zeitzone";

/**
 * Die persönlichen Einstellungen an einer Stelle, damit nicht jede
 * Komponente sie einzeln holt (siehe docs/VERBAENDE_SPRACHEN_MODULE.md).
 *
 * Die Vorgabe ist bewusst "alles an": Solange die Einstellungen noch nicht
 * geladen sind, verhält sich die App wie bisher. Das ist wichtiger als es
 * klingt - andersherum würde bei jedem Seitenaufbau kurz die halbe App
 * fehlen und dann aufpoppen.
 */
type PreferencesValue = {
  preferences: UserPreferences;
  /** Ob ein Modul angezeigt werden soll. Unbekannte Module gelten als an. */
  moduleEnabled: (key: string) => boolean;
  /** Nach dem Speichern aufrufen, damit die Oberfläche sofort nachzieht. */
  reload: () => Promise<void>;
};

const VORGABE: UserPreferences = {
  locale: null,
  country: null,
  fontScale: null,
  disabledModules: [],
  sportIds: [],
  emailNotifications: true,
  reminderSessions: true,
  reminderTracks: true,
  reminderTrainerSummary: true,
  reminderHealth: true,
  reminderTrainingNotes: true,
  reminderTrainingDays: true,
  reminderWeeklyReview: true,
  trainerSummaryDays: VORGABE_TAGE,
  trainerSummaryHour: VORGABE_STUNDE,
  stepLengthCm: null,
  colorSafe: false,
  timeZone: null,
  bottomNavItems: null,
};

const PreferencesContext = createContext<PreferencesValue | undefined>(undefined);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(VORGABE);

  const reload = useCallback(async () => {
    try {
      // Über die Vorgabe gelegt: Fehlt dem Stand vom Server ein Feld (Wechsel zwischen zwei
      // Fassungen), gilt dort die Vorgabe statt "undefined".
      const geladen = { ...VORGABE, ...(await api.get<UserPreferences>("/api/preferences")) };
      setPreferences(geladen);

      // Die Zeitzone des Geräts melden, wenn sie vom Gespeicherten abweicht: Der Server rechnet "heute" und
      // die Erinnerungszeiten der Person in ihr. Nur nach einem geglückten Abruf (sonst "abweichend" bei
      // jedem Netzfehler) und still - offline oder bei einem Fehler klappt es beim nächsten Start.
      const zone = geraeteZeitzone();
      if (mussMelden(geladen.timeZone, zone)) {
        api
          .put("/api/preferences/time-zone", { timeZone: zone })
          .then(() => setPreferences((p) => ({ ...p, timeZone: zone })))
          .catch(() => {});
      }
    } catch {
      // Einstellungen sind Beiwerk: Fällt der Abruf aus (offline, Serverfehler),
      // bleibt es bei "alles an" statt bei einer halben App.
      setPreferences(VORGABE);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      // Abmelden: zurück auf die Vorgabe, sonst behielte der nächste Nutzer
      // am selben Gerät die Modulauswahl seines Vorgängers.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreferences(VORGABE);
      return;
    }
    // Initialer Datenabruf nach Anmeldung (externe Quelle: REST API).
    void reload();
  }, [user, reload]);

  // Die Schriftgröße auf das Wurzelelement legen, sobald sie vom Server da
  // ist. Ohne Anmeldung passiert hier nichts: Auf einer öffentlichen Seite
  // bliebe sonst die Vorgabe stehen und würde zurückdrehen, was das
  // Startskript aus dem Zwischenspeicher schon richtig gesetzt hat.
  useEffect(() => {
    if (!user) return;
    wendeSchriftgroesseAn(bestimmeSchriftgroesse(preferences.fontScale));
  }, [user, preferences.fontScale]);

  // Ebenso die farbsichere Darstellung: Attribut am Wurzelelement, Zwischenspeicher fürs nächste Zeichnen.
  useEffect(() => {
    if (!user) return;
    wendeFarbsicherAn(preferences.colorSafe);
  }, [user, preferences.colorSafe]);

  const value = useMemo<PreferencesValue>(
    () => ({
      preferences,
      moduleEnabled: (key: string) => {
        if (preferences.disabledModules.includes(key)) return false;

        // Die Sachkunde ist der Fragenkatalog des SWHV - ein deutsches
        // Angebot. Wer einen anderen Geltungsbereich gewählt hat, bekommt
        // sie gar nicht erst angeboten.
        //
        // Bewusst an das LAND geknüpft und nicht an die Sprache, obwohl der
        // erste Entwurf das so vorsah: Wer in Deutschland lebt und die App
        // auf Englisch nutzt, macht trotzdem die deutsche BH und braucht
        // genau diese Fragen. Umgekehrt hilft der SWHV-Katalog in Österreich
        // auch auf Deutsch nicht weiter.
        if (key === MODULE.sachkunde) return (preferences.country ?? VORGABE_LAND) === VORGABE_LAND;

        return true;
      },
      reload,
    }),
    [preferences, reload],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferences muss innerhalb von PreferencesProvider verwendet werden.");
  return context;
}
