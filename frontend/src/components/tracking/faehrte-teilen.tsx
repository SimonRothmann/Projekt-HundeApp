"use client";

import { useCallback, useState } from "react";
import { Share2 } from "lucide-react";
import type { GpsTrack } from "@/lib/types";
import { BildTeilen } from "@/components/ui/bild-teilen";
import { Button } from "@/components/ui/button";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  baueBildTexte,
  faehrtenGeometrie,
  legedatumFuerDatei,
  neuesterAusgewerteterAblauf,
} from "@/lib/faehrten-bild";
import { zeichneFaehrtenbild } from "@/lib/faehrten-bild-zeichnen";
import { spurGrenzen } from "@/lib/mantrailing";
import { spurArt } from "@/lib/spurart";
import { ampelStufe } from "@/lib/spur-ampel";
import { useSprache, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * "Als Bild teilen" an einer Fährte: ein Hochformat-Bild mit der Form der
 * Fährte und den Kennzahlen, zum Weitergeben im Messenger.
 *
 * Das Bild entsteht auf dem Gerät (Canvas) und wird nirgends hochgeladen. Es
 * enthält bewusst weder Karte noch Koordinaten noch Uhrzeiten: Die Form einer
 * Fährte auf einer Karte verriete den Ort. Einen öffentlichen Link mit
 * GPS-Punkten gibt es deshalb nicht (siehe Datenschutzerklärung).
 */
export function FaehrteTeilen({ track, hundeName }: { track: GpsTrack; hundeName?: string }) {
  const t = useT();
  const [offen, setOffen] = useState(false);

  // Weniger als zwei Punkte sind keine Linie - dann gibt es nichts zu zeigen.
  if (faehrtenGeometrie(track, null) === null) return null;

  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOffen(true)}>
        <Share2 className="size-4" />
        {t("Als Bild teilen")}
      </Button>
      <Sheet open={offen} onOpenChange={setOffen}>
        <BottomSheetContent>
          <SheetHeader>
            <SheetTitle>
              {spurArt(track) === "trail"
                ? t("Trail als Bild teilen")
                : spurArt(track) === "schweiss"
                  ? t("Schweißfährte als Bild teilen")
                  : t("Fährte als Bild teilen")}
            </SheetTitle>
            <SheetDescription>
              {spurArt(track) === "trail"
                ? t("Ohne Karte und ohne Koordinaten: Niemand sieht, wo der Trail lag.")
                : spurArt(track) === "schweiss"
                  ? t("Ohne Karte und ohne Koordinaten: Niemand sieht, wo die Schweißfährte lag.")
                  : t("Ohne Karte und ohne Koordinaten: Niemand sieht, wo die Fährte lag.")}
            </SheetDescription>
          </SheetHeader>
          {/* Erst beim Öffnen eingehängt: Das Bild wird nur gezeichnet, wenn
              jemand es sehen will, und beim Schließen räumt die Komponente auf. */}
          <BildVorschau track={track} hundeName={hundeName} />
        </BottomSheetContent>
      </Sheet>
    </>
  );
}

function BildVorschau({ track, hundeName }: { track: GpsTrack; hundeName?: string }) {
  const t = useT();
  const sprache = useSprache();
  const [mitName, setMitName] = useState(true);
  const zeigeName = mitName && Boolean(hundeName);

  const zeichne = useCallback(
    (ctx: CanvasRenderingContext2D, schrift: string) => {
      const ablauf = neuesterAusgewerteterAblauf(track.walkRuns);
      const geometrie = faehrtenGeometrie(track, ablauf);
      if (!geometrie) throw new Error("keine Linie");
      zeichneFaehrtenbild(ctx, {
        geometrie,
        ampel: ablauf?.avgDeviationMeters != null ? ampelStufe(ablauf.avgDeviationMeters, spurGrenzen(track)) : null,
        grenzen: spurGrenzen(track),
        texte: baueBildTexte(t, { track, ablauf, hundeName: zeigeName ? (hundeName ?? null) : null, sprache }),
        schrift,
      });
    },
    [track, hundeName, zeigeName, sprache, t],
  );

  return (
    <div className="p-4 pt-0">
      <BildTeilen
        zeichne={zeichne}
        // Der Dateiname nennt keinen Hundenamen: Wer ihn im Bild ausblendet,
        // will ihn auch nicht im Dateinamen der Nachricht wiederfinden.
        dateiname={`dogity-${{ trail: "trail", schweiss: "schweissfaehrte", faehrte: "faehrte" }[spurArt(track)]}-${legedatumFuerDatei(track)}.png`}
        alt={t("Vorschau des Fährtenbilds")}
      >
        {hundeName && (
          <button
            type="button"
            role="switch"
            aria-checked={mitName}
            onClick={() => setMitName((vorher) => !vorher)}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm"
          >
            <span className="min-w-0 break-words">{t("Hundename zeigen")}</span>
            <span
              aria-hidden="true"
              className={cn(
                "relative h-6 w-10 shrink-0 rounded-full transition-colors",
                mitName ? "bg-primary" : "bg-muted-foreground/40",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-5 rounded-full bg-white shadow transition-all",
                  mitName ? "left-[1.125rem]" : "left-0.5",
                )}
              />
            </span>
          </button>
        )}
      </BildTeilen>
    </div>
  );
}
