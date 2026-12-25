"use client";

import { useCallback } from "react";
import { ladeHundebild } from "@/components/dogs/dog-avatar";
import { BildTeilen } from "@/components/ui/bild-teilen";
import { api } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { datumKurz, pruefungsName, punkteText } from "@/lib/pruefung";
import { zeichnePruefungsbild } from "@/lib/pruefungs-bild";
import type { Goal, TrainingSession } from "@/lib/types";

/** Ab hier erzählt die Zahl der Trainings etwas; darunter wirkt sie wie ein Vorwurf. */
const WEG_AB_TRAININGS = 5;

async function alsBild(adresse: string | null): Promise<HTMLImageElement | null> {
  if (!adresse) return null;
  const bild = new Image();
  bild.src = adresse;
  return bild.decode().then(
    () => bild,
    () => null,
  );
}

/** Die bestandene Prüfung als Bild zum Weitergeben: Foto, Prüfung, Punkte und wie viele Trainings dahinterstecken. */
export function PruefungTeilen({ goal, hundName, knopf, hoeheVh }: { goal: Goal; hundName: string; knopf?: "default" | "outline"; hoeheVh?: number }) {
  const t = useT();
  const sprache = useSprache();
  const { dogId, examDate, examScore, maxPoints } = goal;
  const pruefung = pruefungsName(goal, sprache);

  const zeichne = useCallback(
    async (ctx: CanvasRenderingContext2D, schrift: string) => {
      const [foto, trainings] = await Promise.all([
        ladeHundebild(dogId).then(alsBild),
        // Ohne Netz fehlt nur die Zeile mit dem Weg.
        api.get<TrainingSession[]>(`/api/trainings?dogId=${dogId}`).catch(() => []),
      ]);
      const anzahl = trainings.filter((s) => !examDate || s.date <= examDate).length;
      zeichnePruefungsbild(
        ctx,
        {
          foto,
          hund: hundName,
          pruefung: t("{pruefung} bestanden", { pruefung }),
          zeilen: [examScore != null ? punkteText(t, examScore, maxPoints) : null, examDate ? datumKurz(examDate, sprache) : null].filter((z) => z !== null),
          weg: anzahl >= WEG_AB_TRAININGS ? t("{n} Trainings bis zur Prüfung", { n: anzahl }) : null,
        },
        schrift,
      );
    },
    [dogId, examDate, examScore, maxPoints, hundName, pruefung, sprache, t],
  );

  return <BildTeilen zeichne={zeichne} dateiname={`dogity-pruefung-${examDate ?? "bestanden"}.png`} alt={t("Vorschau des Prüfungsbilds")} knopf={knopf} hoeheVh={hoeheVh} />;
}
