"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { katalogName } from "@/lib/katalog-name";
import { useSprache, useT } from "@/lib/i18n";
import { anteil, balkenKlasse, type Uebungsergebnisse } from "@/lib/einzelpunkte";
import { Zuklappbar } from "@/components/ui/zuklappbar";
import { cn } from "@/lib/utils";

/**
 * Die Punkte je Übung eines erreichten Ziels, aufklappbar unter dem Ergebnis, mit kleinem Balken je Übung.
 * Farbe trägt nie allein: Die Zahl "18 von 30" steht immer dabei. Geladen wird erst beim Aufklappen.
 */
export function EinzelpunkteAnzeige({ goalId }: { goalId: string }) {
  const t = useT();
  const sprache = useSprache();
  const [offen, setOffen] = useState(false);
  const [daten, setDaten] = useState<Uebungsergebnisse | null | undefined>(undefined);

  function umschalten() {
    const neu = !offen;
    setOffen(neu);
    if (neu && daten === undefined) {
      api.get<Uebungsergebnisse>(`/api/goals/${goalId}/uebungsergebnisse`).then(setDaten, () => setDaten(null));
    }
  }

  const punkte = new Map((daten?.punkte ?? []).map((p) => [p.regulationExerciseId, p.points]));
  const eingetragen = (daten?.uebungen ?? []).filter((u) => punkte.has(u.regulationExerciseId));

  return (
    <div className="flex min-w-0 flex-col">
      <button
        type="button"
        aria-expanded={offen}
        onClick={umschalten}
        className="-ml-2 flex min-h-8 items-center gap-1 self-start rounded-md px-2 text-xs text-muted-foreground coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50"
      >
        {t("Punkte je Übung")}
        <ChevronDown className={cn("size-3.5 transition-transform motion-reduce:transition-none", offen && "rotate-180")} aria-hidden />
      </button>
      <Zuklappbar offen={offen} className="flex min-w-0 flex-col gap-2 pt-1">
        {daten === undefined && <p className="text-xs text-muted-foreground">{t("Lädt…")}</p>}
        {daten !== undefined && eingetragen.length === 0 && (
          <p className="text-xs text-muted-foreground">{t("Noch keine Punkte je Übung eingetragen.")}</p>
        )}
        {eingetragen.map((u) => {
          const p = punkte.get(u.regulationExerciseId) ?? 0;
          const a = anteil(p, u.maxPoints);
          return (
            <div key={u.regulationExerciseId} className="flex min-w-0 flex-col gap-1">
              <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 [overflow-wrap:anywhere]">{katalogName({ name: u.name, nameEn: u.nameEn }, sprache)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{t("{punkte} von {max}", { punkte: p, max: u.maxPoints })}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className={cn("h-full rounded-full", balkenKlasse(a))} style={{ width: `${Math.round(a * 100)}%` }} />
              </div>
            </div>
          );
        })}
      </Zuklappbar>
    </div>
  );
}
