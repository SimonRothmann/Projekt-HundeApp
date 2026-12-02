"use client";

import { useState } from "react";
import { CalendarDays, CalendarPlus, ChevronRight, ClipboardCheck, HandHelping, MapPin, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { inKalenderUebergeben } from "@/lib/kalender";
import {
  ART_TEXT,
  eintragTitel,
  kalenderTerminAusEintrag,
  kannAntwortenAufEintrag,
  kannEintragInKalender,
  mitEigenerAntwort,
  uhrzeitInVereinszeit,
} from "@/lib/kalender-eintraege";
import { tagAlsDatum } from "@/lib/kalendertag";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { datumLang, ordnungenText, kurzDatum } from "@/lib/pruefungen";
import type { KalenderArt, KalenderEintrag } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AntwortKnoepfe } from "@/components/schedule/termin-antwort";
import { VereinsterminSheet } from "@/components/verein/vereinstermin-sheet";

const ART_SYMBOL: Record<KalenderArt, LucideIcon> = {
  gruppentermin: Users,
  vereinstermin: CalendarDays,
  pruefung: ClipboardCheck,
  arbeitseinsatz: HandHelping,
};

const gleich = (a: KalenderEintrag, b: KalenderEintrag) => a.art === b.art && a.id === b.id;

/**
 * Die Zeilen des Vereinskalenders - eine ruhige Zeile je Eintrag (Tag, Titel, Zeit und Ort, Art), bei
 * Gruppen- und Vereinsterminen mit Zu-/Absage gleich darunter. Antippen öffnet alle Angaben samt
 * "Zum Kalender" und, für die Verwaltung bei Vereinsterminen, Ändern, Absagen und Löschen.
 *
 * Eigene Antworten erscheinen sofort und werden bei einem Fehler zurückgenommen (wie auf der Startseite).
 * Änderungen an Vereinsterminen laden die Liste über `onNeuLaden` neu: Zeit und Monat können sich ändern.
 */
