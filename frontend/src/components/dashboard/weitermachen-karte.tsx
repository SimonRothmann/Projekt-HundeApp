"use client";

import Link from "next/link";
import { ChevronRight, History, Target } from "lucide-react";
import { ZielvorschlagZeile } from "@/components/onboarding/zielvorschlag-zeile";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { ortsformat } from "@/lib/ortsformat";
import type { Dog, LetztesTraining, Sport } from "@/lib/types";
import { useEinstiegsUebungen } from "@/lib/use-eintragen-daten";

export type Vorwahl = { id: string; name: string; nameEn: string | null };

/** Wie viele Übungen "Weiter mit" anbietet. */
const MAX_VORSCHLAEGE = 2;
/** Wie viele Übungen des letzten Trainings die Zeile nennt. */
const MAX_NAMEN = 3;

/**
 * "Weitermachen" für den zuletzt trainierten Hund ohne Ziel: was zuletzt dran war, womit es weitergeht und
 * der Zielvorschlag. Was nicht bekannt ist (keine Sportart, offline), fehlt - dann bleibt eine Zeile.
 */
export function WeitermachenKarte({
  hund,
  training,
  sportarten,
  mitHundName,
  mitZielvorschlag,
  onEintragen,
  onChanged,
}: {
  hund: Dog;
  training: LetztesTraining;
  sportarten: readonly Sport[];
  mitHundName: boolean;
  mitZielvorschlag: boolean;
  onEintragen: (dogId: string, uebung: Vorwahl) => void;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const gruppen = useEinstiegsUebungen(hund.id, sportarten, true);
  const dagewesen = new Set(training.exercises.map((u) => u.exerciseId));
  const vorschlaege = gruppen
    .flatMap((gruppe) => gruppe.uebungen)
    .filter((u, i, alle) => !dagewesen.has(u.exerciseId) && alle.findIndex((a) => a.exerciseId === u.exerciseId) === i)
    .slice(0, MAX_VORSCHLAEGE);

  const namen =
    training.exercises.slice(0, MAX_NAMEN).map((u) => katalogName(u, sprache)).join(", ") + (training.exercises.length > MAX_NAMEN ? " …" : "");
  const datum = new Date(`${training.date}T12:00:00`).toLocaleDateString(ortsformat(sprache), { day: "numeric", month: "numeric" });

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        {vorschlaege.length > 0 && (
          <h2 className="text-sm font-medium [overflow-wrap:anywhere]">
            {mitHundName ? t("Weitermachen mit {hund}", { hund: hund.name }) : t("Weitermachen")}
          </h2>
        )}
        <Link href={`/dogs/${hund.id}?tab=tagebuch&eintrag=${training.sessionId}`} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
          <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {/* Ohne Überschrift (eine Zeile) nennt die Zeile selbst den Hund. */}
            {mitHundName && vorschlaege.length === 0 && `${hund.name} · `}
            {t("Zuletzt: {was}", { was: [namen, datum].filter(Boolean).join(" · ") })}
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        {vorschlaege.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("Weiter mit")}>
            <span className="text-sm text-muted-foreground" aria-hidden>
              {t("Weiter mit")}
            </span>
            {vorschlaege.map((u) => (
              <Chip key={u.exerciseId} onClick={() => onEintragen(hund.id, { id: u.exerciseId, name: u.exerciseName, nameEn: u.exerciseNameEn ?? null })}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{katalogName({ name: u.exerciseName, nameEn: u.exerciseNameEn }, sprache)}</span>
              </Chip>
            ))}
          </div>
        )}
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
