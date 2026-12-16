"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { katalogName } from "@/lib/katalog-name";
import { useSprache, useT } from "@/lib/i18n";
import { useSystemFeatures } from "@/lib/system-features";
import type { PruefungsUebung, PruefungsUebungsergebnisse, UebungPunkte } from "@/lib/einzelpunkte";

/**
 * Die Punkte je Übung eines Teams in einer Zeile pro Übung ("Sitz 25 von 30") und die Summe: bricht am
 * Telefon um statt breit zu scrollen und druckt sich wie die übrigen Angaben. Leer, wenn nichts eingetragen ist.
 */
export function EinzelpunkteZeile({ uebungen, punkte }: { uebungen: PruefungsUebung[]; punkte: UebungPunkte[] }) {
  const t = useT();
  const sprache = useSprache();
  const jeUebung = new Map(punkte.map((p) => [p.regulationExerciseId, p.points]));
  const eingetragen = uebungen.filter((u) => jeUebung.has(u.regulationExerciseId));
  if (eingetragen.length === 0) return null;
  const summe = eingetragen.reduce((s, u) => s + (jeUebung.get(u.regulationExerciseId) ?? 0), 0);
  return (
    <ul className="flex flex-col text-xs text-muted-foreground print:text-black" aria-label={t("Punkte je Übung")}>
      {eingetragen.map((u) => (
        <li key={u.regulationExerciseId} className="[overflow-wrap:anywhere]">
          {katalogName({ name: u.name, nameEn: u.nameEn }, sprache)}:{" "}
          <span className="tabular-nums">{t("{punkte} von {max}", { punkte: jeUebung.get(u.regulationExerciseId) ?? 0, max: u.maxPoints })}</span>
        </li>
      ))}
      <li className="font-medium">{t("Summe der Übungen {summe}", { summe })}</li>
    </ul>
  );
}

/**
 * Lädt die Punkte je Übung aller Teams eines Prüfungstags (nur in der Vorschau). `stand` ändert sich nach
 * jedem Speichern der Seite, damit neu geladen wird; schlägt der Abruf fehl, bleibt es still bei "keine".
 */
export function useEinzelpunkteJePruefung(clubId: string | null, examId: string, stand: unknown): PruefungsUebungsergebnisse | null {
  const vorschau = useSystemFeatures()?.vorschauVereinsleben === true;
  const [daten, setDaten] = useState<PruefungsUebungsergebnisse | null>(null);
  useEffect(() => {
    if (!vorschau || !clubId || !stand) return;
    let aktiv = true;
    api.get<PruefungsUebungsergebnisse>(`/api/clubs/${clubId}/exams/${examId}/uebungsergebnisse`).then(
      (d) => aktiv && setDaten(d),
      () => {},
    );
    return () => {
      aktiv = false;
    };
  }, [vorschau, clubId, examId, stand]);
  return daten;
}