export function KalenderListe({
  clubId,
  eintraege,
  onAktualisiert,
  onNeuLaden,
}: {
  clubId: string;
  eintraege: KalenderEintrag[];
  /** Ein Eintrag hat einen neuen Stand (eigene Antwort). */
  onAktualisiert: (eintrag: KalenderEintrag) => void;
  onNeuLaden: () => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const ort = ortsformat(sprache);
  const [offen, setOffen] = useState<KalenderEintrag | null>(null);
  const [bearbeiten, setBearbeiten] = useState<KalenderEintrag | null>(null);
  const [sendet, setSendet] = useState<string | null>(null);
  // Der Stand in der Liste gilt, auch wenn das Fenster offen ist (Antwort, Neuladen).
  const detail = offen ? (eintraege.find((e) => gleich(e, offen)) ?? null) : null;

  async function antworten(e: KalenderEintrag, kommt: boolean) {
    if (e.myResponse === kommt || sendet) return;
    setSendet(`${e.art}-${e.id}`);
    onAktualisiert(mitEigenerAntwort(e, kommt));
    try {
      if (e.art === "gruppentermin") {
        await api.put(`/api/group-training/schedule/sessions/${e.id}/response`, { attending: kommt });
      } else if (e.art === "arbeitseinsatz") {
        onAktualisiert(await api.put<KalenderEintrag>(`/api/clubs/${clubId}/work-events/${e.id}/signup`, { isComing: kommt }));
      } else {
        onAktualisiert(await api.put<KalenderEintrag>(`/api/clubs/${clubId}/vereinstermine/${e.id}/response`, { attending: kommt }));
      }
    } catch (err) {
      onAktualisiert(e);
      toast.error(err instanceof ApiError ? err.message : t("Deine Antwort konnte nicht gespeichert werden."));
    } finally {
      setSendet(null);
    }
  }

  return (
    <>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {eintraege.map((e) => (
            <Zeile
              key={`${e.art}-${e.id}`}
              eintrag={e}
              ort={ort}
              gesperrt={sendet === `${e.art}-${e.id}`}
              onOeffnen={() => setOffen(e)}
              onAntwort={(kommt) => antworten(e, kommt)}
            />
          ))}
        </ul>
      </Card>

      <Sheet open={detail !== null} onOpenChange={(o) => !o && setOffen(null)}>
        <BottomSheetContent>
          {detail && (
            <Details
              clubId={clubId}
              eintrag={detail}
              gesperrt={sendet === `${detail.art}-${detail.id}`}
              onAntwort={(kommt) => antworten(detail, kommt)}
              onAendern={() => {
                setBearbeiten(detail);
                setOffen(null);
              }}
              onGeaendert={() => {
                setOffen(null);
                onNeuLaden();
              }}
            />
          )}
        </BottomSheetContent>
      </Sheet>

      <VereinsterminSheet
        clubId={clubId}
        eintrag={bearbeiten ?? undefined}
        open={bearbeiten !== null}
        onOpenChange={(o) => !o && setBearbeiten(null)}
        onGespeichert={() => {
          setBearbeiten(null);
          onNeuLaden();
        }}
      />
    </>
  );
}

/** Beschriftung der Antwortknöpfe für Hilfstechnik; beim Gruppentraining gilt die Vorgabe. */
function antwortLabel(t: (s: string) => string, e: KalenderEintrag): string | undefined {
  if (e.art === "gruppentermin") return undefined;
  return e.art === "arbeitseinsatz" ? t("Hilfst du beim Arbeitseinsatz?") : t("Kommst du zum Termin?");
}

/** "18:30" bzw. "ganztägig" - die Zeit eines Eintrags in Vereinszeit. */
function zeitText(t: (s: string) => string, e: KalenderEintrag): string {
  if (!e.startsAt) return t("ganztägig");
  const von = uhrzeitInVereinszeit(e.startsAt);
  if (!e.durationMinutes) return von;
  const bis = uhrzeitInVereinszeit(new Date(new Date(e.startsAt).getTime() + e.durationMinutes * 60_000).toISOString());
  return `${von}–${bis}`;
}

function Zeile({
  eintrag: e,
  ort,
  gesperrt,
  onOeffnen,
  onAntwort,
}: {
  eintrag: KalenderEintrag;
  ort: string;
  gesperrt: boolean;
  onOeffnen: () => void;
  onAntwort: (kommt: boolean) => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const Symbol = ART_SYMBOL[e.art];
  const tag = tagAlsDatum(e.date);
  const antwortbar = kannAntwortenAufEintrag(e);
  const zeile = [zeitText(t, e), e.ort].filter(Boolean).join(" · ");

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <button type="button" onClick={onOeffnen} className="-mx-1 flex min-w-0 items-start gap-3 rounded-md px-1 text-left coarse:min-h-11">
        <span className="flex w-10 shrink-0 flex-col items-center leading-tight" aria-hidden>
          <span className="text-xs text-muted-foreground">{tag.toLocaleDateString(ort, { weekday: "short" }).replace(/\.$/, "")}</span>
          <span className="text-lg font-semibold">{tag.getDate()}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("text-sm font-medium [overflow-wrap:anywhere]", e.abgesagt && "text-muted-foreground line-through")}>
            <span className="sr-only">{tag.toLocaleDateString(ort, { weekday: "long", day: "numeric", month: "long" })}, </span>
            {eintragTitel(t, e, sprache)}
          </span>
          <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{zeile}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Symbol className="size-3.5 shrink-0" aria-hidden />
              {t(ART_TEXT[e.art])}
            </span>
            {e.abgesagt && <Badge variant="destructive">{t("Abgesagt")}</Badge>}
          </span>
        </span>
        <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {antwortbar && (
        <div className="pl-[3.25rem]">
          <AntwortKnoepfe
            termin={e}
            gesperrt={gesperrt}
            onAntwort={onAntwort}
            label={antwortLabel(t, e)}
            jaText={e.art === "arbeitseinsatz" ? t("Ich helfe mit") : undefined}
          />
        </div>
      )}
    </li>
  );
}

