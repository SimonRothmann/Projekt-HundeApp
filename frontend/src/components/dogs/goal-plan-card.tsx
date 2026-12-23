"use client";

import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import type { Goal, NextStage, TrainingPlanItem } from "@/lib/types";
import { computeCurrentWeek, groupByWeek, istPausenwoche } from "@/lib/trainingsplan";
import { laufschemaZu } from "@/lib/laufschema";
import { stufeZu } from "@/lib/vierkampf";
import { pruefungsName, restzeitText, tageBisPruefung } from "@/lib/pruefung";
import type { EintragEntwurf } from "@/lib/probepruefung";
import { GoalManageSheet } from "@/components/dogs/goal-manage-sheet";
import { PruefungsreifeKarte } from "@/components/dogs/pruefungsreife-karte";
import { PlanWeekList } from "@/components/dogs/plan-week-list";
import { Probepruefung } from "@/components/dogs/probepruefung";
import { ZieldatumHinweis } from "@/components/dogs/zieldatum-hinweis";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calculator, Check, Pencil, Route, UserCog } from "lucide-react";
import { toast } from "sonner";

import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { tagAlsDatum } from "@/lib/kalendertag";
import { cn } from "@/lib/utils";

const statusLabel: Record<Goal["status"], string> = { 0: uebersetzbar("Aktiv"), 1: uebersetzbar("Erreicht"), 2: uebersetzbar("Beendet") };
const statusVariant: Record<Goal["status"], "default" | "secondary" | "outline"> = { 0: "default", 1: "secondary", 2: "outline" };

/**
 * Ein einzelnes Ziel mit seinem Wochenplan.
 *
 * Die Karte ist standardmäßig zum Lesen und Abhaken da: Prüfung und Restzeit,
 * die laufende Woche mit Fortschritt und die Übungen, ein Tipp öffnet das
 * Eintragen-Fenster. Umbauen (Trainingstage, Neu generieren, Übungen ändern oder
 * entfernen) steht hinter "Plan bearbeiten", alles am Ziel selbst hinter dem
 * Menü "Ziel verwalten". Früher stand die Karte dauerhaft im Bearbeitungsmodus -
 * mit mehr als zwanzig Tippzielen für vier Übungen.
 *
 * Jede Karte hält ihren eigenen Zustand, es gibt keine ziel-übergreifende
 * Kopplung. onChanged lädt die Ziele der Seite neu, sobald sich am
 * Plan/Fortschritt etwas ändert.
 */
