"use client";

import { useEffect, useState } from "react";
import { ChevronDown, LifeBuoy, StickyNote, TrendingUp } from "lucide-react";
import { LaufschemaKnopf } from "@/components/training/laufschema-knopf";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Bewertung } from "@/lib/eintragen";
import { kurzeHaptik } from "@/lib/haptik";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { beende, bewerte, nochmal, restSekunden, weiter, type Lauf } from "@/lib/training-vorschlag";
import { steigerungZu, tippsZu } from "@/lib/uebungs-tipps";
import { useWakeLock } from "@/lib/use-wake-lock";
import { cn } from "@/lib/utils";

/** Bleibt beim Scrollen über der unteren Leiste stehen: Auf dem Platz muss der nächste Tipp ohne Suchen gehen. */
export const DAUMENLEISTE =
  "sticky bottom-[calc(4.3rem+env(safe-area-inset-bottom))] z-30 -mx-4 border-t border-border/60 bg-background px-4 py-2 md:bottom-0 md:mx-0 md:px-0";

const uhr = (sekunden: number) => `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, "0")}`;

/**
 * Während des Trainings: eine Übung groß auf dem Bildschirm, darunter, worauf es ankommt, und drei Knöpfe für den
 * Daumen. Die Zeit ist ein Anhalt, weiter geht es erst auf Tippen. Lief es mäßig, kommt erst eine Hilfe, wie die
 * Übung leichter wird, und der Weg für einen zweiten Versuch.
 */
export function TrainingLaeuft({
  lauf,
  kriterien,
  pruefungen,
  onChange,
}: {
  lauf: Lauf;
  /** Woran die Richter:in die laufende Übung misst (Katalog); null bei eigenen Übungen. */
  kriterien: string | null;
  /** Ziele und Sportarten des Hundes, die eigenen Ziele zuerst: Daraus kommt das Laufschema. */
  pruefungen: readonly (string | null)[];
  onChange: (lauf: Lauf) => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [hakt, setHakt] = useState(false);
  const [ganz, setGanz] = useState(false);
  useWakeLock(true);
  useEffect(() => {
    const takt = setInterval(() => setJetzt(Date.now()), 500);
    return () => clearInterval(takt);
  }, []);

  const uebung = lauf.uebungen[lauf.index];
  const name = katalogName(uebung, sprache);
  const rest = restSekunden(lauf, jetzt);
  const letzte = lauf.index + 1 === lauf.uebungen.length;
  const tipps = tippsZu(uebung.name);
  const schwerer = steigerungZu(uebung.name, uebung.zuletzt?.gutInFolge ?? 0);

  function geheWeiter(von: Lauf) {
    setHakt(false);
    setGanz(false);
    onChange(weiter(von));
  }

  function tippe(bewertung: Bewertung) {
    kurzeHaptik();
    const neu = bewerte(lauf, bewertung);
    if (bewertung !== "maessig") return geheWeiter(neu);
    onChange(neu);
    setHakt(true);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-w-0 items-center gap-3">
        <p className="shrink-0 text-sm text-muted-foreground" aria-live="polite">
          {t("Übung {n} von {gesamt}", { n: lauf.index + 1, gesamt: lauf.uebungen.length })}
        </p>
        <div className="flex min-w-0 flex-1 gap-1" aria-hidden>
          {lauf.uebungen.map((_, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-200", i <= lauf.index ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <Button type="button" variant="ghost" size="sm" className="-mr-2 shrink-0 coarse:min-h-11" onClick={() => onChange(beende(lauf))}>
          {t("Beenden")}
        </Button>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{name}</h2>
        {!hakt && (
          <div className="flex min-w-0 items-center justify-between gap-3">
            <p className="flex min-w-0 flex-wrap items-baseline gap-x-2" role="timer">
              <span className={cn("text-5xl font-semibold tabular-nums", rest === 0 && "text-muted-foreground")}>{uhr(rest)}</span>
              <span className="text-sm text-muted-foreground">{rest === 0 ? t("Zeit ist um. Hört mit etwas auf, das klappt.") : t("für diese Übung")}</span>
            </p>
            <LaufschemaKnopf key={lauf.index} name={uebung.name} pruefungen={pruefungen} />
          </div>
        )}
      </div>

      {hakt ? (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex flex-col gap-4">
            <p className="flex items-center gap-2 font-medium">
              <LifeBuoy className="size-5 shrink-0 text-primary-text" aria-hidden />
              {t("So wird es leichter")}
            </p>
            <Tipps tipps={tipps} />
            <div className="flex flex-col gap-1">
              <Button
                type="button"
                className="h-12 text-base"
                onClick={() => {
                  setHakt(false);
                  onChange(nochmal(lauf));
                }}
              >
                {t("Noch einmal, leichter")}
              </Button>
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => geheWeiter(lauf)}>
                {letzte ? t("Fertig für heute") : t("Weiter zur nächsten Übung")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Nach dem zweiten Versuch nicht mehr: Da soll es gerade leichter werden. */}
          {schwerer && lauf.werte[lauf.index] === null && (
            <Card size="sm" className="border-primary/40 bg-primary/5">
              <CardContent className="flex min-w-0 items-start gap-3">
                <TrendingUp className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden />
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-medium">{t("Heute eine Stufe schwerer")}</p>
                  <p>{t(schwerer)}</p>
                  <p className="pt-1 text-sm text-muted-foreground">
                    {t("Lief zuletzt {n}-mal hintereinander gut. Klappt es nicht, macht es wie beim letzten Mal.", { n: uebung.zuletzt!.gutInFolge })}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {uebung.zuletzt?.notiz && (
            <p className="flex min-w-0 items-start gap-2 text-sm">
              <StickyNote className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{t("Vom letzten Mal: {notiz}", { notiz: uebung.zuletzt.notiz })}</span>
            </p>
          )}

          {kriterien && (
            <div className="flex flex-col items-start gap-1">
              <h3 className="text-sm font-medium">{t("Darauf kommt es an")}</h3>
              <p className={cn("text-sm text-muted-foreground [overflow-wrap:anywhere]", !ganz && "line-clamp-3")}>{kriterien}</p>
              {kriterien.length > 130 && !ganz && (
                <button type="button" className="text-sm text-primary-text underline-offset-4 hover:underline coarse:min-h-11" onClick={() => setGanz(true)}>
                  {t("Ganz lesen")}
                </button>
              )}
            </div>
          )}

          <details key={lauf.index} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <LifeBuoy className="size-4 shrink-0 text-primary-text" aria-hidden />
              <span className="flex-1">{t("Hilfe, wenn es hakt")}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="pt-1 pb-2">
              <Tipps tipps={tipps} />
            </div>
          </details>

          <div className={cn(DAUMENLEISTE, "flex flex-col gap-1")}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium" id="wie-lief-es">
                {t("Wie lief es?")}
              </h3>
              <Button type="button" variant="ghost" size="sm" className="-mr-2 text-muted-foreground coarse:min-h-11" onClick={() => geheWeiter(lauf)}>
                {t("Überspringen")}
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="wie-lief-es">
              {(
                [
                  ["maessig", t("Mäßig")],
                  ["gut", t("Gut")],
                  ["top", t("Top")],
                ] as const
              ).map(([wert, text]) => (
                <Button key={wert} type="button" variant="outline" className="h-14 min-w-0 text-base" onClick={() => tippe(wert)}>
                  {text}
                </Button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Tipps({ tipps }: { tipps: readonly string[] }) {
  const t = useT();
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
      {tipps.map((tipp) => (
        <li key={tipp}>{t(tipp)}</li>
      ))}
    </ul>
  );
}
