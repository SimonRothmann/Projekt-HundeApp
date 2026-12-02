"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { GroupTrainingSession } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/** Wofür eine Änderung an einem Serientermin gilt (Vorschau Vereinsleben). */
export type SerienUmfangWert = "einzeln" | "folgende";

/** Die Wahl "Nur dieser Termin" / "Dieser und alle folgenden" als Radio-Gruppe (Standard: nur dieser). */
export function SerienUmfang({ wert, onChange, name }: { wert: SerienUmfangWert; onChange: (wert: SerienUmfangWert) => void; name: string }) {
  const t = useT();
  const optionen: [SerienUmfangWert, string][] = [
    ["einzeln", t("Nur dieser Termin")],
    ["folgende", t("Dieser und alle folgenden")],
  ];
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="mb-0.5 text-xs font-medium">{t("Gilt für")}</legend>
      {optionen.map(([w, label]) => (
        <label key={w} className="flex min-h-9 min-w-0 items-center gap-2 text-sm coarse:min-h-11">
          <input type="radio" name={name} className="size-5 shrink-0 accent-primary" checked={wert === w} onChange={() => onChange(w)} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Absagen eines Serientermins: die Wahl "nur dieser" / "dieser und alle folgenden", dann bestätigen. */
export function SerieAbsagenSheet({
  termin,
  datum,
  open,
  onOpenChange,
  onBestaetigt,
}: {
  termin: GroupTrainingSession;
  /** Der Tag des Termins, schon in der Sprache der Person geschrieben. */
  datum: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBestaetigt: (umfang: SerienUmfangWert) => void;
}) {
  const t = useT();
  const [umfang, setUmfang] = useState<SerienUmfangWert>("einzeln");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton={false} className="gap-0 rounded-t-xl p-0">
        <SheetHeader className="p-4 pb-2">
          <SheetTitle className="text-lg [overflow-wrap:anywhere]">{t("Termin am {datum} absagen?", { datum })}</SheetTitle>
          <SheetDescription>
            {t("Mitglieder sehen die Absage.")} {t("{n} weitere Termine der Serie folgen.", { n: termin.seriesFollowingCount ?? 0 })}
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-2">
          <SerienUmfang wert={umfang} onChange={setUmfang} name="serie-absagen" />
        </div>
        <div className="flex gap-2 border-t bg-popover p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <Button type="button" variant="destructive" onClick={() => { onOpenChange(false); onBestaetigt(umfang); }}>{t("Absagen")}</Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{t("Abbrechen")}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
