"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { katalogName } from "@/lib/katalog-name";
import { useSprache, useT } from "@/lib/i18n";
import { abweichungHinweis, summeEinzelpunkte, type EinzelpunkteWerte, type PruefungsUebung } from "@/lib/einzelpunkte";
import { Input } from "@/components/ui/input";
import { Zuklappbar } from "@/components/ui/zuklappbar";
import { cn } from "@/lib/utils";

/**
 * "Punkte je Übung (freiwillig)": aufklappbar unter dem Gesamtergebnis, je Übung ein Zahlenfeld mit
 * Höchstwert und die laufende Summe. Die eine Eingabe für die eigene Leistung und die Vereinsprüfung.
 */
export function EinzelpunkteFelder({
  uebungen,
  werte,
  onChange,
  gesamt,
  idPrefix,
}: {
  uebungen: PruefungsUebung[];
  werte: EinzelpunkteWerte;
  onChange: (werte: EinzelpunkteWerte) => void;
  /** Das eingetragene Gesamtergebnis (für den Hinweis bei Abweichung); null = leer. */
  gesamt: number | null;
  idPrefix: string;
}) {
  const t = useT();
  const sprache = useSprache();
  const [offen, setOffen] = useState(Object.keys(werte).length > 0);
  if (uebungen.length === 0) return null;

  const summe = summeEinzelpunkte(werte, uebungen);
  const hinweis = abweichungHinweis(t, summe, gesamt);
  const hoechstsumme = uebungen.reduce((s, u) => s + u.maxPoints, 0);

  return (
    <div className="flex min-w-0 flex-col">
      <button
        type="button"
        aria-expanded={offen}
        aria-controls={`${idPrefix}-einzelpunkte`}
        onClick={() => setOffen(!offen)}
        className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded-md px-2 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50"
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">{t("Punkte je Übung (freiwillig)")}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", offen && "rotate-180")} aria-hidden />
      </button>
      <Zuklappbar offen={offen} id={`${idPrefix}-einzelpunkte`} className="flex min-w-0 flex-col gap-2 pt-1">
        {uebungen.map((u) => (
          <div key={u.regulationExerciseId} className="flex min-w-0 items-center gap-2">
            <label htmlFor={`${idPrefix}-${u.regulationExerciseId}`} className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
              {katalogName({ name: u.name, nameEn: u.nameEn }, sprache)}
            </label>
            <Input
              id={`${idPrefix}-${u.regulationExerciseId}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={u.maxPoints}
              value={werte[u.regulationExerciseId] ?? ""}
              onChange={(e) => onChange({ ...werte, [u.regulationExerciseId]: e.target.value })}
              className="w-20 min-w-0 coarse:h-11"
            />
            <span className="w-16 shrink-0 text-sm text-muted-foreground">{t("von {max}", { max: u.maxPoints })}</span>
          </div>
        ))}
        <p className="text-sm font-medium" aria-live="polite">
          {t("Summe {summe} von {max}", { summe: summe.summe, max: hoechstsumme })}
        </p>
        {hinweis && <p className="text-sm text-warnung-text">{hinweis}</p>}
      </Zuklappbar>
    </div>
  );
}