export function GoalPlanCard({
  goal,
  dogName,
  onEintragen,
  onProbe,
  onChanged,
  onFolgeziel,
}: {
  goal: Goal;
  dogName: string;
  /** Eine Planübung wurde angetippt: das Eintragen-Fenster mit ihr öffnen. */
  onEintragen: (item: TrainingPlanItem) => void;
  /** Eine Probeprüfung ist durch: das Eintragen-Fenster mit ihrem Ergebnis öffnen. */
  onProbe: (entwurf: EintragEntwurf) => void;
  onChanged: () => Promise<void>;
  onFolgeziel?: (stufe: NextStage) => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const ort = ortsformat(sprache);
  const [bearbeiten, setBearbeiten] = useState(false);
  const [switchingAuto, setSwitchingAuto] = useState(false);

  const aktiv = goal.status === 0;
  const laufschema = laufschemaZu(goal.regulationName);
  const vierkampf = stufeZu(goal.regulationName);
  const weeks = goal.trainingPlan ? groupByWeek(goal.trainingPlan.items) : [];
  // Aktuelle Trainingswoche kalendarisch bestimmen: Woche 1 beginnt mit der
  // Plan-Erstellung (generatedAt), danach zählt jede angebrochene 7-Tage-Woche
  // hoch. Nur die aktuelle Woche ist standardmäßig aufgeklappt (nicht immer
  // Woche 1). Auf die tatsächlich vorhandenen Wochennummern begrenzt.
  const currentWeek = computeCurrentWeek(weeks, goal.trainingPlan?.generatedAt, undefined, goal.planPausen);
  // Geplante Übungen der laufenden Woche; null in einer Pausenwoche oder ohne Plan.
  const wocheItems = weeks.find(([nummer]) => nummer === currentWeek)?.[1] ?? [];
  const geplanteUebungen = wocheItems.length > 0 && !istPausenwoche(wocheItems) ? wocheItems.length : null;

  // Hat eine Trainer:in den Plan in der Hand, baut der Generator ihn nicht mehr
  // wöchentlich um - sonst würde er die Absicht hinter dem Plan Woche für Woche
  // unterlaufen. Zurückschalten darf der Besitzer: es ist sein Hund.
  async function enableAutoRegeneration() {
    setSwitchingAuto(true);
    try {
      await api.put(`/api/goals/${goal.id}/plan-auto-regeneration`, { enabled: true });
      toast.success(t("Automatische Anpassung wieder eingeschaltet."));
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Konnte nicht umgeschaltet werden."));
    } finally {
      setSwitchingAuto(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base break-words">{pruefungsName(goal, sprache)}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("Ziel: {datum}", { datum: tagAlsDatum(goal.targetDate).toLocaleDateString(ort) })}
            {aktiv && ` · ${restzeitText(t, tageBisPruefung(goal.targetDate))}`}
          </p>
          {!aktiv && (
            <Badge className="mt-1" variant={statusVariant[goal.status]}>
              {t(statusLabel[goal.status])}
            </Badge>
          )}
        </div>
        <GoalManageSheet goal={goal} dogName={dogName} geplanteUebungen={geplanteUebungen} onChanged={onChanged} onFolgeziel={onFolgeziel} />
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-3">
        {goal.notes && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{goal.notes}</p>}

        {/* Nur mit einer Pause, die die Zeit bis zur Prüfung zu knapp macht. */}
        <ZieldatumHinweis goal={goal} onChanged={onChanged} />

        {/* Ampel und Übungsstand; Trainer:innen sehen sie ohne Theoriezeile (der Server liefert sie nicht aus). */}
        <PruefungsreifeKarte goal={goal} onChanged={onChanged} />

        {goal.planManagedByTrainer && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-muted px-3 py-2 text-xs">
            <UserCog className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">{t("Deine Trainer:in betreut diesen Plan – er wird nicht mehr automatisch angepasst.")}</span>
            <Button type="button" size="sm" variant="ghost" className="text-xs" disabled={switchingAuto} onClick={enableAutoRegeneration}>
              {switchingAuto ? t("Schaltet um…") : t("Automatik wieder einschalten")}
            </Button>
          </div>
        )}

        <PlanWeekList
          goal={goal}
          weeks={weeks}
          currentWeek={currentWeek}
          bearbeiten={bearbeiten}
          onEintragen={onEintragen}
          onChanged={onChanged}
        />

        {aktiv && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={bearbeiten ? "default" : "ghost"}
              className={cn("coarse:min-h-11", !bearbeiten && "text-primary-text")}
              aria-pressed={bearbeiten}
              onClick={() => setBearbeiten((v) => !v)}
            >
              {bearbeiten ? <Check className="size-4" /> : <Pencil className="size-4" />}
              {bearbeiten ? t("Fertig") : t("Plan bearbeiten")}
            </Button>
            <Probepruefung goal={goal} hundName={dogName} onFertig={onProbe} />
            {vierkampf && (
              <Link href={`/lernen/vierkampf-rechner?stufe=${vierkampf}&hund=${goal.dogId}&from=${encodeURIComponent(`/dogs/${goal.dogId}#trainingsplan`)}`} className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "text-primary-text coarse:min-h-11")}>
                <Calculator className="size-4" />
                {t("Vierkampf-Rechner")}
              </Link>
            )}
            {laufschema && (
              <Link href={`/lernen/laufschema/${laufschema.slug}?from=${encodeURIComponent(`/dogs/${goal.dogId}#trainingsplan`)}`} className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "text-primary-text coarse:min-h-11")}>
                <Route className="size-4" />
                {t("Laufschema ablaufen")}
              </Link>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
