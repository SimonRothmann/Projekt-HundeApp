"use client";

import { useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import type { Goal, NextStage } from "@/lib/types";
import { TEXTLAENGE } from "@/lib/textlaengen";
import {
  datumKurz,
  morgenIso,
  pruefeErgebnis,
  pruefeNeuenTermin,
  pruefungsName,
  punkteText,
  vorgabePruefungstag,
  type ErgebnisEingabe,
} from "@/lib/pruefung";
import { PruefungTeilen } from "@/components/dogs/pruefung-teilen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Chip } from "@/components/ui/chip";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";

/**
 * Die Felder eines Prüfungsergebnisses: Tag, Punkte, Notiz. Gemeinsam genutzt
 * vom Abschluss-Dialog hier und vom Nachtragen/Bearbeiten in der Karte
 * "Leistungen" - beide prüfen dieselben Grenzen wie der Server.
 *
 * Das Punktefeld gibt es nur, wenn die Prüfungsordnung eine Höchstpunktzahl
 * hat (BH/VT, Agility und Co. werden nicht nach Punkten gewertet) - oder wenn
 * schon ein Wert drinsteht, den man sonst nicht mehr korrigieren könnte.
 */
export function ErgebnisFelder({
  eingabe,
  onChange,
  hoechstens,
  idPrefix,
}: {
  eingabe: ErgebnisEingabe;
  onChange: (neu: ErgebnisEingabe) => void;
  hoechstens: number | null | undefined;
  idPrefix: string;
}) {
  const t = useT();
  const zeigePunkte = hoechstens != null || eingabe.punkte !== "";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={`${idPrefix}-tag`}>{t("Prüfungstag")}</Label>
        <Input
          id={`${idPrefix}-tag`}
          type="date"
          required
          max={morgenIso()}
          value={eingabe.datum}
          onChange={(e) => onChange({ ...eingabe, datum: e.target.value })}
          className="min-w-0"
        />
      </div>
      {zeigePunkte && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={`${idPrefix}-punkte`}>{t("Punkte")}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={`${idPrefix}-punkte`}
              type="number"
              inputMode="numeric"
              min={0}
              max={hoechstens ?? undefined}
              value={eingabe.punkte}
              onChange={(e) => onChange({ ...eingabe, punkte: e.target.value })}
              className="w-28 min-w-0"
            />
            {hoechstens != null && (
              <span className="text-sm text-muted-foreground">{t("von {max}", { max: hoechstens })}</span>
            )}
            <span className="text-xs text-muted-foreground">{t("(optional)")}</span>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={`${idPrefix}-notiz`}>{t("Notiz")}</Label>
        <Input
          id={`${idPrefix}-notiz`}
          value={eingabe.notiz}
          maxLength={TEXTLAENGE.pruefungsNotiz}
          placeholder={t("(optional)")}
          onChange={(e) => onChange({ ...eingabe, notiz: e.target.value })}
          className="min-w-0"
        />
      </div>
    </div>
  );
}

/**
 * "Ergebnis eintragen": Die Prüfung ist gelaufen - bestanden oder nicht.
 *
 * Ersetzt das bloße "Als erreicht markieren", bei dem Tag, Ergebnis und Punkte
 * verloren gingen und ein Folgeziel von Hand angelegt werden musste.
 *
 * - Bestanden: Ziel erreicht, Tag/Punkte/Notiz werden gespeichert. Danach bietet
 *   der Dialog die Folgestufe(n) als neues Ziel an.
 * - Nicht bestanden: Das Ziel bleibt aktiv, die Person wählt einen neuen Termin
 *   (der Plan wird dafür vom Server verlängert). Es wird nichts als Leistung
 *   festgehalten.
 *
 * Nach "bestanden" meldet sich die Hundeseite erst beim Schließen neu: Das
 * Ziel wandert dort von den Plänen zu den Leistungen, und mit seiner Karte
 * verschwände sonst dieser Dialog, bevor man das Folgeziel sehen konnte.
 */
export function ZielAbschliessen({
  goal,
  hundName,
  onChanged,
  onFolgeziel,
  ausloeser,
}: {
  goal: Goal;
  hundName: string;
  onChanged: () => Promise<void>;
  onFolgeziel?: (stufe: NextStage) => void;
  /**
   * Eigener Auslöser statt des Knopfs "Ergebnis eintragen" - die Startseite öffnet
   * den Dialog direkt aus der Zeile "Ergebnis fehlt", ohne Seitenwechsel. Ihre
   * Karte "Wie lief die Prüfung?" gibt die Antwort gleich mit (sonst "bestanden").
   */
  ausloeser?: (oeffnen: (bestanden: boolean) => void) => ReactNode;
}) {
  const t = useT();
  const sprache = useSprache();
  const [offen, setOffen] = useState(false);
  const [bestanden, setBestanden] = useState(true);
  const [eingabe, setEingabe] = useState<ErgebnisEingabe>({ datum: "", punkte: "", notiz: "" });
  const [neuerTermin, setNeuerTermin] = useState("");
  const [speichert, setSpeichert] = useState(false);
  // Gesetzt, sobald "bestanden" gespeichert ist: zeigt dann das Ergebnis und die Folgeziele.
  const [ergebnis, setErgebnis] = useState<Goal | null>(null);

  const pruefung = pruefungsName(goal, sprache);

  function oeffnen(vorgabe: boolean) {
    setBestanden(vorgabe);
    setEingabe({ datum: vorgabePruefungstag(goal.targetDate), punkte: "", notiz: "" });
    setNeuerTermin("");
    setErgebnis(null);
    setOffen(true);
  }

  async function schliessen() {
    setOffen(false);
    if (ergebnis) await onChanged();
  }

  const fehler = bestanden ? pruefeErgebnis(t, eingabe, goal.maxPoints) : pruefeNeuenTermin(t, neuerTermin);

  async function speichern() {
    if (fehler) return;
    setSpeichert(true);
    try {
      if (bestanden) {
        const punkte = eingabe.punkte.trim();
        const aktualisiert = await api.post<Goal>(`/api/goals/${goal.id}/complete`, {
          passed: true,
          examDate: eingabe.datum,
          score: punkte === "" ? null : Number(punkte),
          note: eingabe.notiz.trim() || null,
          newTargetDate: null,
        });
        setErgebnis(aktualisiert);
      } else {
        await api.post<Goal>(`/api/goals/${goal.id}/complete`, {
          passed: false,
          examDate: null,
          score: null,
          note: null,
          newTargetDate: neuerTermin,
        });
        toast.success(t("Neuer Prüfungstermin gespeichert."));
        setOffen(false);
        await onChanged();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Ergebnis konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  async function folgezielAnlegen(stufe: NextStage) {
    onFolgeziel?.(stufe);
    setOffen(false);
    await onChanged();
  }

  const stufen = ergebnis?.nextStages ?? [];

  return (
    <>
      {ausloeser ? (
        ausloeser(oeffnen)
      ) : (
        <Button size="sm" variant="outline" className="coarse:min-h-11" onClick={() => oeffnen(true)}>
          {t("Ergebnis eintragen")}
        </Button>
      )}
      <Sheet open={offen} onOpenChange={(neu) => (neu ? setOffen(true) : void schliessen())}>
        <BottomSheetContent>
          {ergebnis ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <CheckCircle2 className="size-5 shrink-0 text-erfolg-text" />
                  {t("Geschafft!")}
                </SheetTitle>
                <SheetDescription className="[overflow-wrap:anywhere]">
                  {[
                    t("{pruefung} bestanden", { pruefung }),
                    ergebnis.examScore != null ? punkteText(t, ergebnis.examScore, ergebnis.maxPoints) : null,
                    datumKurz(ergebnis.examDate ?? eingabe.datum, sprache),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </SheetDescription>
              </SheetHeader>
              <div className="flex min-w-0 flex-col gap-2 p-4 pt-0">
                <div className="pb-2">
                  <PruefungTeilen goal={ergebnis} hundName={hundName} knopf="outline" hoeheVh={40} />
                </div>
                {stufen.length > 1 && <p className="text-sm text-muted-foreground">{t("Wie geht es weiter?")}</p>}
                {stufen.map((stufe, index) => (
                  <Button
                    key={stufe.regulationId}
                    variant={stufen.length === 1 || index === 0 ? "default" : "outline"}
                    className="h-auto min-h-9 whitespace-normal py-1.5 text-left coarse:min-h-11"
                    onClick={() => folgezielAnlegen(stufe)}
                  >
                    {t("{name} als Ziel anlegen", { name: katalogName(stufe, sprache) })}
                  </Button>
                ))}
                <Button
                  variant={stufen.length === 0 ? "default" : "ghost"}
                  className="coarse:min-h-11"
                  onClick={() => void schliessen()}
                >
                  {stufen.length === 0 ? t("Fertig") : t("Später")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle>{t("Wie lief die Prüfung?")}</SheetTitle>
                <SheetDescription className="[overflow-wrap:anywhere]">
                  {t("{pruefung} mit {hund}", { pruefung, hund: hundName })}
                </SheetDescription>
              </SheetHeader>
              <div className="flex min-w-0 flex-col gap-4 p-4 pt-0">
                <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Ergebnis")}>
                  {[
                    { wert: true, label: t("Bestanden") },
                    { wert: false, label: t("Nicht bestanden") },
                  ].map(({ wert, label }) => (
                    <Chip key={String(wert)} gewaehlt={bestanden === wert} onClick={() => setBestanden(wert)} className="justify-center text-center">
                      {label}
                    </Chip>
                  ))}
                </div>

                {bestanden ? (
                  <ErgebnisFelder eingabe={eingabe} onChange={setEingabe} hoechstens={goal.maxPoints} idPrefix="abschluss" />
                ) : (
                  <div className="flex min-w-0 flex-col gap-2">
                    <Label htmlFor="abschluss-termin">{t("Neues Prüfungsdatum")}</Label>
                    <Input
                      id="abschluss-termin"
                      type="date"
                      required
                      min={morgenIso()}
                      value={neuerTermin}
                      onChange={(e) => setNeuerTermin(e.target.value)}
                      className="min-w-0"
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("Auch richtig, wenn die Prüfung ausgefallen ist: Das Ziel bleibt, und der Plan läuft bis zum neuen Termin weiter.")}
                    </p>
                  </div>
                )}

                {bestanden && (
                  <p className="text-xs text-muted-foreground">
                    {t("Nicht bestanden? Dann bleibt das Ziel aktiv und du wählst einen neuen Termin.")}
                  </p>
                )}
                {/* Ein noch leeres Pflichtfeld sperrt nur den Knopf - erst eine
                    falsche Eingabe bekommt einen Vorwurf. */}
                {fehler && (bestanden ? eingabe.datum : neuerTermin) !== "" && (
                  <p className="text-sm text-destructive">{fehler}</p>
                )}

                <Button disabled={speichert || fehler !== null} onClick={speichern} className="coarse:min-h-11">
                  {speichert ? t("Speichert…") : t("Ergebnis speichern")}
                </Button>
              </div>
            </>
          )}
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
