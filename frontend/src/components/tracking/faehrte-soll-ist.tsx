"use client";

import { Check, Info } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FAEHRTE_LEITFAEDEN, leitfadenNachId } from "@/lib/faehrte-leitfaden";
import { ausarbeitung, sollIst, type SollIstSchluessel, type SollIstStatus, type SollIstZeile } from "@/lib/faehrte-soll-ist";
import type { GpsTrack } from "@/lib/types";
import { usePreferences } from "@/lib/preferences-context";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const KEINE_STUFE = "keine";

function Marke({ status }: { status: SollIstStatus }) {
  const t = useT();
  if (status === "erfuellt") return <Check className="size-3.5 shrink-0 text-erfolg-text" aria-label={t("passt")} />;
  if (status === "hinweis") return <Info className="size-3.5 shrink-0 text-warnung-text" aria-label={t("weicht ab")} />;
  return null;
}

/**
 * Prüfungsstufe der Fährte und Soll/Ist gegen den Leitfaden (Paket F5): Was die Stufe verlangt, was die Fährte hat.
 * Haken und Hinweis, keine Note und kein Rot; Eigen- oder Fremdfährte wird nicht bewertet. Ohne Stufe nur die Auswahl.
 */
export function FaehrteSollIst({
  track,
  darfAendern,
  onStufe,
}: {
  track: GpsTrack;
  darfAendern: boolean;
  onStufe: (id: string | null) => void;
}) {
  const t = useT();
  const { preferences } = usePreferences();
  const leitfaden = leitfadenNachId(track.pruefungsstufe);
  if (!leitfaden && !darfAendern) return null;

  const zeilen = leitfaden ? sollIst(track, leitfaden, preferences.stepLengthCm) : [];
  const beschriftung: Record<SollIstSchluessel, string> = {
    schritte: t("Schritte"),
    schenkel: t("Schenkel"),
    winkel: t("Winkel"),
    gegenstaende: t("Gegenstände"),
    verleitungen: t("Verleitungen"),
    liegezeit: t("Liegezeit (Minuten)"),
  };
  const sollText = (z: SollIstZeile) =>
    z.art === "mind" ? t("mind. {n}", { n: z.soll }) : z.art === "ca" ? t("ca. {n}", { n: z.soll }) : String(z.soll);
  const ablaeufe = leitfaden ? track.walkRuns.map((run, i) => ({ nr: i + 1, zeit: ausarbeitung(run, leitfaden) })).filter((a) => a.zeit) : [];

  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm">
      {darfAendern && (
        <div className="flex flex-col gap-1">
          <span id={`stufe-${track.id}`} className="text-xs font-medium text-muted-foreground">
            {t("Prüfungsstufe")}
          </span>
          <Select
            value={leitfaden?.id ?? KEINE_STUFE}
            onValueChange={(v) => onStufe(v && v !== KEINE_STUFE ? v : null)}
          >
            <SelectTrigger aria-labelledby={`stufe-${track.id}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={KEINE_STUFE}>{t("Keine")}</SelectItem>
              {FAEHRTE_LEITFAEDEN.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {leitfaden && (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">{t("Soll und Ist: {stufe}", { stufe: leitfaden.name })}</span>
          <ul className="flex flex-col divide-y divide-surface-border">
            {zeilen.map((z) => (
              <li key={z.schluessel} className="flex min-w-0 items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 [overflow-wrap:anywhere]">{beschriftung[z.schluessel]}</span>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 tabular-nums",
                    z.status === "erfuellt" && "text-erfolg-text",
                    z.status === "hinweis" && "text-warnung-text",
                  )}
                >
                  {z.ist == null ? t("noch offen") : t("Ist {ist} · Soll {soll}", { ist: z.ist, soll: sollText(z) })}
                  <Marke status={z.status} />
                </span>
              </li>
            ))}
            {ablaeufe.map(
              (a) =>
                a.zeit && (
                  <li key={`a${a.nr}`} className="flex min-w-0 items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{t("Ausarbeitungszeit Ablauf {nr} (Minuten)", { nr: a.nr })}</span>
                    <span
                      className={cn(
                        "flex shrink-0 items-center gap-1.5 tabular-nums",
                        a.zeit.status === "erfuellt" ? "text-erfolg-text" : "text-warnung-text",
                      )}
                    >
                      {t("Ist {ist} · Soll max. {soll}", { ist: a.zeit.istMinuten, soll: a.zeit.sollMinuten })}
                      <Marke status={a.zeit.status} />
                    </span>
                  </li>
                ),
            )}
          </ul>
          <p className="text-xs text-muted-foreground">
            {t("Schenkel und Winkel kommen aus der Auswertung des Ablaufs. Eigen- oder Fremdfährte wird nicht bewertet.")}
          </p>
        </div>
      )}
    </div>
  );
}
