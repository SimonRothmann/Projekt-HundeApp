"use client";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { kurzeHaptik } from "@/lib/haptik";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName, katalogText } from "@/lib/katalog-name";
import { abzug, helferSchritte, inFolge, istGueltigePunktzahl, loseReihenfolge, punkteZahl, zwischenstand, type ProbeStand } from "@/lib/probepruefung";
import type { Exercise, Goal, RegulationExerciseInfo } from "@/lib/types";

const ABZUEGE = [0.5, 1, 2, 5];
const GROSS = "min-h-16 w-full text-lg";

/**
 * Probeprüfung "Mit Helfer:in": Die Person mit dem Handy liest vor, was die Richter:in oder Ringsteward:in ansagt,
 * und trägt die Punkte ein. Kein Ton, keine Hörzeichen für den Hund. Jeder Stand liegt in `stand`, damit ein
 * Neuladen nichts verliert.
 */
export function ProbeMitHelfer({ goal, uebungen, katalog, stand, aendere, onBeenden, onSpeichern }: {
  goal: Goal;
  uebungen: RegulationExerciseInfo[];
  katalog: Exercise[];
  stand: ProbeStand;
  aendere: (teil: Partial<ProbeStand>) => void;
  onBeenden: () => void;
  onSpeichern: () => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const geordnet = inFolge(uebungen, stand.folge);
  const nr = Math.min(stand.nr, geordnet.length - 1);
  const u = geordnet[nr];
  const name = (x: RegulationExerciseInfo) => katalogName({ name: x.exerciseName, nameEn: x.exerciseNameEn }, sprache);
  const summe = zwischenstand(geordnet, stand.werte);
  const ausgelost = loseReihenfolge(goal.regulationName, uebungen, () => 0) !== null;
  const lose = () => aendere({ folge: loseReihenfolge(goal.regulationName, uebungen, Math.random, stand.folge) });
  const tippe = (teil: Partial<ProbeStand>) => {
    kurzeHaptik();
    aendere(teil);
  };
  const zeige = (zu: number, teil: Partial<ProbeStand> = {}) => tippe({ phase: "uebung", nr: zu, schritt: 0, vorher: [], korrektur: false, ...teil });
  const weiterNach = (werte = stand.werte) =>
    stand.korrektur || nr + 1 >= geordnet.length ? tippe({ werte, phase: "ende", korrektur: false, vorher: [] }) : zeige(nr + 1, { werte });

  const wert = u && stand.werte[u.exerciseId];
  const schritte = u ? helferSchritte(goal.regulationName, goal.sportName, u.exerciseName, stand.samen + nr) : null;
  const schritt = Math.min(stand.schritt, (schritte?.length ?? 1) - 1);
  const jetzt = schritte?.[schritt];
  const danach = schritte?.[schritt + 1];
  const eintrag = katalog.find((e) => e.id === u?.exerciseId);
  const hinweise =
    u && (katalogText(u.scoringNotes, u.scoringNotesEn, sprache) ?? katalogText(eintrag?.scoringCriteria, eintrag?.scoringCriteriaEn, sprache));

  const titel =
    stand.phase === "start"
      ? t("Für die Helfer:in")
      : stand.phase === "ende"
        ? t("Ergebnis")
        : t("Übung {n} von {gesamt}", { n: nr + 1, gesamt: geordnet.length });

  /** Werte ändern und den alten für "Zurücknehmen" merken. */
  const werte = (neu: string) => tippe({ werte: { ...stand.werte, [u.exerciseId]: neu }, vorher: [...stand.vorher, wert ?? null] });
  const zuruecknehmen = () => {
    const alt = stand.vorher[stand.vorher.length - 1];
    const neu = { ...stand.werte };
    if (alt == null) delete neu[u.exerciseId];
    else neu[u.exerciseId] = alt;
    tippe({ werte: neu, vorher: stand.vorher.slice(0, -1) });
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2">
        <p className="text-sm font-semibold">{titel}</p>
        <Button type="button" variant="ghost" className="min-h-11 text-muted-foreground" onClick={onBeenden}>
          {t("Beenden")}
        </Button>
      </div>

      {stand.phase === "start" && (
        <>
          <div className="flex min-w-0 flex-col gap-3 p-4">
            <p className="text-base">{t("Du hältst das Handy und spielst die Richter:in. Lies die Ansagen laut vor und schau zu, wie Mensch und Hund arbeiten.")}</p>
            <p className="text-base">{t("Sag dem Hund nichts. Nach jeder Übung trägst du die Punkte ein, Abzüge ziehst du mit einem Tipp ab.")}</p>
            <h3 className="pt-2 font-semibold">{ausgelost && stand.folge ? t("Ausgeloste Reihenfolge") : t("Reihenfolge")}</h3>
            <ol className="flex list-decimal flex-col gap-1 pl-5 [overflow-wrap:anywhere]">
              {geordnet.map((x) => (
                <li key={x.exerciseId}>{name(x)}</li>
              ))}
            </ol>
            {ausgelost && (
              <Button type="button" variant="outline" className="min-h-11" onClick={lose}>
                {stand.folge ? t("Neu auslosen") : t("Reihenfolge auslosen")}
              </Button>
            )}
          </div>
          <Leiste>
            <Button type="button" className={GROSS} disabled={!u} onClick={() => zeige(0)}>
              {t("Los geht’s")}
            </Button>
          </Leiste>
        </>
      )}

      {stand.phase === "uebung" && u && (
        <>
          <div className="flex min-w-0 flex-col gap-4 p-4 [overflow-wrap:anywhere]">
            <h3 className="text-2xl font-semibold tracking-tight">{name(u)}</h3>
            {jetzt ? (
              <div role="status" className="flex flex-col gap-3">
                {jetzt.ansage ? (
                  <div className="rounded-lg border-2 border-primary p-3">
                    <p className="text-sm font-semibold text-primary-text">{t("Laut ansagen")}</p>
                    <p className="text-3xl font-semibold text-balance">{t(jetzt.ansage)}</p>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-muted-foreground">{t("Darauf achten")}</p>
                )}
                {jetzt.text !== jetzt.ansage && <p className={jetzt.ansage ? "text-lg" : "text-3xl font-semibold text-balance"}>{t(jetzt.text)}</p>}
                {danach && <p className="text-sm text-muted-foreground">{t("Danach: {schritt}", { schritt: t(danach.text) })}</p>}
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-muted-foreground">{t("Darauf achten")}</p>
                <p className="text-lg whitespace-pre-line">{hinweise ?? t("Zu dieser Übung gibt es keine Hinweise.")}</p>
              </div>
            )}
          </div>
          <Leiste>
            <Button type="button" className={GROSS} onClick={() => (danach ? tippe({ schritt: schritt + 1 }) : tippe({ phase: "punkte", vorher: [] }))}>
              {danach ? t("Weiter") : t("Punkte eintragen")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 text-muted-foreground"
              onClick={() => (schritt > 0 ? tippe({ schritt: schritt - 1 }) : nr > 0 ? tippe({ phase: "punkte", nr: nr - 1, vorher: [] }) : tippe({ phase: "start" }))}
            >
              {t("Zurück")}
            </Button>
          </Leiste>
        </>
      )}

      {stand.phase === "punkte" && u && (
        <>
          <div className="flex min-w-0 flex-col gap-4 p-4 [overflow-wrap:anywhere]">
            <h3 className="text-2xl font-semibold tracking-tight">{name(u)}</h3>
            {u.maxPoints === 0 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label={name(u)}>
                {[
                  { schluessel: "ja", label: t("Gelungen") },
                  { schluessel: "nein", label: t("Nicht gelungen") },
                ].map(({ schluessel, label }) => (
                  <Chip key={schluessel} haken gewaehlt={wert === schluessel} onClick={() => werte(schluessel)}>
                    {label}
                  </Chip>
                ))}
              </div>
            ) : (
              <>
                <p role="status" className="text-center">
                  {wert === "" ? (
                    <span className="text-2xl font-semibold">{t("Nicht gezeigt")}</span>
                  ) : (
                    <>
                      <span className="text-6xl font-semibold tabular-nums">{punkteZahl(abzug(wert, 0, u.maxPoints), sprache)}</span>
                      <span className="text-lg text-muted-foreground"> {t("von {max}", { max: u.maxPoints })}</span>
                    </>
                  )}
                </p>
                <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("Punkte abziehen")}>
                  {ABZUEGE.map((a) => (
                    <Button key={a} type="button" variant="outline" className="min-h-14 text-lg" onClick={() => werte(punkteZahl(abzug(wert, a, u.maxPoints), sprache))}>
                      −{a === 0.5 ? "½" : a}
                    </Button>
                  ))}
                </div>
              </>
            )}
            <Button type="button" variant="ghost" className="min-h-11" disabled={stand.vorher.length === 0} onClick={zuruecknehmen}>
              {t("Zurücknehmen")}
            </Button>
          </div>
          <Leiste>
            <Button
              type="button"
              className={GROSS}
              disabled={u.maxPoints === 0 && wert === undefined}
              onClick={() => weiterNach({ ...stand.werte, [u.exerciseId]: u.maxPoints === 0 || wert === "" ? (wert ?? "") : (wert && istGueltigePunktzahl(wert, u.maxPoints) ? wert : punkteZahl(u.maxPoints, sprache)) })}
            >
              {stand.korrektur ? t("Zurück zur Übersicht") : nr + 1 >= geordnet.length ? t("Fertig, zur Übersicht") : t("Fertig, nächste Übung")}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => weiterNach({ ...stand.werte, [u.exerciseId]: "" })}>
              {t("Nicht gezeigt")}
            </Button>
          </Leiste>
        </>
      )}

      {stand.phase === "ende" && (
        <>
          <div className="flex min-w-0 flex-col gap-3 p-4">
            <p className="text-base font-semibold">{t("Fertig. Gib das Handy zurück.")}</p>
            <p className="text-sm text-muted-foreground">{t("Zum Ändern eine Übung antippen.")}</p>
            <ol className="flex flex-col gap-2">
              {geordnet.map((x, i) => {
                const w = stand.werte[x.exerciseId];
                return (
                  <li key={x.exerciseId}>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-auto min-h-12 w-full justify-between gap-3 py-2 text-left whitespace-normal"
                      onClick={() => tippe({ phase: "punkte", nr: i, korrektur: true, vorher: [] })}
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">{name(x)}</span>
                      <span className="shrink-0 font-semibold">
                        {!w ? t("Nicht gezeigt") : x.maxPoints === 0 ? (w === "ja" ? t("Gelungen") : t("Nicht gelungen")) : `${w} / ${x.maxPoints}`}
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ol>
          </div>
          <Leiste>
            {summe.hoechstens > 0 && summe.gueltig && (
              <p className="text-center text-lg font-semibold">
                {t("{punkte} von {max} Punkten", { punkte: punkteZahl(summe.punkte, sprache), max: summe.hoechstens })}
              </p>
            )}
            <Button type="button" className={GROSS} disabled={summe.gezeigt === 0 || !summe.gueltig} onClick={onSpeichern}>
              {t("Weiter zum Speichern")}
            </Button>
          </Leiste>
        </>
      )}
    </div>
  );
}

/** Die Knöpfe unten, wo der Daumen liegt. */
function Leiste({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-surface-border bg-popover px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>;
}
