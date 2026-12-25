"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RhythmusAuswahl } from "@/components/dogs/rhythmus-auswahl";
import { TrainingstageKalender } from "@/components/dogs/trainingstage-kalender";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { rhythmusNutzlast } from "@/lib/merkzettel";

type Rhythmus = { days: number; hour: number | null };

/** "Trainingstage" unter "Verwalten": die gespeicherten Tage ändern oder entfernen. Geladen beim Aufklappen. */
export function TrainingstageSection({ dogId, hundName }: { dogId: string; hundName: string }) {
  const t = useT();
  const [gespeichert, setGespeichert] = useState<Rhythmus | null>(null);
  const [tage, setTage] = useState(0);
  const [stunde, setStunde] = useState<number | null>(null);
  const [ladefehler, setLadefehler] = useState(false);
  const [speichert, setSpeichert] = useState(false);
  const nutzlast = rhythmusNutzlast(tage, stunde);

  function uebernehmen(wert: Rhythmus) {
    setGespeichert(wert);
    setTage(wert.days);
    setStunde(wert.hour);
  }

  useEffect(() => {
    let abgebrochen = false;
    api.get<Rhythmus>(`/api/dogs/${dogId}/trainingsrhythmus`).then(
      (wert) => {
        if (!abgebrochen) uebernehmen(wert);
      },
      () => {
        if (!abgebrochen) setLadefehler(true);
      },
    );
    return () => {
      abgebrochen = true;
    };
  }, [dogId]);

  async function aendern(aktion: () => Promise<unknown>, neu: Rhythmus, meldung: string) {
    setSpeichert(true);
    try {
      await aktion();
      uebernehmen(neu);
      toast.success(meldung);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Der Rhythmus konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  if (ladefehler) return <p role="alert" className="text-sm text-muted-foreground">{t("Die Trainingstage konnten nicht geladen werden.")}</p>;
  if (!gespeichert) return <p role="status" className="text-sm text-muted-foreground">{t("Lädt…")}</p>;

  return (
    <div className="flex flex-col gap-3">
      <RhythmusAuswahl id="verwalten-stunde" tage={tage} stunde={stunde} ohneStunde={t("Uhrzeit egal")} onTage={setTage} onStunde={setStunde} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="min-h-11"
          disabled={!nutzlast || speichert}
          onClick={() =>
            nutzlast &&
            aendern(() => api.put(`/api/dogs/${dogId}/trainingsrhythmus`, nutzlast), nutzlast, t("Gespeichert. Danach richtet sich die Erinnerung."))
          }
        >
          {t("Speichern")}
        </Button>
        {gespeichert.days > 0 && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={speichert}
            onClick={() => aendern(() => api.delete(`/api/dogs/${dogId}/trainingsrhythmus`), { days: 0, hour: null }, t("Trainingstage entfernt."))}
          >
            {t("Keine festen Tage")}
          </Button>
        )}
      </div>
      {gespeichert.days > 0 && (
        <TrainingstageKalender hund={{ id: dogId, name: hundName }} tage={gespeichert.days} stunde={gespeichert.hour} variant="outline" className="min-h-11 self-start" />
      )}
    </div>
  );
}
