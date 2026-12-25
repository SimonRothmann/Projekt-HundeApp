"use client";

import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { STUNDEN, WOCHENTAGE, stundeText, tagGewaehlt } from "@/lib/erinnerungen";
import { schalteTag } from "@/lib/merkzettel";
import { useT } from "@/lib/i18n";

/** Wochentage als Chips (alle sieben in einer Zeile, auch bei 375 px) und Uhrzeit wahlweise - gemeinsam für Merken-Fenster, Startseite und "Verwalten". */
export function RhythmusAuswahl({
  id,
  tage,
  stunde,
  ohneStunde,
  onTage,
  onStunde,
}: {
  /** Id des Uhrzeit-Felds, damit sich zwei Auswahlen auf einer Seite nicht ins Gehege kommen. */
  id: string;
  tage: number;
  stunde: number | null;
  /** Beschriftung der Wahl "keine feste Uhrzeit" (schon übersetzt). */
  ohneStunde: string;
  onTage: (tage: number) => void;
  onStunde: (stunde: number | null) => void;
}) {
  const t = useT();
  return (
    <>
      <div role="group" aria-label={t("Wochentage")} className="grid max-w-sm grid-cols-7 gap-1">
        {WOCHENTAGE.map((tag) => (
          <Chip
            key={tag.bit}
            gewaehlt={tagGewaehlt(tage, tag.bit)}
            aria-label={t(tag.lang)}
            onClick={() => onTage(schalteTag(tage, tag.bit))}
            className="h-11 justify-center px-0 text-center"
          >
            {t(tag.kurz)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {t("Uhrzeit")}
        </Label>
        <select
          id={id}
          value={stunde === null ? "" : String(stunde)}
          onChange={(e) => onStunde(e.target.value === "" ? null : Number(e.target.value))}
          className="h-11 w-40 max-w-full rounded-md border border-input bg-transparent px-3 text-base md:text-sm"
        >
          <option value="">{ohneStunde}</option>
          {STUNDEN.map((h) => (
            <option key={h} value={h}>
              {stundeText(h)}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
