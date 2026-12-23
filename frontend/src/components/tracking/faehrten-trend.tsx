"use client";

import { useEffect, useState } from "react";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import type { DogTrackConditions, DogTrackCornerGroup, DogTrackDistractions, DogTrackMaterialGroup, DogTrackStats } from "@/lib/types";
import { befundSatz, gruppenName, MERKMAL_NAMEN } from "@/lib/faehrten-bedingungen";
import { ampelStufe, type Ampel } from "@/lib/spur-ampel";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat, zahlText } from "@/lib/ortsformat";
import { cn } from "@/lib/utils";
import { tagAlsDatum } from "@/lib/kalendertag";

/** Ab dieser Veränderung der Bewertung (Sterne) gilt eine Übung als besser oder schlechter statt "stabil". */
export const BESSER_AB = 0.25;

// Bewertungstrend als Pfeil: steigend (grün) / fallend (rot) / stabil.
// null (zu wenige Durchgänge) und eine Veränderung unter 0,25 zeigen beide "→ stabil".
export function TrendBadge({ trend }: { trend: number | null }) {
  const t = useT();
  const sprache = useSprache();
  if (trend === null || Math.abs(trend) < BESSER_AB) return <span className="text-muted-foreground">{t("→ stabil")}</span>;
  if (trend > 0)
    return (
      <span className="flex items-center gap-0.5 text-erfolg-text">
        <TrendingUp className="size-3.5" /> +{zahlText(trend, sprache)}
      </span>
    );
  return (
    <span className="flex items-center gap-0.5 text-destructive">
      <TrendingDown className="size-3.5" /> {zahlText(trend, sprache)}
    </span>
  );
}

/**
 * Trend der Fährten in Worten statt als nacktes "+1,3": Ein Plus bei der
 * Abweichung hieß "weniger Abweichung, also besser" - das konnte niemand
 * ablesen. `aenderung` ist die Änderung der mittleren Abweichung in Metern
 * (jüngere Hälfte der Abläufe minus ältere): negativ = näher an der Fährte.
 */
function AbweichungsTrend({ aenderung }: { aenderung: number }) {
  const t = useT();
  const sprache = useSprache();
  const titel = t("Mittlere Abweichung der jüngeren Hälfte der Abläufe im Vergleich zur älteren");
  const meter = zahlText(Math.abs(aenderung), sprache);
  if (Math.abs(aenderung) < 0.25)
    return (
      <span className="text-muted-foreground" title={titel}>
        {t("Abweichung gleich geblieben")}
      </span>
    );
  if (aenderung < 0)
    return (
      <span className="flex items-center gap-0.5 text-erfolg-text" title={titel}>
        <TrendingUp className="size-3.5 shrink-0" /> {t("{meter} m näher an der Fährte", { meter })}
      </span>
    );
  return (
    <span className="flex items-center gap-0.5 text-destructive" title={titel}>
      <TrendingDown className="size-3.5 shrink-0" /> {t("{meter} m weiter weg von der Fährte", { meter })}
    </span>
  );
}

/**
 * Wie sauber der Hund seine Winkel abläuft - nach links, rechts und spitz getrennt, mit der Zahl
 * der erreichten Winkel ("links 80 % von 10"). Der Server liefert nur Gruppen mit genug Winkeln;
 * ohne Gruppen erscheint nichts. Bewusst keine Note und keine Farbe: Es zeigt, welche Winkel
 * schwerer fallen, nicht ob der Hund "gut" ist.
 */
function WinkelGruppen({ gruppen }: { gruppen: DogTrackCornerGroup[] }) {
  const t = useT();
  if (gruppen.length === 0) return null;

  const zeile = (g: DogTrackCornerGroup): string => {
    const werte = { prozent: g.cleanPercent, anzahl: g.reached };
    if (g.group === 0) return t("links {prozent} % von {anzahl}", werte);
    if (g.group === 1) return t("rechts {prozent} % von {anzahl}", werte);
    return t("spitz {prozent} % von {anzahl}", werte);
  };

  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
      <span className="font-medium" title={t("Anteil der erreichten Winkel, bei denen der Hund nicht über die Linie hinausgelaufen ist")}>
        {t("Winkel sauber")}
      </span>
      {gruppen.map((g) => (
        <span key={g.group}>{zeile(g)}</span>
      ))}
    </div>
  );
}

/**
 * Wie oft der Hund Gegenstände eines Materials gefunden (verwiesen oder aufgenommen) hat - "Leder 90 % von 10".
 * Der Server liefert nur Materialien mit genug bewerteten Gegenständen; ohne Daten erscheint nichts. Wie bei
 * den Winkeln keine Note und keine Farbe.
 */
