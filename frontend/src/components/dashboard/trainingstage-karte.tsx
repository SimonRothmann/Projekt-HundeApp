"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, CalendarClock } from "lucide-react";
import { RhythmusAuswahl } from "@/components/dogs/rhythmus-auswahl";
import { TrainingstageKalender } from "@/components/dogs/trainingstage-kalender";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { rhythmusNutzlast } from "@/lib/merkzettel";
import { trainingstageSchluessel } from "@/lib/trainingstage";
import type { Dog } from "@/lib/types";
import { usePush } from "@/lib/use-push";
import { merkeWeggeklickt } from "@/lib/weggeklickt";

/**
 * "Wann trainiert ihr wieder?" nach dem ersten Training: Trainingstage wählen, dann erinnert Dogity. Ob die
 * Karte steht, entscheidet die Startseite (lib/trainingstage.ts).
 */
export function TrainingstageKarte({
  hund,
  onErledigt,
  onGespeichert,
}: {
  hund: Dog;
  /** Beantwortet (gespeichert oder "Nicht jetzt"): Die Karte verschwindet. */
  onErledigt: (dogId: string) => void;
  onGespeichert: () => Promise<void>;
}) {
  const t = useT();
  const { zustand, arbeitet, einschalten } = usePush();
  const [tage, setTage] = useState(0);
  const [stunde, setStunde] = useState<number | null>(null);
  const [speichert, setSpeichert] = useState(false);
  // Gespeichert, aber ohne Mitteilungen: Statt zu verschwinden bietet die Karte den Kalender an.
  const [ohnePush, setOhnePush] = useState(false);
  const nutzlast = rhythmusNutzlast(tage, stunde);

  async function erinnern() {
    if (!nutzlast) return;
    // Zuerst und ohne await davor: Safari fragt nur direkt aus dem Tipp nach der Erlaubnis.
    const push = zustand === "aus" ? einschalten().catch(() => false) : Promise.resolve(zustand === "an");
    setSpeichert(true);
    try {
      const mitPush = await push;
      await api.put(`/api/dogs/${hund.id}/trainingsrhythmus`, nutzlast);
      if (!mitPush) {
        setOhnePush(true);
        return;
      }
      toast.success(t("Gespeichert. Dogity meldet sich an euren Trainingstagen."));
      await fertig();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Der Rhythmus konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  async function fertig() {
    onErledigt(hund.id);
    await onGespeichert();
  }

  function nichtJetzt() {
    merkeWeggeklickt(trainingstageSchluessel(hund.id));
    onErledigt(hund.id);
  }

  if (ohnePush)
    return (
      <Card size="sm">
        <CardContent className="flex flex-col gap-3" role="status">
          <div className="flex items-start gap-2">
            <CalendarCheck className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="text-sm font-medium">{t("Eure Trainingstage stehen")}</h2>
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {t("Leg sie dir in den Kalender, dann erinnert dich dein Telefon auch, wenn Dogity zu ist.")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <TrainingstageKalender hund={hund} tage={tage} stunde={stunde} className="h-11 flex-1 sm:flex-none" onUebergeben={() => void fertig()} />
            <Button type="button" variant="ghost" className="h-11 flex-1 sm:flex-none" onClick={() => void fertig()}>
              {t("Brauche ich nicht")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-sm font-medium">{t("Wann trainiert ihr wieder?")}</h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {t("Such dir Tage aus, dann erinnert dich Dogity an euer Training mit {hund}.", { hund: hund.name })}
            </p>
          </div>
        </div>
        <RhythmusAuswahl id="trainingstage-stunde" tage={tage} stunde={stunde} ohneStunde={t("Uhrzeit egal")} onTage={setTage} onStunde={setStunde} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-11 flex-1 sm:flex-none" disabled={!nutzlast || speichert || arbeitet} onClick={erinnern}>
            {t("Erinnere mich")}
          </Button>
          <Button type="button" variant="ghost" className="h-11 flex-1 sm:flex-none" disabled={speichert} onClick={nichtJetzt}>
            {t("Nicht jetzt")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
