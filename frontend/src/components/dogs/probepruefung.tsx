"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardCheck, Users } from "lucide-react";
import { ProbeMitHelfer } from "@/components/dogs/probe-mit-helfer";
import { getWithCache } from "@/lib/get-with-cache";
import { clearCachedData, getCachedData, setCachedData } from "@/lib/read-cache";
import type { Exercise, Goal, RegulationDetail, RegulationExerciseInfo } from "@/lib/types";
import {
  entwurfAusProbe,
  geaendert,
  inFolge,
  istGueltigePunktzahl,
  neuerStand,
  probeGiltNoch,
  probeSchluessel,
  punkteZahl,
  zwischenstand,
  type EintragEntwurf,
  type ProbeStand,
} from "@/lib/probepruefung";
import { pruefungsName } from "@/lib/pruefung";
import { katalogName } from "@/lib/katalog-name";
import { useSprache, useT } from "@/lib/i18n";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * "Probeprüfung" an einem Ziel: die Übungen der Prüfungsordnung in ihrer Reihenfolge, je Übung ein Punktefeld,
 * unten die laufende Summe. Oder "Mit Helfer:in": Eine zweite Person liest vor und wertet (probe-mit-helfer.tsx).
 * "Weiter" füllt das Eintragen-Fenster aus - gespeichert wird dort wie jedes Training.
 *
 * Nur für Ordnungen mit Punkten (Agility, Hoopers und Co. werden nicht nach Übungen gewertet).
 * Der Zwischenstand liegt je Ziel im Gerät und überlebt ein Neuladen; gelöscht wird er nach dem Speichern oder Verwerfen.
 */
