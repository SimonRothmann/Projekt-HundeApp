"use client";

import { useRef, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { GpsTrack } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet, BottomSheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { automatischePunkte } from "@/lib/geo";
import { legeEnde } from "@/lib/faehrte";
import {
  ABLAUF_QUELLE_GPX,
  MAX_GPX_DATEI_BYTES,
  ablaufAnfrage,
  baueGpx,
  gpxDateiname,
  kannAblaufImportieren,
  leseGpx,
  schneideZu,
  spurInfo,
  type GpxLeseFehler,
  type GpxPunkt,
  type GpxSpur,
  type ZuschnittFehler,
} from "@/lib/gpx";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { cn } from "@/lib/utils";

/** "Als GPX speichern": die Spur samt Markern und Abläufen als Datei, auf dem Gerät gebaut. */
export function GpxSpeichern({ track }: { track: GpsTrack }) {
  const t = useT();
  if (automatischePunkte(track.points).length === 0) return null;

  function herunterladen() {
    const datei = new Blob([baueGpx(track, t)], { type: "application/gpx+xml;charset=utf-8" });
    const adresse = URL.createObjectURL(datei);
    const link = document.createElement("a");
    link.href = adresse;
    link.download = gpxDateiname(track);
    // Safari lädt nur herunter, wenn das Element im Dokument hängt.
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(adresse);
  }

  return (
    <Button type="button" size="sm" variant="ghost" onClick={herunterladen}>
      <Download className="size-4" />
      {t("Als GPX speichern")}
    </Button>
  );
}

function dauerText(sekunden: number): string {
  const min = Math.floor(sekunden / 60);
  return `${min}:${String(sekunden % 60).padStart(2, "0")} min`;
}

/**
 * "Ablauf aus GPX-Datei": Der Ablauf kommt vom Hunde-GPS statt vom Handy. Die Datei wird nur im Browser
 * gelesen; gespeichert wird der zugeschnittene Ablauf (siehe lib/gpx.ts). Nur für Spuren ohne Ablauf -
 * der Aufrufer prüft das wie beim Aufzeichnen.
 */
export function AblaufAusGpx({ track, onSaved }: { track: GpsTrack; onSaved: () => Promise<void> }) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const [offen, setOffen] = useState(false);
  const [spuren, setSpuren] = useState<GpxSpur[] | null>(null);
  const [gewaehlt, setGewaehlt] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const [speichert, setSpeichert] = useState(false);
  const dateiRef = useRef<HTMLInputElement>(null);

  const gelegt = automatischePunkte(track.points);
  const ende = legeEnde(track);
  // Ohne Ablauf wird übernommen; mit genau einem vom Handy aufgezeichneten Ablauf ersetzt die Datei dessen Linie
  // (Kommentar und Angaben bleiben). Alles andere (mehrere Abläufe, schon aus einer Datei) gibt es nicht.
  const vorhandener = track.walkRuns.length === 1 && track.walkRuns[0].source !== ABLAUF_QUELLE_GPX ? track.walkRuns[0] : null;
  const ersetzen = vorhandener !== null;
  if (!kannAblaufImportieren(ende) || (track.walkRuns.length > 0 && !ersetzen)) return null;

  const lesefehler: Record<GpxLeseFehler, string> = {
    kaputt: t("Die Datei ist keine lesbare GPX-Datei."),
    keineSpur: t("In der Datei ist keine Spur."),
    keineZeiten: t("Die Spur in der Datei hat keine Zeiten."),
  };
  const zuschnittfehler: Record<ZuschnittFehler, string> = {
    nieNah: t("Die Spur kommt dem Ansatz nie näher als 30 m – passt die Datei zu dieser Spur?"),
    vorLegeEnde: t("Die Spur beginnt vor dem Ende des Legens – passt die Datei zu dieser Spur?"),
    zuKurz: t("Von der Spur bleibt nach dem Zuschnitt keine Linie übrig – passt die Datei zu dieser Spur?"),
  };

  function zuruecksetzen(neuOffen: boolean) {
    setOffen(neuOffen);
    setSpuren(null);
    setGewaehlt(0);
    setFehler(null);
  }

  async function dateiGewaehlt(datei: File | undefined) {
    if (!datei) return;
    setFehler(null);
    setSpuren(null);
    if (datei.size > MAX_GPX_DATEI_BYTES) {
      setFehler(t("Die Datei ist größer als 10 MB."));
      return;
    }
    const gelesen = leseGpx(await datei.text());
    if ("fehler" in gelesen) {
      setFehler(lesefehler[gelesen.fehler]);
      return;
    }
    setGewaehlt(0);
    setSpuren(gelesen.spuren);
  }

  // Der Zuschnitt der gewählten Spur; mit nur einer Spur in der Datei ist das die Vorschau.
  const spur = spuren?.[gewaehlt];
  const zuschnitt = spur ? schneideZu(spur.punkte, gelegt, ende) : null;
  const punkte: GpxPunkt[] | null = zuschnitt && "punkte" in zuschnitt ? zuschnitt.punkte : null;
  const info = punkte ? spurInfo(punkte) : null;

  async function uebernehmen() {
    if (!punkte) return;
    setSpeichert(true);
    try {
      const anfrage = ablaufAnfrage(punkte);
      if (vorhandener) {
        await api.put(`/api/gps-tracks/${track.id}/walk-runs/${vorhandener.id}/points`, { lengthMeters: anfrage.lengthMeters, points: anfrage.points });
        toast.success(t("Ablauf ersetzt."));
      } else {
        await api.post(`/api/gps-tracks/${track.id}/walk-runs`, anfrage);
        toast.success(t("Ablauf übernommen."));
      }
      zuruecksetzen(false);
      await onSaved();
    } catch (err) {
      setFehler(
        err instanceof ApiError
          ? err.message
          : ersetzen
            ? t("Der Ablauf konnte nicht ersetzt werden.")
            : t("Der Ablauf konnte nicht übernommen werden."),
      );
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => zuruecksetzen(true)}>
        <FileUp className="size-4" />
        {t("Ablauf aus GPX-Datei")}
      </Button>
      <Sheet open={offen} onOpenChange={zuruecksetzen}>
        <BottomSheetContent>
          <SheetHeader>
            <SheetTitle>{t("Ablauf aus GPX-Datei")}</SheetTitle>
            <SheetDescription>
              {ersetzen && `${t("Die Linie vom Handy wird durch die Spur vom Hunde-GPS ersetzt. Kommentar und deine Angaben zum Ablauf bleiben.")} `}
              {t("Die Datei wird nur im Browser gelesen, gespeichert wird nur der zugeschnittene Ablauf.")}
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-w-0 flex-col gap-3 px-4">
            <input
              ref={dateiRef}
              type="file"
              // Kein accept: iOS (und manche Android-Auswahl) kennt keinen Typ für .gpx und graut die Datei dann aus.
              className="sr-only"
              aria-label={t("GPX-Datei wählen")}
              onChange={(e) => {
                void dateiGewaehlt(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="outline" onClick={() => dateiRef.current?.click()}>
              <FileUp className="size-4" />
              {spuren ? t("Andere Datei wählen") : t("GPX-Datei wählen")}
            </Button>

            {spuren && spuren.length > 1 && (
              <div role="radiogroup" aria-label={t("Spur in der Datei")} className="flex min-w-0 flex-col gap-1">
                <span className="text-sm font-medium">{t("Welche Spur gehört zum Ablauf?")}</span>
                {spuren.map((s, i) => {
                  const si = spurInfo(s.punkte);
                  return (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={i === gewaehlt}
                      onClick={() => setGewaehlt(i)}
                      className={cn(
                        "flex min-h-11 min-w-0 flex-col rounded-lg px-3 py-2 text-left text-sm",
                        i === gewaehlt ? "bg-primary/10 text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span className="break-words font-medium">{s.name ?? t("Spur {nummer}", { nummer: i + 1 })}</span>
                      <span className="text-xs">
                        {si.beginn.toLocaleDateString(ort)} {si.beginn.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })}–
                        {si.ende.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })} · {Math.round(si.laengeMeter)} m
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {zuschnitt && "fehler" in zuschnitt && (
              <p role="alert" className="break-words text-sm text-destructive">
                {zuschnittfehler[zuschnitt.fehler]}
              </p>
            )}
            {info && punkte && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{t("Datum")}</dt>
                <dd>{info.beginn.toLocaleDateString(ort)}</dd>
                <dt className="text-muted-foreground">{t("Uhrzeit")}</dt>
                <dd>
                  {info.beginn.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })}–
                  {info.ende.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })}
                </dd>
                <dt className="text-muted-foreground">{t("Länge")}</dt>
                <dd>{Math.round(info.laengeMeter)} m</dd>
                <dt className="text-muted-foreground">{t("Dauer")}</dt>
                <dd>{dauerText(info.dauerSekunden)}</dd>
                <dt className="text-muted-foreground">{t("Punkte")}</dt>
                <dd>{punkte.length}</dd>
              </dl>
            )}
            {fehler && (
              <p role="alert" className="break-words text-sm text-destructive">
                {fehler}
              </p>
            )}
          </div>
          <SheetFooter>
            <Button type="button" disabled={!punkte || speichert} onClick={() => void uebernehmen()}>
              {ersetzen ? t("Ablauf ersetzen") : t("Ablauf übernehmen")}
            </Button>
          </SheetFooter>
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
