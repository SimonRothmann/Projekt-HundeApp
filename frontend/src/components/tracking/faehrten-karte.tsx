"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Pause, Play } from "lucide-react";
import { TrackLegend, TrackMap } from "@/components/tracking/track-map";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useT } from "@/lib/i18n";
import { abspielPlan, minutenText, positionBei, type AbspielPlan } from "@/lib/karte/abspielen";
import type { Position } from "@/lib/karte/spur-daten";
import type { GpsTrack, GpsWalkPoint } from "@/lib/types";

type PunktRef = RefObject<((stelle: Position | null) => void) | null>;

/** Karte einer gespeicherten Fährte samt Legende, Abspielen eines Ablaufs und Färbung nach Tempo. */
export function FaehrtenKarte({ track, liveWalkRunPoints }: { track: GpsTrack; liveWalkRunPoints?: GpsWalkPoint[] }) {
  const t = useT();
  const punktRef: PunktRef = useRef(null);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [tempo, setTempo] = useState(false);

  const abspielbar = useMemo(
    () =>
      track.walkRuns.flatMap((run, index) => {
        const plan = abspielPlan(run.points);
        return plan ? [{ run, plan, nummer: index + 1 }] : [];
      }),
    [track.walkRuns],
  );
  // Ohne Wahl der zuletzt gelaufene. Während einer Aufzeichnung gibt es hier nichts Neues.
  const aktuell = liveWalkRunPoints?.length
    ? undefined
    : (abspielbar.find((a) => a.run.id === gewaehlt) ??
      [...abspielbar].sort((a, b) => Date.parse(b.run.points[0].timestamp) - Date.parse(a.run.points[0].timestamp))[0]);

  return (
    <>
      <TrackMap
        points={track.points}
        walkRuns={track.walkRuns}
        liveWalkRunPoints={liveWalkRunPoints}
        art={track}
        tempoRun={tempo ? aktuell?.run : null}
        punktRef={punktRef}
      />
      {aktuell && (
        <div className="flex flex-col gap-2">
          <Abspielleiste key={aktuell.run.id} plan={aktuell.plan} punktRef={punktRef} />
          <div className="flex flex-wrap items-center gap-2">
            {abspielbar.length > 1 &&
              abspielbar.map((a) => (
                <Chip key={a.run.id} kompakt haken gewaehlt={a === aktuell} onClick={() => setGewaehlt(a.run.id)}>
                  {t("Ablauf {nummer}", { nummer: a.nummer })}
                </Chip>
              ))}
            <div className="ml-auto flex gap-2">
              <Chip kompakt haken gewaehlt={!tempo} onClick={() => setTempo(false)}>
                {t("Abweichung")}
              </Chip>
              <Chip kompakt haken gewaehlt={tempo} onClick={() => setTempo(true)}>
                {t("Tempo")}
              </Chip>
            </div>
          </div>
        </div>
      )}
      <TrackLegend walkRuns={track.walkRuns} art={track} points={track.points} tempo={tempo && !!aktuell} />
    </>
  );
}

/** Abspielen, Regler und Zeit in einer Zeile. Verschwindet sie (anderer Ablauf, Aufzeichnung), geht der Punkt mit. */
function Abspielleiste({ plan, punktRef }: { plan: AbspielPlan; punktRef: PunktRef }) {
  const t = useT();
  const [laeuft, setLaeuft] = useState(false);
  const [stelle, setStelle] = useState(0);
  // Genauer als der State, der nur rund zehnmal je Sekunde gesetzt wird.
  const stelleRef = useRef(0);

  function springen(ms: number) {
    stelleRef.current = ms;
    setStelle(ms);
    punktRef.current?.(positionBei(plan, ms));
  }

  useEffect(() => {
    const punkt = punktRef;
    return () => punkt.current?.(null);
  }, [punktRef]);

  useEffect(() => {
    if (!laeuft) return;
    let zuletzt = performance.now();
    let angezeigt = zuletzt;
    let bild = requestAnimationFrame(function weiter(jetzt) {
      stelleRef.current = Math.min(plan.dauerMs, stelleRef.current + Math.max(0, jetzt - zuletzt) * plan.faktor);
      zuletzt = jetzt;
      punktRef.current?.(positionBei(plan, stelleRef.current));
      const fertig = stelleRef.current >= plan.dauerMs;
      if (fertig || jetzt - angezeigt >= 100) {
        angezeigt = jetzt;
        setStelle(stelleRef.current);
      }
      if (fertig) setLaeuft(false);
      else bild = requestAnimationFrame(weiter);
    });
    const beiVerstecken = () => {
      if (document.hidden) setLaeuft(false);
    };
    document.addEventListener("visibilitychange", beiVerstecken);
    return () => {
      cancelAnimationFrame(bild);
      document.removeEventListener("visibilitychange", beiVerstecken);
    };
  }, [laeuft, plan, punktRef]);

  const max = Math.ceil(plan.dauerMs / 1000);
  const von = minutenText(stelle);
  const bis = minutenText(plan.dauerMs);

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="coarse:size-11"
        aria-label={laeuft ? t("Anhalten") : t("Ablauf abspielen")}
        onClick={() => {
          if (!laeuft) springen(stelleRef.current >= plan.dauerMs ? 0 : stelleRef.current);
          setLaeuft(!laeuft);
        }}
      >
        {laeuft ? <Pause /> : <Play />}
      </Button>
      <input
        type="range"
        min={0}
        max={max}
        value={Math.ceil(stelle / 1000)}
        onChange={(e) => {
          setLaeuft(false);
          springen(Math.min(plan.dauerMs, Number(e.target.value) * 1000));
        }}
        aria-label={t("Stelle im Ablauf")}
        aria-valuetext={t("{von} von {bis} Minuten", { von, bis })}
        className="h-11 min-w-0 flex-1 accent-primary"
      />
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
        {von} / {bis}
      </span>
    </div>
  );
}
