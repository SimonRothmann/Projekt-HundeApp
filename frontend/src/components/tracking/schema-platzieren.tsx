"use client";

import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, RotateCw, Shuffle } from "lucide-react";
import { AufzeichnungVollbild } from "@/components/tracking/aufzeichnung-vollbild";
import { TrackMap } from "@/components/tracking/track-map";
import { Button } from "@/components/ui/button";
import { haversineMeters } from "@/lib/geo";
import { useT } from "@/lib/i18n";
import { SCHEMA_FARBE } from "@/lib/karte/spur-daten";
import type { Punkt } from "@/lib/laufschema";
import { aufKarte, type Koordinate, type Platz } from "@/lib/schema-karte";

/** Näher dran zählt als "am Start": Genauer ist das GPS nicht. */
const AM_START_M = 8;

/**
 * Ein Schema auf der Karte an seinen Platz legen: Es erscheint am eigenen Standort, lässt sich mit dem Finger ziehen und
 * mit dem Regler um den Start drehen. Gestartet wird erst dort - bis dahin zeigt die Karte, wo man selbst steht.
 */
export function SchemaPlatzieren({ titel, angaben, weg, punkte = [], los, onLos, onAbbrechen, onAndereForm }: {
  titel: string;
  /** Was das für ein Schema ist, kurz ("≈ 310 Schritte · 2 Winkel"). */
  angaben: string;
  /** In Metern, Start bei 0/0. */
  weg: Punkt[];
  punkte?: { ort: Punkt; zeichen: string }[];
  /** Beschriftung des Startknopfs. */
  los: string;
  onLos: (platz: Platz) => void;
  onAbbrechen: () => void;
  onAndereForm?: () => void;
}) {
  const t = useT();
  const [standort, setStandort] = useState<(Koordinate & { genauigkeit: number }) | null>(null);
  /** GeolocationPositionError.code */
  const [fehler, setFehler] = useState<number | null>(null);
  const [versuch, setVersuch] = useState(0);
  // Solange niemand das Schema bewegt hat, rückt es mit jeder genaueren Messung nach (`sicht`: dann auch die Karte).
  const [start, setStart] = useState<(Koordinate & { genauigkeit: number; sicht: number }) | null>(null);
  const [winkel, setWinkel] = useState(0);
  // Die Karte passt sich erst ein, wenn der Regler ruht.
  const [ruhigerWinkel, setRuhigerWinkel] = useState(0);
  useEffect(() => {
    const zeitgeber = setTimeout(() => setRuhigerWinkel(winkel), 500);
    return () => clearTimeout(zeitgeber);
  }, [winkel]);

  useEffect(() => {
    const nr = navigator.geolocation?.watchPosition(
      ({ coords }) => {
        const ort = { latitude: coords.latitude, longitude: coords.longitude, genauigkeit: coords.accuracy };
        setFehler(null);
        setStandort(ort);
        setStart((vorher) => (!vorher || ort.genauigkeit < vorher.genauigkeit ? { ...ort, sicht: ort.genauigkeit } : vorher));
      },
      (e) => setFehler(e.code),
      { enableHighAccuracy: true, maximumAge: 1000 },
    );
    return () => {
      if (nr !== undefined) navigator.geolocation.clearWatch(nr);
    };
  }, [versuch]);

  const platz = useMemo(() => start && { latitude: start.latitude, longitude: start.longitude, winkel: (winkel + 360) % 360 }, [start, winkel]);
  const schema = useMemo(
    () =>
      platz && start && {
        linien: [{ orte: weg.map((p) => aufKarte(p, platz)), farbe: SCHEMA_FARBE }],
        punkte: [{ ort: aufKarte([0, 0], platz), farbe: SCHEMA_FARBE, zeichen: "S" }, ...punkte.map((p) => ({ ort: aufKarte(p.ort, platz), farbe: SCHEMA_FARBE, zeichen: p.zeichen }))],
        standort,
        sicht: `${ruhigerWinkel} ${start.sicht} ${weg[weg.length - 1]}`,
      },
    [platz, weg, punkte, standort, ruhigerWinkel, start],
  );
  const bisStart = standort && platz ? haversineMeters(standort, platz) : null;

  return (
    <AufzeichnungVollbild
      ohneSperre
      titel={titel}
      statusZusatz={angaben}
      abschlussLabel={los}
      abschlussGesperrt={!platz}
      onAbschluss={() => platz && onLos(platz)}
      onAbbrechen={onAbbrechen}
      aktionen={
        platz && (
          <>
            <p className="min-h-10 text-sm text-muted-foreground" aria-live="polite">
              {bisStart != null && bisStart > AM_START_M
                ? t("Noch {n} m bis zum Start (S). Geh hin und tippe dort auf „{los}“.", { n: Math.round(bisStart), los })
                : t("Zieh die Linie an ihren Platz oder tippe auf die Karte, wo der Start (S) hin soll. Oben links gibt es auch das Luftbild.")}
            </p>
            <div className="flex items-center gap-3">
              <RotateCw className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                type="range"
                min={-180}
                max={180}
                value={winkel}
                onChange={(e) => setWinkel(Number(e.target.value))}
                aria-label={t("Drehen")}
                aria-valuetext={t("{n} Grad", { n: winkel })}
                className="h-11 min-w-0 flex-1 accent-primary"
              />
              {onAndereForm && (
                <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={onAndereForm}>
                  <Shuffle className="size-4" />
                  {t("Andere Form")}
                </Button>
              )}
            </div>
          </>
        )
      }
    >
      {schema ? (
        <TrackMap
          fill
          points={[]}
          schema={schema}
          onSchema={{
            // Genauigkeit 0: Ab jetzt rückt keine Messung mehr nach.
            ziehen: (breite, laenge) => setStart((v) => v && { ...v, latitude: v.latitude + breite, longitude: v.longitude + laenge, genauigkeit: 0 }),
            tippen: (ort) => setStart((v) => v && { ...v, ...ort, genauigkeit: 0 }),
          }}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground" role="status">
          {fehler ? (
            <>
              <p className="text-balance">
                {fehler === GeolocationPositionError.PERMISSION_DENIED
                  ? t("Dogity darf deinen Standort nicht sehen. Erlaube ihn in den Einstellungen deines Handys und versuch es dann noch einmal.")
                  : t("Standort konnte nicht ermittelt werden.")}
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setFehler(null);
                  setVersuch((n) => n + 1);
                }}
              >
                {t("Erneut versuchen")}
              </Button>
            </>
          ) : (
            <>
              <LoaderCircle className="size-6 animate-spin motion-reduce:animate-none" aria-hidden />
              <p>{t("Dein Standort wird gesucht…")}</p>
            </>
          )}
        </div>
      )}
    </AufzeichnungVollbild>
  );
}