function MaterialQuoten({ gruppen }: { gruppen: DogTrackMaterialGroup[] }) {
  const t = useT();
  if (gruppen.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
      <span className="font-medium" title={t("Anteil der Gegenstände, die der Hund verwiesen oder aufgenommen hat")}>
        {t("Gegenstände nach Material")}
      </span>
      {gruppen.map((g) => (
        <span key={g.material}>{t("{material} {prozent} % von {anzahl}", { material: t(g.material), prozent: g.foundPercent, anzahl: g.rated })}</span>
      ))}
    </div>
  );
}

/** "Verleitungen gehalten: 4 von 5" - der Server liefert die Zahlen erst ab drei erreichten Verleitungen. Keine Note. */
function VerleitungsStand({ stand }: { stand: DogTrackDistractions | null | undefined }) {
  const t = useT();
  if (!stand) return null;
  return (
    <div className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
      <span className="font-medium" title={t("Verleitungen, bei denen der Hund höchstens 8 m von der gelegten Linie abgewichen ist")}>
        {t("Verleitungen gehalten")}
      </span>{" "}
      {t("{gehalten} von {anzahl}", { gehalten: stand.held, anzahl: stand.reached })}
    </div>
  );
}

/**
 * Vergleich der Fährten der letzten 365 Tage nach Untergrund, Bodenzustand, Temperatur, Wind und Liegezeit, zugeklappt.
 * Je Merkmal eine Liste (bei 375 px keine breite Tabelle); oben "Was auffällt" in höchstens drei beschreibenden Sätzen.
 * Keine Farbe, keine Note: Es zeigt, wo Unterschiede liegen, nicht warum.
 */
