"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { baueTonspur, clipLaenge, ladeAnsagen } from "@/lib/ansagen";
import { baueAblauf, markeBei, type LaufUebung, type Modus, type Tempo } from "@/lib/laufschema";
import { useT } from "@/lib/i18n";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Ladefehler } from "@/components/ui/ladefehler";
import { SchalterZeile } from "@/components/ui/switch";
import { SegmentUmschalter } from "@/components/ui/segment-umschalter";
import { NachDemLaufApp, NachDemLaufGast } from "@/components/laufschema/nach-dem-lauf";
import { ListenGruppe } from "@/components/profile/einstellungs-liste";
import { LaufKarte } from "@/components/laufschema/lauf-karte";
import { cn } from "@/lib/utils";

const uhr = (sekunden: number) => `${Math.floor(sekunden / 60)}:${String(Math.floor(sekunden % 60)).padStart(2, "0")}`;

/**
 * Spielt Übungen mit gesprochener Ansage ab: oben der Laufweg, darunter groß, was gerade dran ist, unten die ganze
 * Folge zum Nachlesen und Springen. Der Ton ist eine fertige Datei (siehe lib/ansagen.ts) und läuft weiter, wenn das
 * Handy gesperrt in der Tasche steckt; Pause und Springen gehen dann über Sperrbildschirm oder Kopfhörer.
 */
