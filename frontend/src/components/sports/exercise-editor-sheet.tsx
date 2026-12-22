"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import type { Exercise, ExerciseDifficulty, Sport } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "sonner";

import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { TEXTLAENGE } from "@/lib/textlaengen";
const NO_SPORT_SENTINEL = "__none__";

/**
 * Der Übungs-Editor kennt denselben Scope wie der Sport-Editor: der aufrufende
 * Kontext (Admin- vs. Trainer-Bereich) legt fest, ob eine neu angelegte Übung
 * global oder vereinsspezifisch ist. Die Sichtbarkeitsauswahl entfällt damit
 * im Editor selbst und der Nutzer sieht sofort, wohin die Übung geht.
 */
export type ExerciseScope = { kind: "global" } | { kind: "club"; clubId: string; clubName: string };

export function ExerciseEditorSheet({
  open,
  onOpenChange,
  scope,
  sports,
  presetSportId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: ExerciseScope;
  // Auswahlbare Sportarten. Aufrufer filtert - im Trainer-Bereich reine
  // Vereinssportarten + globale, im Admin-Bereich nur globale.
  sports: Sport[];
  // Wenn gesetzt, wird die Sportart-Auswahl vorbelegt (Klick auf "+ Übung"
  // in einer bestimmten Sport-Karte).
  presetSportId?: string | null;
  onCreated: (exercise: Exercise) => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const [sportId, setSportId] = useState<string>(NO_SPORT_SENTINEL);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>(0);
  const [category, setCategory] = useState("");
  const [scoringCriteria, setScoringCriteria] = useState("");
  const [scoringCriteriaEn, setScoringCriteriaEn] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setSportId(presetSportId ?? NO_SPORT_SENTINEL);
      setName("");
      setNameEn("");
      setDescription("");
      setDescriptionEn("");
      setDifficulty(0);
      setCategory("");
      setScoringCriteria("");
      setScoringCriteriaEn("");
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [open, presetSportId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const created = await api.post<Exercise>("/api/exercises", {
        sportId: sportId === NO_SPORT_SENTINEL ? null : sportId,
        name: name.trim(),
        nameEn: nameEn.trim() || null,
        description: description.trim() || null,
        descriptionEn: descriptionEn.trim() || null,
        difficulty,
        category: category.trim() || null,
        scoringCriteria: scoringCriteria.trim() || null,
        scoringCriteriaEn: scoringCriteriaEn.trim() || null,
        clubId: scope.kind === "club" ? scope.clubId : null,
      });
      toast.success(t("Übung angelegt."));
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Übung konnte nicht angelegt werden."));
    } finally {
      setSubmitting(false);
    }
  }

  const difficultyOptions: { value: ExerciseDifficulty; label: string }[] = [
    { value: 0, label: t("Anfänger") },
    { value: 1, label: t("Fortgeschritten") },
    { value: 2, label: t("Profi") },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("Neue Übung")}</SheetTitle>
          <SheetDescription>
            {scope.kind === "global"
              ? t("Wird für alle Nutzer sichtbar (globaler VDH-Katalog).")
              : t("Nur für Mitglieder und Trainer:innen des Vereins „{name}“ sichtbar.", { name: scope.clubName })}
            {" "}{t("Sportart ist optional – sportartübergreifende Übungen laufen ohne Zuordnung.")}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          <div className="flex flex-col gap-2">
            <Label>{t("Sportart")}</Label>
            <Select value={sportId} onValueChange={(v) => v && setSportId(v)}>
              <SelectTrigger aria-label={t("Sportart")}>
                <SelectValue placeholder={t("Auswählen…")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SPORT_SENTINEL}>{t("Ohne Sportart")}</SelectItem>
                {sports.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {katalogName(s, sprache)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="ex-name">{t("Name")}</Label>
            <Input
              id="ex-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("Fußarbeit, Sitz aus Bewegung, ...")}
              maxLength={150}
            />
          </div>

          {scope.kind === "global" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="ex-name-en">{t("Englischer Name (optional)")}</Label>
              <Input
                id="ex-name-en"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                maxLength={TEXTLAENGE.uebungNameEn}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label>{t("Schwierigkeit")}</Label>
              <Select value={String(difficulty)} onValueChange={(v) => v && setDifficulty(Number(v) as ExerciseDifficulty)}>
                <SelectTrigger aria-label={t("Schwierigkeit")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {difficultyOptions.map((o) => (
                    <SelectItem key={o.value} value={String(o.value)}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="ex-category">{t("Kategorie (optional)")}</Label>
              <Input
                id="ex-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={t("Unterordnung, Fährte, ...")}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="ex-description">{t("Beschreibung (optional)")}</Label>
            <Input
              id="ex-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("Was wird gemacht?")}
            />
          </div>

          {scope.kind === "global" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="ex-description-en">{t("Englische Beschreibung (optional)")}</Label>
              <Input
                id="ex-description-en"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                maxLength={TEXTLAENGE.uebungBeschreibungEn}
              />
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="ex-scoring">{t("Bewertungskriterien (optional)")}</Label>
            <Input
              id="ex-scoring"
              value={scoringCriteria}
              onChange={(e) => setScoringCriteria(e.target.value)}
              placeholder={t("Tempo, Position, Sauberkeit, ...")}
            />
          </div>

          {scope.kind === "global" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="ex-scoring-en">{t("Englische Bewertungskriterien (optional)")}</Label>
              <Input
                id="ex-scoring-en"
                value={scoringCriteriaEn}
                onChange={(e) => setScoringCriteriaEn(e.target.value)}
                maxLength={TEXTLAENGE.uebungBewertungEn}
              />
            </div>
          )}
        </form>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
{t("Abbrechen")}
          </Button>
          <Button type="submit" onClick={handleSubmit} disabled={submitting || !name.trim()}>
            {submitting ? t("Wird angelegt…") : t("Übung anlegen")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
