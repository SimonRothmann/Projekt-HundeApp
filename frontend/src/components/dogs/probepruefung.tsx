"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { getWithCache } from "@/lib/get-with-cache";
import type { Goal, RegulationDetail } from "@/lib/types";
import { entwurfAusProbe, istGueltigePunktzahl, punkteZahl, zwischenstand, type EintragEntwurf, type ProbeUebung, type ProbeWerte } from "@/lib/probepruefung";
import { pruefungsName } from "@/lib/pruefung";
import { katalogName } from "@/lib/katalog-name";
import { useSprache, useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * "Probeprüfung" an einem Ziel: die Übungen der Prüfungsordnung in ihrer Reihenfolge, je Übung ein Punktefeld,
 * unten die laufende Summe. "Weiter" füllt das Eintragen-Fenster aus - gespeichert wird dort wie jedes Training.
 *
 * Nur für Ordnungen mit Punkten (Agility, Hoopers und Co. werden nicht nach Übungen gewertet).
 * Die Eingaben liegen hier und nicht im Fenster: Ein Tipp daneben verwirft sie nicht.
 * shortcut: Ein Neuladen der Seite verwirft sie doch; im Gerät ablegen, sobald das jemand meldet.
 */
export function Probepruefung({ goal, hundName, onFertig }: { goal: Goal; hundName: string; onFertig: (entwurf: EintragEntwurf) => void }) {
  const t = useT();
  const sprache = useSprache();
  const [offen, setOffen] = useState(false);
  const [uebungen, setUebungen] = useState<ProbeUebung[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [werte, setWerte] = useState<ProbeWerte>({});
  const ordnung = goal.regulationId;

  useEffect(() => {
    if (!offen || uebungen !== null || !ordnung) return;
    let aktuell = true;
    getWithCache<RegulationDetail>(`/api/sports/regulations/${ordnung}`).then(
      (detail) => aktuell && setUebungen(detail.exercises),
      () => aktuell && setFehler(true),
    );
    return () => {
      aktuell = false;
    };
  }, [offen, uebungen, ordnung]);

  if (!ordnung || goal.isCustom || goal.maxPoints == null) return null;

  const pruefung = pruefungsName(goal, sprache);
  const stand = zwischenstand(uebungen ?? [], werte);
  const setze = (id: string, wert: string) => setWerte((vorher) => ({ ...vorher, [id]: wert }));

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-primary-text coarse:min-h-11"
        onClick={() => {
          setFehler(false);
          setOffen(true);
        }}
      >
        <ClipboardCheck className="size-4" />
        {t("Probeprüfung")}
      </Button>
      <Sheet open={offen} onOpenChange={setOffen}>
        <BottomSheetContent className="pb-0">
          <SheetHeader>
            <SheetTitle>{t("Probeprüfung")}</SheetTitle>
            <SheetDescription className="[overflow-wrap:anywhere]">
              {t("{pruefung} mit {hund}", { pruefung, hund: hundName })}
            </SheetDescription>
          </SheetHeader>
          {fehler ? (
            <p className="px-4 pb-4 text-sm text-destructive">{t("Die Übungen der Prüfung konnten nicht geladen werden. Beim ersten Mal braucht es dafür Internet.")}</p>
          ) : uebungen === null ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">{t("Lädt…")}</p>
          ) : (
            <div className="flex min-w-0 flex-col gap-4 px-4">
              <p className="text-sm text-muted-foreground">
                {t("Geht die Übungen der Reihe nach durch und tragt die Punkte ein, auch halbe. Was ihr nicht zeigt, bleibt leer.")}
              </p>
              <ol className="flex min-w-0 flex-col gap-3">
                {uebungen.map((u) => {
                  const name = katalogName({ name: u.exerciseName, nameEn: u.exerciseNameEn }, sprache);
                  const wert = werte[u.exerciseId] ?? "";
                  if (u.maxPoints === 0)
                    return (
                      <li key={u.exerciseId} role="group" aria-label={name} className="flex min-w-0 flex-col gap-1.5">
                        <span className="text-sm [overflow-wrap:anywhere]">{name}</span>
                        <div className="flex flex-wrap gap-2">
                          {[
                            { schluessel: "ja", label: t("Gelungen") },
                            { schluessel: "nein", label: t("Nicht gelungen") },
                          ].map(({ schluessel, label }) => (
                            <Chip
                              key={schluessel}
                              kompakt
                              haken
                              gewaehlt={wert === schluessel}
                              onClick={() => setze(u.exerciseId, wert === schluessel ? "" : schluessel)}
                            >
                              {label}
                            </Chip>
                          ))}
                        </div>
                      </li>
                    );
                  const gueltig = istGueltigePunktzahl(wert, u.maxPoints);
                  const feld = `probe-${goal.id}-${u.exerciseId}`;
                  return (
                    <li key={u.exerciseId} className="flex min-w-0 flex-col gap-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <label htmlFor={feld} className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                          {name}
                        </label>
                        {/* Text statt number: Das Zahlenfeld verwirft auf manchen Geräten das Komma, und halbe Punkte sind üblich. */}
                        <Input
                          id={feld}
                          inputMode="decimal"
                          autoComplete="off"
                          maxLength={5}
                          value={wert}
                          aria-invalid={!gueltig}
                          aria-describedby={gueltig ? undefined : `${feld}-fehler`}
                          onChange={(e) => setze(u.exerciseId, e.target.value)}
                          className="w-20 min-w-0 coarse:h-11"
                        />
                        <span className="w-16 shrink-0 text-sm text-muted-foreground">{t("von {max}", { max: u.maxPoints })}</span>
                      </div>
                      {!gueltig && (
                        <p id={`${feld}-fehler`} className="text-xs text-destructive">
                          {t("Bitte 0 bis {max} Punkte eintragen, ganze oder halbe.", { max: u.maxPoints })}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
              <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-surface-border bg-popover px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]" aria-live="polite">
                <p className="text-sm font-medium">
                  {stand.gezeigt === 0
                    ? t("Noch nichts eingetragen.")
                    : [
                        stand.hoechstens > 0 && stand.gueltig
                          ? `${t("{punkte} von {max} Punkten", { punkte: punkteZahl(stand.punkte, sprache), max: stand.hoechstens })} (${Math.floor((stand.punkte / stand.hoechstens) * 100)} %)`
                          : null,
                        t("{n} von {gesamt} Übungen", { n: stand.gezeigt, gesamt: uebungen.length }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
                <Button
                  type="button"
                  className="coarse:min-h-11"
                  disabled={stand.gezeigt === 0 || !stand.gueltig}
                  onClick={() => {
                    const entwurf = entwurfAusProbe(t, sprache, pruefung, uebungen, werte);
                    setOffen(false);
                    setWerte({});
                    onFertig(entwurf);
                  }}
                >
                  {t("Weiter zum Speichern")}
                </Button>
              </div>
            </div>
          )}
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