export function LaufPlayer({ slug, titel, uebungen, einfach, inApp, nachher }: {
  /** Das Prüfungsprogramm; fehlt bei freien Übungen. */
  slug?: string;
  titel: string;
  uebungen: LaufUebung[];
  /** Ohne "Wie in der Prüfung", Tempo und Takt (Ablage: Da wird nicht gelaufen). */
  einfach?: boolean;
  /** In der App lässt sich der Lauf danach eintragen, öffentlich gibt es den Weg zum Konto. */
  inApp: boolean;
  /** Was nach dem Lauf statt des Eintragens dasteht: Im geführten Training wird dort bewertet. */
  nachher?: ReactNode;
}) {
  const t = useT();
  const ton = useRef<HTMLAudioElement>(null);
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [modus, setModus] = useState<Modus>("ansage");
  const [tempo, setTempo] = useState<Tempo>("normal");
  const [takt, setTakt] = useState(true);
  const [datei, setDatei] = useState<string | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [laeuft, setLaeuft] = useState(false);
  const [zeit, setZeit] = useState(0);
  const [fertig, setFertig] = useState(false);
  /** Nach einem Sprung beginnt der Ton mit der Ansage, also noch im Schritt davor - die Anzeige bleibt trotzdem beim Ziel. */
  const fruehestens = useRef(0);
  useWakeLock(laeuft);

  // Leere Auswahl = alles.
  const gewaehlt = useMemo(() => (auswahl.length ? uebungen.filter((u) => auswahl.includes(u.id)) : uebungen), [uebungen, auswahl]);
  const ablauf = useMemo(() => baueAblauf(gewaehlt, modus, tempo, clipLaenge), [gewaehlt, modus, tempo]);

  // Schon vor dem Antippen fertig: iOS startet Ton nur direkt im Tipp, nicht erst nach einem Abruf.
  useEffect(() => {
    let url: string | null = null;
    let aktuell = true;
    fruehestens.current = 0;
    ladeAnsagen().then(
      (ansagen) => {
        if (!aktuell) return;
        url = URL.createObjectURL(new Blob([baueTonspur(ablauf, ansagen, takt && !einfach)], { type: "audio/wav" }));
        setFehler(false);
        setDatei(url);
      },
      () => aktuell && setFehler(true),
    );
    return () => {
      aktuell = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ablauf, takt, einfach, versuch]);

  // Neue Tonspur = von vorn. (Zustand beim Rendern angleichen, kein Durchlauf mit der alten Stelle.)
  const [zuletzt, setZuletzt] = useState({ ablauf, takt });
  if (zuletzt.ablauf !== ablauf || zuletzt.takt !== takt) {
    setZuletzt({ ablauf, takt });
    setZeit(0);
    setLaeuft(false);
    setFertig(false);
    setDatei(null);
  }

  const marke = markeBei(ablauf, zeit);
  const index = ablauf.marken.indexOf(marke);
  const uebung = gewaehlt[marke.uebung];
  const schritt = uebung.schritte[marke.schritt];
  const folgende = ablauf.marken[index + 1];
  const danach = folgende && gewaehlt[folgende.uebung].schritte[folgende.schritt];
  const marken = useMemo(() => ablauf.marken.filter((m) => m.uebung === marke.uebung), [ablauf, marke.uebung]);

  function springe(zu: number) {
    const ziel = ablauf.marken[Math.max(0, Math.min(ablauf.marken.length - 1, zu))];
    // Die Ansage zu einem Schritt im Gehen liegt kurz vor ihm - mithören statt mitten hineinspringen.
    const vorher = ablauf.clips.findLast((c) => c.ab <= ziel.ab && c.ab > ziel.ab - 4);
    const stelle = zu <= 0 ? 0 : vorher && ablauf.marken[Math.max(0, zu - 1)].ab < vorher.ab ? vorher.ab : ziel.ab;
    fruehestens.current = ziel.ab + 0.01;
    if (ton.current) ton.current.currentTime = stelle;
    setZeit(fruehestens.current);
    setFertig(false);
  }

  // Titel und Tasten auf Sperrbildschirm, Uhr und Kopfhörer.
  const text = t(schritt.text);
  const zeile = `${t(uebung.titel)} · ${titel}`;
  const tasten = useRef({ zurueck: () => {}, weiter: () => {} });
  useEffect(() => {
    tasten.current = { zurueck: () => springe(index - 1), weiter: () => springe(index + 1) };
  });
  useEffect(() => {
    if (!laeuft || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: text, artist: zeile, album: "Dogity" });
  }, [laeuft, text, zeile]);
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const sitzung = navigator.mediaSession;
    sitzung.setActionHandler("previoustrack", () => tasten.current.zurueck());
    sitzung.setActionHandler("nexttrack", () => tasten.current.weiter());
    return () => {
      sitzung.setActionHandler("previoustrack", null);
      sitzung.setActionHandler("nexttrack", null);
      sitzung.metadata = null;
    };
  }, []);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!einfach && (
        <div className="flex flex-col gap-1.5">
          <SegmentUmschalter
            ariaLabel={t("Wie viel angesagt wird")}
            wert={modus}
            segmente={[
              ["ansage", t("Mit Ansage")],
              ["pruefung", t("Wie in der Prüfung")],
            ]}
            tabId={(wert) => `modus-${wert}`}
            onChange={setModus}
          />
          <p className="text-sm text-muted-foreground">
            {modus === "ansage"
              ? t("Jede Wendung und jeder Tempowechsel wird angesagt.")
              : t("Du hörst nur, was die Richter:in sagt. Wendungen, Tempo und Halt weißt du selbst.")}
          </p>
        </div>
      )}

      {/* overflow-clip statt -hidden: Sonst bleibt die Knopfleiste nicht am unteren Rand stehen. */}
      <Card className="overflow-clip">
        <CardContent className="flex min-w-0 flex-col gap-3">
          {fehler && (
            <Ladefehler
              text={t("Die Ansagen konnten nicht geladen werden. Beim ersten Mal braucht es dafür Internet.")}
              onNochmal={() => setVersuch((n) => n + 1)}
            />
          )}
          {einfach ? (
            // Ablage: groß, wie lange der Hund noch liegt - vom Weggehen (Schritt 1) bis zum Zurückgehen (vorletzter).
            <p className="py-2 text-center text-7xl font-semibold tracking-tight tabular-nums" aria-hidden>
              {uhr(Math.round(Math.max(0, marken[marken.length - 2].ab - Math.max(zeit, marken[1].ab))))}
            </p>
          ) : (
            <LaufKarte uebung={uebung} marken={marken} aktuell={marke.schritt} ton={ton} laeuft={laeuft} zeit={zeit} />
          )}
          {/* Platz für zwei Zeilen Ansage und zwei Zeilen "Danach": Die Knöpfe darunter bleiben beim Laufen stehen. */}
          <div className="flex min-h-32 flex-col gap-1" aria-live={laeuft ? "off" : "polite"}>
            <p className="text-sm font-medium text-primary-text">{t(uebung.titel)}</p>
            <p className="text-xl font-semibold tracking-tight text-balance">{fertig ? t("Geschafft!") : text}</p>
            {!fertig && danach && danach.text !== schritt.text && <p className="text-sm text-muted-foreground">{t("Danach: {schritt}", { schritt: t(danach.text) })}</p>}
          </div>
          <div
            className={cn(
              "sticky z-10 -mx-4 flex flex-col gap-3 bg-card px-4 py-2",
              // Weicher Rand nach oben, genau so hoch wie der Abstand zum Text darüber.
              "before:pointer-events-none before:absolute before:inset-x-0 before:-top-3 before:h-3 before:bg-linear-to-t before:from-card before:to-transparent",
              inApp && !nachher ? "bottom-[calc(4.3rem+env(safe-area-inset-bottom))] md:bottom-0" : "bottom-0",
            )}
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{uhr(zeit)}</span>
              <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (zeit / ablauf.dauer) * 100)}%` }} />
              </div>
              <span>{uhr(ablauf.dauer)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon" className="size-14 shrink-0 rounded-full" aria-label={t("Einen Schritt zurück")} onClick={() => springe(index - 1)}>
                <SkipBack className="size-5" />
              </Button>
              <Button
                type="button"
                className="h-14 min-w-0 flex-1 rounded-full text-base"
                disabled={!datei}
                onClick={() => {
                  if (laeuft) return ton.current?.pause();
                  if (fertig) {
                    setFertig(false);
                    setZeit(0);
                    fruehestens.current = 0;
                    if (ton.current) ton.current.currentTime = 0;
                  }
                  void ton.current?.play();
                }}
              >
                {laeuft ? <Pause className="size-5" /> : <Play className="size-5" />}
                {laeuft ? t("Anhalten") : !datei && !fehler ? t("Ansage wird vorbereitet…") : fertig ? t("Noch einmal") : zeit > 0 ? t("Weiter") : t("Starten")}
              </Button>
              <Button type="button" variant="outline" size="icon" className="size-14 shrink-0 rounded-full" aria-label={t("Einen Schritt weiter")} onClick={() => springe(index + 1)}>
                <SkipForward className="size-5" />
              </Button>
            </div>
          </div>
          <audio
            ref={ton}
            src={datei ?? undefined}
            preload="auto"
            onPlay={() => {
              setLaeuft(true);
              // Nach dem Ende am Kopfhörer oder Sperrbildschirm neu gestartet.
              setFertig(false);
            }}
            onPause={() => setLaeuft(false)}
            onTimeUpdate={(e) => {
              const stelle = e.currentTarget.currentTime;
              if (stelle >= fruehestens.current) fruehestens.current = 0;
              setZeit(Math.max(stelle, fruehestens.current));
            }}
            onEnded={() => {
              setLaeuft(false);
              setFertig(true);
            }}
          />
          {fertig && (nachher ?? (inApp ? <NachDemLaufApp slug={slug} titel={titel} gelaufen={gewaehlt} /> : <NachDemLaufGast />))}
        </CardContent>
      </Card>

      {uebungen.length > 1 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t("Was übt ihr?")}</p>
          <div className="flex flex-wrap gap-2">
            <Chip haken gewaehlt={auswahl.length === 0} onClick={() => setAuswahl([])}>
              {t("Alles am Stück")}
            </Chip>
            {uebungen.map((u) => (
              <Chip
                key={u.id}
                haken
                gewaehlt={auswahl.includes(u.id)}
                onClick={() => setAuswahl((vorher) => (vorher.includes(u.id) ? vorher.filter((id) => id !== u.id) : [...vorher, u.id]))}
              >
                {t(u.titel)}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {!einfach && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t("Dein Tempo")}</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["ruhig", t("Ruhig")],
                ["normal", t("Normal")],
                ["zuegig", t("Zügig")],
              ] as const
            ).map(([wert, label]) => (
              <Chip key={wert} haken gewaehlt={tempo === wert} onClick={() => setTempo(wert)}>
                {label}
              </Chip>
            ))}
          </div>
          <ListenGruppe>
            <SchalterZeile an={takt} onChange={setTakt} titel={t("Schritte mitticken")} beschreibung={t("Ein leiser Takt gibt Normalschritt, Laufschritt und langsamen Schritt vor.")} />
          </ListenGruppe>
        </div>
      )}

      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">{t("Der ganze Ablauf")}</h2>
        {gewaehlt.map((u, i) => (
          <div key={u.id} className="flex min-w-0 flex-col gap-1">
            <h3 className="text-sm font-semibold">{t(u.titel)}</h3>
            <ol className="flex min-w-0 flex-col">
              {u.schritte.map((s, j) => {
                const hier = i === marke.uebung && j === marke.schritt;
                return (
                  <li key={j}>
                    <button
                      type="button"
                      aria-current={hier ? "step" : undefined}
                      onClick={() => springe(ablauf.marken.findIndex((m) => m.uebung === i && m.schritt === j))}
                      className={cn(
                        "flex min-h-11 w-full min-w-0 items-baseline gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                        hier ? "bg-primary/10 text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span className="w-5 shrink-0 text-right tabular-nums">{j + 1}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">{t(s.text)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>
    </div>
  );
}
