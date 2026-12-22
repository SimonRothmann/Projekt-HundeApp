"use client";

import type { Goal } from "@/lib/types";
import { pruefungInLaeufigkeit, type Laeufigkeitsschaetzung } from "@/lib/laeufigkeit";
import { tagAlsDatum } from "@/lib/kalendertag";
import { ortsformat } from "@/lib/ortsformat";
import { useSprache, useT } from "@/lib/i18n";

/** Die Schätzung der nächsten Läufigkeit: eine ruhige Zeile, kein Alarm. */
export function NaechsteLaeufigkeit({ schaetzung, goals, heute }: { schaetzung: Laeufigkeitsschaetzung; goals: Goal[]; heute: string }) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const datum = (iso: string, mitJahr = true) =>
    tagAlsDatum(iso).toLocaleDateString(ort, { day: "numeric", month: "long", year: mitJahr ? "numeric" : undefined });
  const { von, bis, anzahl, eigeneAbstaende } = schaetzung;
  const pruefung = pruefungInLaeufigkeit(schaetzung, goals, heute);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-sm">
        {t("Nächste Läufigkeit: Beginn etwa {von} bis {bis}", { von: datum(von, von.slice(0, 4) !== bis.slice(0, 4)), bis: datum(bis) })}
      </p>
      <p className="text-xs text-muted-foreground">
        {eigeneAbstaende
          ? t("Schätzung aus {n} eingetragenen Läufigkeiten.", { n: anzahl })
          : t("Grobe Schätzung: Im Schnitt vergehen sechs bis sieben Monate. Mit jedem Eintrag wird es genauer.")}
      </p>
      {pruefung && (
        <p className="text-sm">
          {t("Dein Prüfungstermin am {datum} kann in diese Läufigkeit fallen. Frag früh beim Verein nach, ob läufige Hündinnen starten dürfen.", { datum: datum(pruefung) })}
        </p>
      )}
    </div>
  );
}
