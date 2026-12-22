"use client";

import { useEffect, useState } from "react";
import type { DogGender, Goal, NextStage, Sport, TrainingPlanItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/ui/section-heading";
import { ChevronDown, ChevronRight, Plus, Target } from "lucide-react";
import { GoalCreateForm } from "@/components/dogs/goal-create-form";
import { GoalPlanCard } from "@/components/dogs/goal-plan-card";
import type { EintragEntwurf } from "@/lib/probepruefung";
import { Zuklappbar } from "@/components/ui/zuklappbar";

import { useT } from "@/lib/i18n";
// "goals"/"onChanged" kommen von der Eltern-Seite statt aus einem eigenen
// Fetch hier (siehe dogs/[id]/page.tsx) - die Seite braucht dieselben Daten
// ohnehin für das Eintragen-Fenster, und nur ein gemeinsamer State stellt
// sicher, dass der Fortschritt hier sofort sichtbar wird, sobald dort ein
// verknüpftes Training gespeichert wird.
//
// Diese Komponente orchestriert nur noch: Anlege-Formular ein-/ausblenden
// und die Ziel-Karten auflisten. Die Anlege-Logik lebt in GoalCreateForm,
// die gesamte Plan-/Übungslogik pro Ziel in GoalPlanCard.
//
// Erreichte Ziele zeigt diese Liste nicht mehr: Sie stehen mit Prüfungstag und
// Punkten in der Karte "Leistungen" (leistungen-card.tsx).
export function GoalsSection({
  dogId,
  dogName,
  geschlecht,
  sports,
  goals,
  onEintragen,
  onProbe,
  onChanged,
  zielAnstoss = 0,
  sichtbar = true,
}: {
  dogId: string;
  dogName: string;
  geschlecht: DogGender;
  sports: Sport[];
  goals: Goal[] | null;
  /** Eine Planübung wurde angetippt: das Eintragen-Fenster mit ihr öffnen. */
  onEintragen: (item: TrainingPlanItem) => void;
  /** Eine Probeprüfung ist durch: das Eintragen-Fenster mit ihrem Ergebnis öffnen. */
  onProbe: (entwurf: EintragEntwurf) => void;
  onChanged: () => Promise<void>;
  /** Zählt die Aufforderungen von außen (#ziel-setzen), das Formular "Neues Ziel" zu öffnen. */
  zielAnstoss?: number;
  /** Ob der Reiter mit dieser Liste gerade zu sehen ist - in einem versteckten gäbe es nichts zu scrollen. */
  sichtbar?: boolean;
}) {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  // Folgestufe, mit der das Formular geöffnet wurde ("Ergebnis eintragen" ->
  // "IGP 2 als Ziel anlegen"). Bewusst über Props durchgereicht und nicht über
  // den Merkzettel der Prüfungsordnungs-Seite (lib/start-po.ts): Der gilt für
  // Neuanmeldungen, hier ist die Person längst drin.
  const [vorauswahl, setVorauswahl] = useState<NextStage | null>(null);
  // Wartet noch ein Sprung zum Formular (es ging von außen auf)?
  const [springen, setSpringen] = useState(false);
  // Zustand beim Rendern angleichen statt per Effekt (wie auf der Hundeseite).
  const [gesehenerAnstoss, setGesehenerAnstoss] = useState(zielAnstoss);
  if (zielAnstoss !== gesehenerAnstoss) {
    setGesehenerAnstoss(zielAnstoss);
    setVorauswahl(null);
    setShowForm(true);
    setSpringen(true);
  }

  async function handleCreated() {
    setShowForm(false);
    setVorauswahl(null);
    await onChanged();
  }

  function handleFolgeziel(stufe: NextStage) {
    setVorauswahl(stufe);
    setShowForm(true);
  }

  // Zum Formular springen, wenn es über ein Folgeziel aufgeht - sonst bliebe
  // es unter dem gerade verschwundenen Dialog außer Sicht.
  useEffect(() => {
    if (vorauswahl) document.getElementById("ziel-formular")?.scrollIntoView({ behavior: "auto", block: "start" });
  }, [vorauswahl]);

  // Dasselbe für das Formular von #ziel-setzen - aber erst, wenn der Reiter sichtbar ist.
  useEffect(() => {
    if (!springen || !sichtbar) return;
    document.getElementById("ziel-formular")?.scrollIntoView({ behavior: "auto", block: "start" });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSpringen(false);
  }, [springen, sichtbar]);

  // Laufende Ziele stehen vorn; beendete (nicht erreichte) darunter in einer zugeklappten Zeile.
  const laufend = goals?.filter((g) => g.status === 0) ?? [];
  const beendet = goals?.filter((g) => g.status === 2) ?? [];
  const [beendeteOffen, setBeendeteOffen] = useState(false);

  return (
    // scroll-mt: der Kopfbereich der App klebt oben - ohne den Abstand
    // verschwände die Überschrift beim Sprung auf #trainingsplan darunter.
    <div id="trainingsplan" className="flex scroll-mt-20 flex-col gap-3">
      <SectionHeading
        icon={Target}
        title={t("Ziele & Trainingsplan")}
        action={
          <Button
            size="sm"
            variant="ghost"
            className="text-primary-text"
            onClick={() => {
              setVorauswahl(null);
              setShowForm((v) => !v);
            }}
          >
            <Plus className="size-4" />
            {t("Ziel setzen")}
          </Button>
        }
      />

      {showForm && (
        <div id="ziel-formular" className="scroll-mt-20">
          <GoalCreateForm
            key={vorauswahl?.regulationId ?? "neu"}
            dogId={dogId}
            geschlecht={geschlecht}
            sports={sports}
            vorauswahl={vorauswahl}
            onCreated={handleCreated}
            onCancel={() => {
              setShowForm(false);
              setVorauswahl(null);
            }}
          />
        </div>
      )}

      {goals === null ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-40 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : (
        <>
          {laufend.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
                <Target className="size-8" />
                <p>{goals.length === 0 ? t("Noch kein Ziel gesetzt.") : t("Kein aktives Ziel.")}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {laufend.map((goal) => (
                <GoalPlanCard
                  key={goal.id}
                  goal={goal}
                  dogName={dogName}
                  onEintragen={onEintragen}
                  onProbe={onProbe}
                  onChanged={onChanged}
                  onFolgeziel={handleFolgeziel}
                />
              ))}
            </div>
          )}

          {beendet.length > 0 && (
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => setBeendeteOffen((v) => !v)}
                aria-expanded={beendeteOffen}
                className="flex min-h-11 items-center gap-1 self-start rounded-md text-sm text-primary-text underline-offset-4 hover:underline"
              >
                {beendeteOffen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                {t("Abgeschlossene Ziele ({n})", { n: beendet.length })}
              </button>
              <Zuklappbar offen={beendeteOffen} className="flex flex-col gap-3 pt-3">
                {beendet.map((goal) => (
                  <GoalPlanCard
                    key={goal.id}
                    goal={goal}
                    dogName={dogName}
                    onEintragen={onEintragen}
                    onProbe={onProbe}
                    onChanged={onChanged}
                    onFolgeziel={handleFolgeziel}
                  />
                ))}
              </Zuklappbar>
            </div>
          )}
        </>
      )}
    </div>
  );
}
