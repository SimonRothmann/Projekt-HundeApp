"use client";

import { ChevronRight, Info } from "lucide-react";
import type { GpsTrack, GpsWalkRun } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { aufschluesselung, bestaetigteZahlen } from "@/lib/gegenstaende";
import { istMantrailing, spurGrenzen } from "@/lib/mantrailing";
import { ABLAUF_QUELLE_GPX } from "@/lib/gpx";
import { istSchweiss } from "@/lib/spurart";
import { RueckrufZeile } from "@/components/tracking/schweiss-angaben";
import { ampelLabel, ampelStufe, type Ampel } from "@/lib/spur-ampel";
import {
  abschnittsZeilen,
  dauerText,
  hatWinkelUndSchenkel,
  winkelBeschriftung,
  zustandBeschriftung,
} from "@/lib/winkel-schenkel";
import { useSchritte } from "@/lib/use-schritte";
import { windBeschriftung, windJeSchenkel } from "@/lib/wind";

// Die Spur des Laufs. Mit Punkten und Wetter ordnet die Anzeige die Schenkel nach dem Wind ein (lib/wind.ts);
// ohne bleibt es bei Art und Grenzen.
type Spur = { kind?: number | null } & Partial<
  Pick<GpsTrack, "points" | "laidWindSpeedKmh" | "laidWindDirectionDeg" | "searchWindSpeedKmh" | "searchWindDirectionDeg">
>;

// Die Grenzen je Art stehen in lib/mantrailing.ts, die Einstufung in lib/spur-ampel.ts.
const AMPEL_KLASSE: Record<Ampel, string> = {
  // Aus CSS-Variablen (globals.css): im Modus "Farbsichere Darstellung" Blau, Gelb, Rot.
  gruen: "text-ampel-gruen",
  gelb: "text-ampel-gelb",
  rot: "text-ampel-rot",
};

function ampelClass(avgMeters: number, art?: Spur): string {
  return AMPEL_KLASSE[ampelStufe(avgMeters, spurGrenzen(art))];
}

const stopLabel: Record<number, string> = {
  0: uebersetzbar("unerklärt"),
  1: uebersetzbar("Verweisen"),
  2: uebersetzbar("erklärt"),
  3: uebersetzbar("am Winkel"),
};
const stopClass: Record<number, string> = {
  0: "border-destructive/40 text-destructive",
  1: "border-erfolg/40 text-erfolg-text",
  2: "border-border text-muted-foreground",
  3: "border-border text-muted-foreground",
};

/**
 * Winkel und Schenkel der Fährte, in Laufreihenfolge, aufklappbar (im Ergebnis-Fenster offen).
 * Nur wenn es etwas zu unterscheiden gibt: einen Winkel oder mehr als einen Schenkel. Keine Note -
 * die Zeilen sagen, WO es gehakt hat; die Deutung bleibt bei der Hundeführer:in.
 */
