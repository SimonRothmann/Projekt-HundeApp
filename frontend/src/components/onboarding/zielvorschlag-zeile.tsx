"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CircleCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { ZIELVORSCHLAG_TAGE, zielvorschlag } from "@/lib/erststart";
import { heuteIso, plusTage } from "@/lib/kalendertag";
import { ordnungenPfad } from "@/lib/katalog-land";
import { katalogName } from "@/lib/katalog-name";
import { VORGABE_LAND } from "@/lib/i18n/laender";
import { usePreferences } from "@/lib/preferences-context";
import { ladeSportarten } from "@/lib/sportarten";
import type { Goal, Regulation } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useSprache, useT } from "@/lib/i18n";

/**
 * "{Einstiegsprüfung} als Ziel in 12 Wochen?" - ein Tipp legt Ziel und Plan an. Nur ohne Ziel und mit bekannter
 * Sportart (Profil); sonst, oder wenn etwas nicht lädt, fehlt die Zeile.
 */
export function ZielvorschlagZeile({
  dogId,
  hatZiel,
  ersatz = null,
  onChanged,
}: {
  dogId: string;
  hatZiel: boolean;
  /** Steht statt des Vorschlags, wenn es keinen gibt. */
  ersatz?: ReactNode;
  /** Das Ziel ist angelegt: Die Startseite lädt neu (die Zielkarte mit dem Plan erscheint). */
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const { preferences } = usePreferences();
  const land = preferences.country ?? VORGABE_LAND;
  const profilSportIds = preferences.sportIds;
  // undefined, solange geladen wird.
  const [vorschlag, setVorschlag] = useState<ReturnType<typeof zielvorschlag> | undefined>(profilSportIds.length === 0 ? null : undefined);
  const [laeuft, setLaeuft] = useState(false);
  // Bleibt stehen, auch wenn der Server-Status nach dem Anlegen schon "hat Ziel" sagt.
  const [gesetzt, setGesetzt] = useState(false);

  useEffect(() => {
    if (hatZiel || profilSportIds.length === 0) return;
    let abgebrochen = false;
    (async () => {
      try {
        const [sportarten, listen] = await Promise.all([
          ladeSportarten(),
          Promise.all(profilSportIds.map((id) => api.get<Regulation[]>(ordnungenPfad(id, land)))),
        ]);
        if (!abgebrochen) setVorschlag(zielvorschlag(profilSportIds, sportarten, Object.fromEntries(profilSportIds.map((id, i) => [id, listen[i]]))));
      } catch {
        if (!abgebrochen) setVorschlag(null);
      }
    })();
    return () => {
      abgebrochen = true;
    };
  }, [hatZiel, profilSportIds, land]);

  async function zielSetzen() {
    if (!vorschlag) return;
    setLaeuft(true);
    try {
      await api.post<Goal>("/api/goals", {
        dogId,
        sportId: vorschlag.sport.id,
        regulationId: vorschlag.ordnung.id,
        targetDate: plusTage(heuteIso(), ZIELVORSCHLAG_TAGE),
        notes: null,
        isCustom: false,
      });
      setGesetzt(true);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Ziel konnte nicht angelegt werden."));
    } finally {
      setLaeuft(false);
    }
  }

  if (gesetzt) {
    return (
      <div className="flex flex-col gap-1" role="status">
        <p className="flex items-start gap-2 text-sm font-medium">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{t("Ziel gesetzt – dein Trainingsplan steht.")}</span>
        </p>
        <Link href={`/dogs/${dogId}?tab=plan`} className="flex min-h-11 items-center self-start text-sm text-primary-text underline-offset-4 hover:underline">
          {t("Zum Trainingsplan")}
        </Link>
      </div>
    );
  }
  if (hatZiel || vorschlag === undefined) return null;
  if (vorschlag === null) return ersatz;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1 basis-48 text-sm [overflow-wrap:anywhere]">
        {t("{ordnung} als Ziel in 12 Wochen?", { ordnung: katalogName(vorschlag.ordnung, sprache) })}
      </p>
      <Button type="button" size="sm" variant="ghost" className="text-primary-text coarse:min-h-11" disabled={laeuft} onClick={zielSetzen}>
        {laeuft ? t("Wird generiert…") : t("Ziel setzen")}
      </Button>
    </div>
  );
}