function Bedingungen({ bedingungen }: { bedingungen: DogTrackConditions | null | undefined }) {
  const t = useT();
  const sprache = useSprache();
  if (!bedingungen || bedingungen.features.length === 0) return null;
  const zahl = (wert: number) => zahlText(wert, sprache);

  return (
    <details className="group mt-1 min-w-0 text-xs">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
        {t("Bedingungen")}
      </summary>
      <div className="flex flex-col gap-3 pb-1 text-muted-foreground">
        <p className="leading-snug">{t("Fährten der letzten 365 Tage; eine Gruppe erscheint ab 3 Abläufen.")}</p>
        {bedingungen.notes.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="font-medium text-foreground">{t("Was auffällt")}</span>
            <ul className="flex flex-col gap-1">
              {bedingungen.notes.map((n) => (
                <li key={`${n.feature}-${n.metric}`} className="[overflow-wrap:anywhere]">
                  {befundSatz(n, t, zahl)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {bedingungen.features.map((f) => (
          <div key={f.feature} className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-foreground">{t(MERKMAL_NAMEN[f.feature])}</span>
            <ul className="flex flex-col divide-y divide-surface-border">
              {f.groups.map((g) => (
                <li key={g.key} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1 [overflow-wrap:anywhere]">
                  <span className="font-medium text-foreground">{gruppenName(f.feature, g.key, t)}</span>
                  <span>{g.runs === 1 ? t("1 Ablauf") : t("{n} Abläufe", { n: g.runs })}</span>
                  <span>{t("Ø {meter} m", { meter: zahl(g.avgDeviationMeters) })}</span>
                  {g.foundPercent != null && <span>{t("Fundquote {prozent} %", { prozent: g.foundPercent })}</span>}
                  {g.cleanCornerPercent != null && <span>{t("Winkel sauber {prozent} %", { prozent: g.cleanCornerPercent })}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

const AMPEL_BALKEN: Record<Ampel, string> = {
  // Aus CSS-Variablen (globals.css): im Modus "Farbsichere Darstellung" Blau, Gelb, Rot.
  gruen: "bg-ampel-balken-gruen",
  gelb: "bg-ampel-balken-gelb",
  rot: "bg-ampel-balken-rot",
};

/**
 * Fährten-Entwicklung eines Hundes: die jüngsten ausgewerteten Abläufe als
 * kleiner Balkenverlauf (Anteil "auf Fährte") plus Trend. Rendert nichts,
 * wenn der Hund zu wenige ausgewertete Fährten hat - so bleibt die Karte für
 * Hunde ohne Fährtenarbeit unverändert.
 *
 * Eine Komponente für zwei Orte: die Statistikseite (ab dem ersten Ablauf)
 * und die Hundeseite (ab drei Abläufen); beide zeigen die Balken nach
 * Abweichung gefärbt und beschriftet. Die Unterschiede sind Eigenschaften,
 * keine zweite Fassung - Abruf, Trend-Pfeil und Fehlerverhalten sind dieselben.
 *
 * Gemessen wird die Linie des HUNDEFÜHRERS (siehe GpsTrackEvaluator) - daher
 * die bewusst zurückhaltende Beschriftung.
 */
export function FaehrtenTrend({
  dogId,
  mindestens = 1,
  hoechstens,
  className = "border-t pt-2",
  stats: vorgegeben,
}: {
  dogId: string;
  /** Wie viele ausgewertete Abläufe es geben muss, damit etwas erscheint. */
  mindestens?: number;
  /** Nur die jüngsten so viele Abläufe zeigen; ohne Angabe alle, die der Server liefert. */
  hoechstens?: number;
  className?: string;
  /**
   * Schon geladene Auswertung des Hundes. Die Hundeseite braucht dieselben
   * Zahlen für die Tageszeilen des Tagebuchs und lädt sie einmal für beide;
   * ohne Angabe holt sich der Verlauf seine Daten selbst. null = noch nicht da.
   */
  stats?: DogTrackStats | null;
}) {
  const t = useT();
  const sprache = useSprache();
  const [eigene, setEigene] = useState<DogTrackStats | null>(null);
  const stats = vorgegeben !== undefined ? vorgegeben : eigene;

  useEffect(() => {
    if (vorgegeben !== undefined) return;
    let active = true;
    api
      .get<DogTrackStats>(`/api/stats/dogs/${dogId}/tracks`)
      .then((data) => {
        if (active) setEigene(data);
      })
      .catch(() => {
        // Still: der Block ist optional, ein Fehler soll die Karte nicht stören.
        if (active) setEigene({ runs: [], deviationTrend: null, onTrackTrend: null });
      });
    return () => {
      active = false;
    };
  }, [dogId, vorgegeben]);

  if (stats === null || stats.runs.length === 0 || stats.runs.length < mindestens) return null;

  const runs = hoechstens ? stats.runs.slice(-hoechstens) : stats.runs;
  const last = runs[runs.length - 1];
  const datumFormat = ortsformat(sprache);
  const tooltip = (run: (typeof runs)[number]) =>
    t("{datum}: Ø {meter} m · {prozent} % auf der Fährte", {
      datum: tagAlsDatum(run.date).toLocaleDateString(datumFormat),
      meter: Math.round(run.avgDeviationMeters),
      prozent: Math.round(run.onTrackPercent),
    });

  return (
    <div className={className}>
      {/* flex-wrap: Der Trend steht jetzt in Worten und passt bei 375 px nicht immer daneben. */}
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
        <span className="min-w-0 font-medium text-muted-foreground">
          {runs.length === 1 ? t("Fährte · 1 Ablauf") : t("Fährte · {n} Abläufe", { n: runs.length })}
        </span>
        {stats.deviationTrend !== null && <AbweichungsTrend aenderung={stats.deviationTrend} />}
      </div>
      <div className="flex items-end gap-1" title={t("Anteil auf der Fährte je Ablauf")}>
        {runs.map((run, i) => {
          const prozent = Math.round(run.onTrackPercent);
          return (
            <div
              key={i}
              className="flex h-20 min-w-0 flex-1 flex-col items-center justify-end gap-0.5"
              title={tooltip(run)}
            >
              <span className="text-[10px] leading-none tabular-nums text-muted-foreground">{prozent}%</span>
              <div
                className={cn("w-full rounded-sm", AMPEL_BALKEN[ampelStufe(run.avgDeviationMeters)])}
                style={{ height: `${Math.max(4, Math.round(prozent * 0.56))}px` }}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[0.7rem] leading-snug text-muted-foreground">
        {t("Höhe: Anteil auf der Fährte · Farbe: mittlere Abweichung")}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("Zuletzt: Ø {meter} m · {prozent} % auf der Fährte", {
          meter: Math.round(last.avgDeviationMeters),
          prozent: Math.round(last.onTrackPercent),
        })}
        {last.articlesTotal > 0 &&
          ` · ${t("{gefunden}/{gesamt} Gegenstände", { gefunden: last.articlesFound, gesamt: last.articlesTotal })}`}
      </p>
      <WinkelGruppen gruppen={stats.cornerGroups ?? []} />
      <MaterialQuoten gruppen={stats.materialGroups ?? []} />
      <VerleitungsStand stand={stats.distractions} />
      <Bedingungen bedingungen={stats.conditions} />
    </div>
  );
}