function WinkelUndSchenkel({ run, gross, art }: { run: GpsWalkRun; gross: boolean; art?: Spur }) {
  const t = useT();
  const schritte = useSchritte();
  const wind = windJeSchenkel(art ?? {}, run.legs ?? [], run.corners ?? []);
  if (!hatWinkelUndSchenkel(run)) return null;

  const grenzen = spurGrenzen(art);
  return (
    <details open={gross} className={cn("group min-w-0 rounded-md border border-input px-2.5", gross ? "text-sm" : "text-xs")}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
        {istSchweiss(art) ? t("Haken und Schenkel") : t("Winkel und Schenkel")}
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <ul className="flex flex-col divide-y pb-1">
        {abschnittsZeilen(run).map((zeile) => {
          const platz = "flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 py-1.5 [overflow-wrap:anywhere]";
          if (zeile.art === "schenkel") {
            const { leg } = zeile;
            const lage = wind.get(leg.number);
            // Die Jagd misst in Metern, nicht in Schritten.
            const schrittText = istSchweiss(art) ? null : schritte(leg.lengthMeters);
            return (
              <li key={`s${leg.number}`} className={platz}>
                <span className="font-medium">{t("Schenkel {nr}", { nr: leg.number })}</span>
                <span>
                  · {t("{meter} m", { meter: Math.round(leg.lengthMeters) })}
                  {schrittText ? ` ${schrittText}` : ""}
                </span>
                {lage && <span>· {t(windBeschriftung(lage))}</span>}
                {leg.durationSeconds != null && <span>· {t("{dauer} min", { dauer: dauerText(leg.durationSeconds) })}</span>}
                {leg.avgDeviationMeters != null && (
                  <span className={ampelClass(leg.avgDeviationMeters, art)}>
                    · {t("Ø {meter} m", { meter: Math.round(leg.avgDeviationMeters) })}
                  </span>
                )}
              </li>
            );
          }

          const { corner, zustand } = zeile;
          const zustandKlasse =
            zustand === "sauber"
              ? AMPEL_KLASSE.gruen
              : zustand === "ueberschossen"
                ? AMPEL_KLASSE[ampelStufe(corner.overshootMeters ?? Infinity, grenzen)]
                : "text-muted-foreground";
          return (
            <li key={`w${corner.number}`} className={platz}>
              <span className="font-medium">{winkelBeschriftung(corner, t, istSchweiss(art))}</span>
              <span className={zustandKlasse}>· {zustandBeschriftung(corner, t)}</span>
              {corner.holdSeconds > 0 && <span>· {t("Halt {sekunden} s", { sekunden: corner.holdSeconds })}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * Die Verleitungen der Fährte und wie der Ablauf damit umging: gehalten, abgewichen (mit größter Abweichung) oder nicht
 * erreicht. Nur, wenn es welche gibt; ein Halt dort bleibt erklärt und ändert nichts. Keine Note, kein Rot.
 */
function Verleitungen({ run, gross }: { run: GpsWalkRun; gross: boolean }) {
  const t = useT();
  const liste = run.distractions ?? [];
  if (liste.length === 0) return null;

  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", gross ? "text-sm" : "text-xs")}>
      <span className="font-medium">{t("Verleitungen")}</span>
      <ul className="flex flex-col">
        {liste.map((v) => {
          const text = !v.reached
            ? t("nicht erreicht")
            : v.held
              ? t("gehalten")
              : t("abgewichen, bis {meter} m", { meter: Math.round(v.maxDeviationMeters ?? 0) });
          return (
            <li key={v.number} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 [overflow-wrap:anywhere]">
              <span>{t("Verleitung {nr}", { nr: v.number })}:</span>
              <span className={v.reached ? (v.held ? "text-erfolg-text" : "text-warnung-text") : "text-muted-foreground"}>{text}</span>
              {v.reached && v.holdSeconds > 0 && <span className="text-muted-foreground">· {t("Halt {sekunden} s", { sekunden: v.holdSeconds })}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Auswertung eines Ablauf-Versuchs: Abweichung, Gegenstände, Winkel und
 * Schenkel (nur Fährte), Stockungen.
 *
 * Wichtig für die Deutung (und deshalb auch in der UI benannt): Gemessen wird
 * die Linie des HUNDEFÜHRERS. Der Hund kann im Radius der Fährtenleine
 * ausscheren und zurückkommen, ohne dass sich das Gerät bewegt - solche
 * Ausschläge sind hier unsichtbar. Sichtbar werden sie über die Stockungen:
 * sucht oder kreist der Hund, bleibt der Hundeführer stehen.
 *
 * gross: für das Ergebnis-Fenster direkt nach dem Ablaufen (ablauf-ergebnis-
 * sheet.tsx) - dieselben Werte, aber die Abweichung als Überschrift und die
 * übrigen Zahlen als Felder, die man im Stehen am Platz ohne Brille liest.
 *
 * art: die Spur des Laufs. Beim Mantrailing gelten andere Grenzen und Begriffe
 * (siehe lib/mantrailing.ts); ohne Angabe gilt die Fährte.
 */
export function WalkRunEvaluation({ run, gross = false, art }: { run: GpsWalkRun; gross?: boolean; art?: Spur }) {
  const t = useT();
  // Lose Prüfungen (== null statt === null, ?? []): aus einem älteren
  // Read-Cache oder von einem älteren Backend-Stand fehlen diese Felder ganz
  // (undefined) - ohne diese Toleranz stürzt die Fährtenansicht ab, wie
  // seinerzeit bei goal.weekConfigs.
  if (run.evaluatedAt == null || run.avgDeviationMeters == null) return null;

  // Anzeige in ganzen Metern, Ampel aber auf dem ungerundeten Wert: dieselben
  // Schwellen wie Backend (GpsTrackEvaluator) und Kartenlinie - sonst wäre
  // dieselbe Fährte hier grün und auf der Karte gelb.
  const avg = run.avgDeviationMeters;
  const stops = run.stops ?? [];
  const unexplained = stops.filter((s) => s.kind === 0).length;
  const trail = istMantrailing(art);
  const schweiss = istSchweiss(art);
  const bestaetigt = bestaetigteZahlen(run);
  const zahl = gross ? "text-sm font-medium text-foreground" : "text-xs";
  const abweichung = t("Ø {meter} m", { meter: Math.round(avg) });
  const kennzahlen = (
    <>
      {run.maxDeviationMeters != null && (
        <span className={zahl}>{t("max {meter} m", { meter: Math.round(run.maxDeviationMeters) })}</span>
      )}
      {run.onTrackPercent != null && (
        <span className={cn(zahl, gross && "w-full text-xl font-bold")}>
          {trail || schweiss
            ? t("{prozent} % auf der Spur", { prozent: Math.round(run.onTrackPercent) })
            : t("{prozent} % auf Fährte", { prozent: Math.round(run.onTrackPercent) })}
        </span>
      )}
      {run.articlesTotal != null && run.articlesTotal > 0 && (
        // Mit Angaben der Hundeführer:in zählen die bestätigten Gegenstände, sonst die GPS-Zahl wie bisher.
        <>
          <span className={zahl}>
            {schweiss
              ? t("{gefunden}/{gesamt} Betten", { gefunden: bestaetigt?.gefunden ?? run.articlesFound ?? 0, gesamt: run.articlesTotal })
              : t("{gefunden}/{gesamt} Gegenstände", { gefunden: bestaetigt?.gefunden ?? run.articlesFound ?? 0, gesamt: run.articlesTotal })}
            {(run.unrecordedArticleIds?.length ?? 0) > 0 &&
              ` · ${t("{n} ohne Aufzeichnung", { n: run.unrecordedArticleIds?.length ?? 0 })}`}
          </span>
          {bestaetigt && (
            <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{aufschluesselung(bestaetigt, t)}</span>
          )}
        </>
      )}
      {run.source === ABLAUF_QUELLE_GPX && <span className="text-xs text-muted-foreground">{t("aus GPX-Datei")}</span>}
    </>
  );

  return (
    // Kein eigener Rand/Hintergrund: Der Ablauf-Kasten (gps-track-section.tsx)
    // trägt die Werte schon - ein dritter Kasten darin machte die Zeile eng.
    <div className={cn("flex flex-col pt-1", gross ? "gap-3" : "gap-1.5")}>
      {gross ? (
        <>
          <div className="flex flex-col gap-1">
            <span className={cn("text-3xl font-semibold", ampelClass(avg, art))}>{abweichung}</span>
            <span className={cn("text-sm", ampelClass(avg, art))}>{t(ampelLabel(avg, art))}</span>
          </div>
          <div className="flex flex-wrap gap-2">{kennzahlen}</div>
        </>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={cn("text-sm font-semibold", ampelClass(avg, art))}>{abweichung}</span>
          <span className={cn("text-xs", ampelClass(avg, art))}>{t(ampelLabel(avg, art))}</span>
          {kennzahlen}
        </div>
      )}

      {schweiss && <RueckrufZeile anzahl={run.recalls} anschussGefunden={run.anschussFound} className={gross ? "text-sm font-medium text-foreground" : "text-xs"} />}

      <WinkelUndSchenkel run={run} gross={gross} art={art} />
      <Verleitungen run={run} gross={gross} />

      {stops.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {stops.slice(0, 6).map((stop, i) => (
            <Badge key={i} variant="outline" className={stopClass[stop.kind]}>
              {t(stopLabel[stop.kind])} {stop.durationSeconds}s
              {stop.markerLabel ? ` · ${stop.markerLabel}` : ""}
            </Badge>
          ))}
          {stops.length > 6 && <span className="text-xs">{t("+{n} weitere", { n: stops.length - 6 })}</span>}
        </div>
      )}

      <details className="group text-xs text-muted-foreground">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
          <Info className="size-3.5" aria-hidden />
          {t("Wie wird gemessen?")}
        </summary>
        <p className="leading-snug">
        {trail
          ? t("Gemessen wird die Linie des Hundeführers. Beim Mantrailing arbeitet der Hund an langer Leine auch neben der Spur – deshalb gelten hier {gruen} m als nah und {gelb} m als mittlere Abweichung.", {
              gruen: spurGrenzen(art).gruenBis,
              gelb: spurGrenzen(art).gelbBis,
            })
          : schweiss
            ? t("Gemessen wird die Linie des Hundeführers. Bei der Schweißfährte arbeitet der Hund am langen Riemen auch neben der Linie – deshalb gelten hier {gruen} m als nah und {gelb} m als mittlere Abweichung.", {
                gruen: spurGrenzen(art).gruenBis,
                gelb: spurGrenzen(art).gelbBis,
              })
            : t("Gemessen wird die Linie des Hundeführers – der Hund kann bis Leinenlänge abweichen, ohne dass es hier sichtbar wird.")}
        </p>
      </details>
      {unexplained > 0 && (
        <p className="text-xs text-muted-foreground">
          {unexplained === 1 ? t("1 unerklärte Stockung deutet auf Suchen hin.") : t("{n} unerklärte Stockungen deuten auf Suchen hin.", { n: unexplained })}
        </p>
      )}
    </div>
  );
}