function Details({
  clubId,
  eintrag: e,
  gesperrt,
  onAntwort,
  onAendern,
  onGeaendert,
}: {
  clubId: string;
  eintrag: KalenderEintrag;
  gesperrt: boolean;
  onAntwort: (kommt: boolean) => void;
  onAendern: () => void;
  onGeaendert: () => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const rueckfrage = useRueckfrage();
  const [arbeitet, setArbeitet] = useState(false);
  const Symbol = ART_SYMBOL[e.art];
  const verwaltbar = e.art === "vereinstermin" && e.kannVerwalten;

  async function zumKalender() {
    try {
      const ergebnis = await inKalenderUebergeben(kalenderTerminAusEintrag(t, e, sprache));
      if (ergebnis === "geladen") toast.success(t("Kalenderdatei heruntergeladen. Öffne sie, um den Termin zu übernehmen."));
    } catch {
      toast.error(t("Der Termin konnte nicht an den Kalender übergeben werden."));
    }
  }

  async function aktion(
    frage: { titel: string; text: string; bestaetigen: string; gefaehrlich?: boolean },
    lauf: () => Promise<unknown>,
    erfolg: string,
    fehler: string,
  ) {
    if (!(await rueckfrage(frage))) return;
    setArbeitet(true);
    try {
      await lauf();
      toast.success(erfolg);
      onGeaendert();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : fehler);
    } finally {
      setArbeitet(false);
    }
  }

  const pfad = `/api/clubs/${clubId}/vereinstermine/${e.id}`;
  return (
    <>
      <SheetHeader>
        <SheetTitle className="[overflow-wrap:anywhere]">{eintragTitel(t, e, sprache)}</SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="flex items-center gap-1">
            <Symbol className="size-3.5 shrink-0" aria-hidden />
            {t(ART_TEXT[e.art])}
          </span>
          {e.abgesagt && <Badge variant="destructive">{t("Abgesagt")}</Badge>}
        </SheetDescription>
      </SheetHeader>
      <div className="flex min-w-0 flex-col gap-3 p-4 pt-0 text-sm">
        <p className="[overflow-wrap:anywhere]">
          {datumLang(e.date, sprache)} · {zeitText(t, e)}
        </p>
        {e.art === "gruppentermin" && e.groupName && (
          <p className="text-muted-foreground [overflow-wrap:anywhere]">{t("Gruppe: {name}", { name: e.groupName })}</p>
        )}
        {e.ort && (
          <p className="flex items-start gap-1.5 [overflow-wrap:anywhere]">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            {e.ort}
          </p>
        )}
        {e.art === "pruefung" && (e.ordnungen?.length ?? 0) > 0 && (
          <p className="[overflow-wrap:anywhere]">{t("Ordnungen: {ordnungen}", { ordnungen: ordnungenText(e.ordnungen!, sprache) })}</p>
        )}
        {e.art === "pruefung" && e.meldeschluss && (
          <p className="[overflow-wrap:anywhere]">{t("Meldeschluss: {datum}", { datum: kurzDatum(e.meldeschluss, sprache) })}</p>
        )}
        {e.notiz && <p className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{e.notiz}</p>}

        {kannAntwortenAufEintrag(e) && (
          <AntwortKnoepfe
            termin={e}
            gesperrt={gesperrt}
            onAntwort={onAntwort}
            label={antwortLabel(t, e)}
            jaText={e.art === "arbeitseinsatz" ? t("Ich helfe mit") : undefined}
          />
        )}
        {(verwaltbar || e.art === "arbeitseinsatz") && e.zusagen !== null && (
          <p className="text-muted-foreground">
            {t("Zugesagt: {zusagen} · Abgesagt: {absagen}", { zusagen: e.zusagen, absagen: e.absagen ?? 0 })}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {kannEintragInKalender(e) && (
            <Button type="button" variant="outline" className="coarse:min-h-11" onClick={zumKalender}>
              <CalendarPlus className="size-4" />
              {t("Zum Kalender")}
            </Button>
          )}
          {verwaltbar && (
            <>
              <Button type="button" variant="ghost" className="coarse:min-h-11" disabled={arbeitet} onClick={onAendern}>
                {t("Ändern")}
              </Button>
              {!e.abgesagt && (
                <Button
                  type="button"
                  variant="ghost"
                  className="coarse:min-h-11"
                  disabled={arbeitet}
                  onClick={() =>
                    aktion(
                      {
                        titel: t("Termin absagen?"),
                        text: t("Wer zugesagt hat, bekommt eine Nachricht."),
                        bestaetigen: t("Absagen"),
                        gefaehrlich: true,
                      },
                      () => api.post(`${pfad}/cancel`),
                      t("Termin abgesagt."),
                      t("Termin konnte nicht abgesagt werden."),
                    )
                  }
                >
                  {t("Absagen")}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                className="text-destructive coarse:min-h-11"
                disabled={arbeitet}
                onClick={() =>
                  aktion(
                    {
                      titel: t("Termin löschen?"),
                      text: t("Der Termin verschwindet für alle. Das lässt sich nicht rückgängig machen."),
                      bestaetigen: t("Löschen"),
                      gefaehrlich: true,
                    },
                    () => api.delete(pfad),
                    t("Termin gelöscht."),
                    t("Termin konnte nicht gelöscht werden."),
                  )
                }
              >
                {t("Löschen")}
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
