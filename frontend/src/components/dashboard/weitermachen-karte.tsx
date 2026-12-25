"use client";

import Link from "next/link";
import { ChevronRight, History, Target } from "lucide-react";
import { ZielvorschlagZeile } from "@/components/onboarding/zielvorschlag-zeile";
import { Card, CardContent } from "@/components/ui/card";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { ortsformat } from "@/lib/ortsformat";
import type { Dog, LetztesTraining } from "@/lib/types";

/** Wie viele Übungen des letzten Trainings die Zeile nennt. */
const MAX_NAMEN = 3;

/**
 * "Weitermachen" für den zuletzt trainierten Hund ohne Ziel: was zuletzt dran war und der Zielvorschlag. Womit es
 * weitergeht, sagt "Training starten" direkt darüber.
 */
export function WeitermachenKarte({
  hund,
  training,
  mitHundName,
  mitZielvorschlag,
  onChanged,
}: {
  hund: Dog;
  training: LetztesTraining;
  mitHundName: boolean;
  mitZielvorschlag: boolean;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();

  const namen =
    training.exercises.slice(0, MAX_NAMEN).map((u) => katalogName(u, sprache)).join(", ") + (training.exercises.length > MAX_NAMEN ? " …" : "");
  const datum = new Date(`${training.date}T12:00:00`).toLocaleDateString(ortsformat(sprache), { day: "numeric", month: "numeric" });

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        <Link href={`/dogs/${hund.id}?tab=tagebuch&eintrag=${training.sessionId}`} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
          <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {mitHundName && `${hund.name} · `}
            {t("Zuletzt: {was}", { was: [namen, datum].filter(Boolean).join(" · ") })}
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        {mitZielvorschlag && (
          <ZielvorschlagZeile
            dogId={hund.id}
            hatZiel={false}
            ersatz={
              <Link href={`/dogs/${hund.id}#ziel-setzen`} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
                <Target className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">{t("Prüfungsziel setzen")}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            }
            onChanged={onChanged}
          />
        )}
      </CardContent>
    </Card>
  );
}