export function Probepruefung({ goal, hundName, onFertig }: { goal: Goal; hundName: string; onFertig: (entwurf: EintragEntwurf) => void }) {
  const t = useT();
  const sprache = useSprache();
  const [offen, setOffen] = useState(false);
  const [uebungen, setUebungen] = useState<RegulationExerciseInfo[] | null>(null);
  const [katalog, setKatalog] = useState<Exercise[]>([]);
  const [fehler, setFehler] = useState(false);
  const [stand, setStand] = useState<ProbeStand | null>(null);
  const [verwerfenFrage, setVerwerfenFrage] = useState(false);
  // Eigener Verlaufseintrag, solange die Helfer-Ansicht offen ist: Die Zurück-Geste führt dann ins Fenster.
  const imVerlauf = useRef(false);
  const ordnung = goal.regulationId;
  const schluessel = probeSchluessel(goal.id);
  const helfer = stand?.helfer ?? false;
  useWakeLock(offen && helfer);

  useEffect(() => {
    if (!offen || uebungen !== null || !ordnung) return;
    let aktuell = true;
    getWithCache<RegulationDetail>(`/api/sports/regulations/${ordnung}`).then(
      (detail) => aktuell && setUebungen(detail.exercises),
      () => aktuell && setFehler(true),
    );
    // Nur Beiwerk für die Hinweise: Ohne Katalog geht es auch.
    getWithCache<Exercise[]>(`/api/sports/${goal.sportId}/exercises`).then(
      (liste) => aktuell && setKatalog(liste),
      () => {},
    );
    return () => {
      aktuell = false;
    };
  }, [offen, uebungen, ordnung, goal.sportId]);

  const aendere = (teil: Partial<ProbeStand>) => {
    if (!stand) return;
    const neu = geaendert(stand, teil);
    setStand(neu);
    void setCachedData(schluessel, neu);
  };

  const insVerlauf = () => {
    if (imVerlauf.current) return;
    window.history.pushState(null, "");
    imVerlauf.current = true;
  };
  const ausVerlauf = () => {
    if (imVerlauf.current) window.history.back();
  };
  useEffect(() => {
    const zurueck = () => {
      if (!imVerlauf.current) return;
      imVerlauf.current = false;
      setStand((s) => {
        if (!s) return s;
        const neu = { ...s, helfer: false };
        void setCachedData(schluessel, neu);
        return neu;
      });
    };
    window.addEventListener("popstate", zurueck);
    return () => window.removeEventListener("popstate", zurueck);
  }, [schluessel]);

  if (!ordnung || goal.isCustom || goal.maxPoints == null) return null;

  const pruefung = pruefungsName(goal, sprache);
  const werte = stand?.werte ?? {};
  const geordnet = inFolge(uebungen ?? [], stand?.folge ?? null);
  const summe = zwischenstand(geordnet, werte);
  const setze = (id: string, wert: string) => aendere({ werte: { ...werte, [id]: wert } });
  const verwerfen = () => {
    void clearCachedData(schluessel);
    setStand(neuerStand(Date.now()));
    setVerwerfenFrage(false);
  };
  const speichern = () => {
    const entwurf = entwurfAusProbe(t, sprache, pruefung, geordnet, werte);
    aendere({ helfer: false });
    ausVerlauf();
    setOffen(false);
    onFertig({
      ...entwurf,
      gespeichert: () => {
        void clearCachedData(schluessel);
        setStand(null);
      },
    });
  };
  const oeffnen = async () => {
    setFehler(false);
    setVerwerfenFrage(false);
    setOffen(true);
    const gemerkt = await getCachedData<ProbeStand>(schluessel);
    const neu = probeGiltNoch(gemerkt) ? gemerkt : neuerStand(Date.now());
    setStand(neu);
    if (neu.helfer) insVerlauf();
  };

  return (
    <>
      <Button type="button" size="sm" variant="ghost" className="text-primary-text coarse:min-h-11" onClick={() => void oeffnen()}>
        <ClipboardCheck className="size-4" />
        {t("Probeprüfung")}
      </Button>
      <Sheet
        open={offen}
        onOpenChange={(auf) => {
          if (!auf) ausVerlauf();
          setOffen(auf);
        }}
      >
        <BottomSheetContent className={helfer ? "data-[side=bottom]:h-dvh max-h-dvh gap-0 pt-[env(safe-area-inset-top)] pb-0" : "pb-0"} showCloseButton={!helfer}>
          <SheetHeader className={helfer ? "sr-only" : undefined}>
            <SheetTitle>{t("Probeprüfung")}</SheetTitle>
            <SheetDescription className="[overflow-wrap:anywhere]">
              {t("{pruefung} mit {hund}", { pruefung, hund: hundName })}
            </SheetDescription>
          </SheetHeader>
          {fehler ? (
            <p className="px-4 pb-4 text-sm text-destructive">{t("Die Übungen der Prüfung konnten nicht geladen werden. Beim ersten Mal braucht es dafür Internet.")}</p>
          ) : uebungen === null || stand === null ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">{t("Lädt…")}</p>
          ) : helfer ? (
            <ProbeMitHelfer
              goal={goal}
              uebungen={uebungen}
              katalog={katalog}
              stand={stand}
              aendere={aendere}
              onBeenden={ausVerlauf}
              onSpeichern={speichern}
            />
          ) : (
            <div className="flex min-w-0 flex-col gap-4 px-4">
              <div className="flex flex-col gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12"
                  onClick={() => {
                    aendere({ helfer: true });
                    insVerlauf();
                  }}
                >
                  <Users className="size-4" />
                  {t("Mit Helfer:in")}
                </Button>
                <p className="text-sm text-muted-foreground">
                  {t("Eine zweite Person hält das Handy, sagt an und wertet. Du hast die Hände frei.")}
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("Geht die Übungen der Reihe nach durch und tragt die Punkte ein, auch halbe. Was ihr nicht zeigt, bleibt leer.")}
              </p>
              <ol className="flex min-w-0 flex-col gap-3">
                {geordnet.map((u) => {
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
                  {summe.gezeigt === 0
                    ? t("Noch nichts eingetragen.")
                    : [
                        summe.hoechstens > 0 && summe.gueltig
                          ? `${t("{punkte} von {max} Punkten", { punkte: punkteZahl(summe.punkte, sprache), max: summe.hoechstens })} (${Math.floor((summe.punkte / summe.hoechstens) * 100)} %)`
                          : null,
                        t("{n} von {gesamt} Übungen", { n: summe.gezeigt, gesamt: uebungen.length }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
                <Button type="button" className="coarse:min-h-11" disabled={summe.gezeigt === 0 || !summe.gueltig} onClick={speichern}>
                  {t("Weiter zum Speichern")}
                </Button>
                {summe.gezeigt > 0 && (
                  <Button type="button" variant="ghost" className="text-muted-foreground coarse:min-h-11" onClick={verwerfenFrage ? verwerfen : () => setVerwerfenFrage(true)}>
                    {verwerfenFrage ? t("Wirklich alle Punkte verwerfen") : t("Verwerfen")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
