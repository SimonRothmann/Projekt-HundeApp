"use client";

import { CalendarCheck } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { AdminActiveDays } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Balkenzeile } from "@/components/admin/nutzung-balken";

/** Wie oft Konten aktiv waren: an wie vielen verschiedenen Tagen der letzten 30 Tage sie etwas angelegt haben. */
export function NutzungAktiveTageSection({ activeDays, gesamt }: { activeDays: AdminActiveDays; gesamt: number }) {
  const t = useT();
  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarCheck className="size-5 shrink-0" />
          {t("Wie oft aktiv")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("Verschiedene Tage in den letzten 30 Tagen, an denen ein Konto etwas angelegt hat. Ein einzelner Tag heißt meist: ausprobiert.")}
        </p>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3">
          <Balkenzeile label={t("an 4 oder mehr Tagen")} wert={activeDays.fourOrMoreDays} bezug={gesamt} hauptzeile />
          <Balkenzeile label={t("an 2 bis 3 Tagen")} wert={activeDays.twoToThreeDays} bezug={gesamt} hauptzeile />
          <Balkenzeile label={t("an einem Tag")} wert={activeDays.oneDay} bezug={gesamt} hauptzeile />
          <Balkenzeile label={t("gar nicht")} wert={activeDays.none} bezug={gesamt} hauptzeile />
        </ul>
      </CardContent>
    </Card>
  );
}
