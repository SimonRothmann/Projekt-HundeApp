"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MapPinned, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { baueTonspur, clipLaenge, ladeAnsagen } from "@/lib/ansagen";
import { baueAblauf, istVerdeckt, markeBei, type LaufUebung, type Modus, type Tempo } from "@/lib/laufschema";
import { useT } from "@/lib/i18n";
import { lohntKarte } from "@/lib/laufschema-weg";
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
import { LaufschemaAblaufen } from "@/components/laufschema/laufschema-ablaufen";
import { cn } from "@/lib/utils";

const uhr = (sekunden: number) => `${Math.floor(sekunden / 60)}:${String(Math.floor(sekunden % 60)).padStart(2, "0")}`;

/**
 * Übungen zum Ablaufen auf der Karte (LaufschemaAblaufen) und als Vorschau: oben der Laufweg, darunter groß, was gerade
 * dran ist, unten die ganze Folge zum Nachlesen und Springen. Die Uhr der Vorschau ist eine fertige Tondatei (siehe
 * lib/ansagen.ts): Wer die Ansage einschaltet, hört sie auch, wenn das Handy gesperrt in der Tasche steckt. Ohne Ansage
 * bleibt sie stumm und unterbricht keine Musik.
 */
export function LaufPlayer({ slug, titel, uebungen, einfach, inApp, nachher, onVollbild, frage, onFertig, behalteFertig }: {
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
  /** Meldet das Ablaufen auf der Karte: Ein Fenster darunter darf sich solange nicht schließen. */
  onVollbild?: (offen: boolean) => void;
  /** Eine Frage nach dem Lauf; `danach` ist, was sonst gleich dastünde. */
  frage?: (danach: ReactNode) => ReactNode;
  onFertig?: () => void;
  /** Das Ergebnis bleibt stehen, obwohl sich die Übung ändert (Ablage: nächste Stufe nach der Antwort). */
  behalteFertig?: boolean;
}) {
  const t = useT();
  const ton = useRef<HTMLAudioElement>(null);
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [mitTon, setMitTon] = useState(false);
  const [aufKarte, setAufKarte] = useState(false);
  const [ausDemKopf, setAusDemKopf] = useState(false);
  /** Aus dem Kopf: Stellen in den Marken, die angetippt wurden, und wie weit der Ablauf schon war. */
  const [aufgedeckt, setAufgedeckt] = useState<ReadonlySet<number>>(new Set());
  const [weitest, setWeitest] = useState(0);
  const [modus, setModus] = useState<Modus>("ansage");
  const [tempo, setTempo] = useState<Tempo>("normal");
  const [takt, setTakt] = useState(true);
  const [datei, setDatei] = useState<string | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [laeuft, setLaeuft] = useState(false);
  const [zeit, setZeit] = useState(0);
  /** Was zuletzt bis zum Ende gelaufen ist. */
  const [fertig, setFertig] = useState<LaufUebung[] | null>(null);
  const danachRef = useRef<HTMLDivElement>(null);
  /** Nach einem Sprung beginnt der Ton mit der Ansage, also noch im Schritt davor - die Anzeige bleibt trotzdem beim Ziel. */
  const fruehestens = useRef(0);
  useWakeLock(laeuft);

  // Leere Auswahl = alles.
  const gewaehlt = useMemo(() => (auswahl.length ? uebungen.filter((u) => auswahl.includes(u.id)) : uebungen), [uebungen, auswahl]);
  const fuerKarte = useMemo(() => (einfach ? [] : gewaehlt.filter(lohntKarte)), [gewaehlt, einfach]);
  const ablauf = useMemo(() => baueAblauf(gewaehlt, modus, tempo, clipLaenge), [gewaehlt, modus, tempo]);

  // Schon vor dem Antippen fertig: iOS startet Ton nur direkt im Tipp, nicht erst nach einem Abruf.
  useEffect(() => {
    let url: string | null = null;
    let aktuell = true;
    fruehestens.current = 0;
    (mitTon ? ladeAnsagen() : Promise.resolve(null)).then(
      (ansagen) => {
        if (!aktuell) return;
        const spur = ansagen ? baueTonspur(ablauf, ansagen, takt && !einfach) : baueTonspur({ ...ablauf, clips: [] }, new Float32Array(), false);
        url = URL.createObjectURL(new Blob([spur], { type: "audio/wav" }));
        setFehler(false);
        setDatei(url);
      },
      () => aktuell && setFehler(true),
    );
    return () => {
      aktuell = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ablauf, takt, mitTon, einfach, versuch]);

  // Neue Tonspur = von vorn. (Zustand beim Rendern angleichen, kein Durchlauf mit der alten Stelle.)
  const [zuletzt, setZuletzt] = useState({ ablauf, takt, mitTon });
  if (zuletzt.ablauf !== ablauf || zuletzt.takt !== takt || zuletzt.mitTon !== mitTon) {
    setZuletzt({ ablauf, takt, mitTon });
    setFehler(false);
    setZeit(0);
    setLaeuft(false);
    if (!behalteFertig) setFertig(null);
    setDatei(null);
    setAufgedeckt(new Set());
    setWeitest(0);
  }

  const marke = markeBei(ablauf, zeit);
  const index = ablauf.marken.indexOf(marke);
  // Nicht im Durchlauf mit neuem Ablauf und alter Zeit: Das Zurücksetzen oben ginge sonst verloren.
  if (zuletzt.ablauf === ablauf && index > weitest) setWeitest(index);
  // Überraschung und Ablage haben nichts auswendig zu lernen.
  const lernbar = !einfach && uebungen[0].id !== "ueberraschung";
  const blind = lernbar && ausDemKopf;
  const verdeckt = (stelle: number) => blind && istVerdeckt(stelle, Math.max(index, weitest), aufgedeckt);
  /** Das Ende steht da, bis die Übung wechselt; danach bleibt nur das Ergebnis darunter. */
  const amEnde = fertig && !(behalteFertig && zeit === 0);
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
    setFertig(null);
  }

  // Titel und Tasten auf Sperrbildschirm, Uhr und Kopfhörer.
  const text = t(schritt.text);
  const zeile = `${t(uebung.titel)} · ${titel}`;
  const tasten = useRef({ zurueck: () => {}, weiter: () => {} });
  useEffect(() => {
    tasten.current = { zurueck: () => springe(index - 1), weiter: () => springe(index + 1) };
  });
  useEffect(() => {
    if (!laeuft || !mitTon || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: text, artist: zeile, album: "Dogity" });
  }, [laeuft, mitTon, text, zeile]);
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

      {fuerKarte.length > 0 && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            className="h-14 w-full text-base"
            onClick={() => {
              ton.current?.pause();
              setAufKarte(true);
              onVollbild?.(true);
            }}
          >
            <MapPinned className="size-5" />
            {t("Auf dem Platz ablaufen")}
          </Button>
          <p className="text-sm text-muted-foreground">
            {t("Du ziehst den Laufweg auf der Karte dorthin, wo ihr übt, und läufst ihn ab. Das Handy zeigt, wo du bist und was als Nächstes kommt.")}
          </p>
        </div>
      )}
      {lernbar && (
        <ListenGruppe>
          <SchalterZeile
            an={ausDemKopf}
            onChange={(an) => {
              setAusDemKopf(an);
              // Die volle Ansage würde den nächsten Schritt verraten.
              if (an) setModus("pruefung");
            }}
            titel={t("Aus dem Kopf")}
            beschreibung={t("Der nächste Schritt bleibt verdeckt, bis du ihn antippst.")}
          />
        </ListenGruppe>
      )}
      {aufKarte && (
        <LaufschemaAblaufen
          uebungen={fuerKarte}
          ausDemKopf={blind}
          onSchliessen={(gelaufen) => {
            setAufKarte(false);
            onVollbild?.(false);
            if (!gelaufen) return;
            setFertig(fuerKarte);
            onFertig?.();
            requestAnimationFrame(() => danachRef.current?.scrollIntoView({ block: "center" }));
          }}
        />
      )}

      <Card>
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
            <LaufKarte uebung={uebung} marken={marken} aktuell={marke.schritt} ton={ton} laeuft={laeuft} zeit={zeit} verdeckt={(j) => verdeckt(ablauf.marken.indexOf(marken[j]))} />
          )}
          {/* Platz für zwei Zeilen Ansage und zwei Zeilen "Danach": Die Knöpfe darunter bleiben beim Laufen stehen. */}
          <div className="flex min-h-32 flex-col gap-1" aria-live={laeuft ? "off" : "polite"}>
            <p className="text-sm font-medium text-primary-text">{t(uebung.titel)}</p>
            <p className="text-xl font-semibold tracking-tight text-balance">{amEnde ? t("Geschafft!") : text}</p>
            {!blind && !amEnde && danach && danach.text !== schritt.text && <p className="text-sm text-muted-foreground">{t("Danach: {schritt}", { schritt: t(danach.text) })}</p>}
          </div>
          <div className="flex flex-col gap-3">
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
                variant={fuerKarte.length > 0 ? "secondary" : "default"}
                className="h-14 min-w-0 flex-1 rounded-full text-base"
                disabled={!datei}
                onClick={() => {
                  if (laeuft) return ton.current?.pause();
                  if (fertig) {
                    setFertig(null);
                    setZeit(0);
                    fruehestens.current = 0;
                    if (ton.current) ton.current.currentTime = 0;
                  }
                  void ton.current?.play();
                }}
              >
                {laeuft ? <Pause className="size-5" /> : <Play className="size-5" />}
                {laeuft ? t("Anhalten") : mitTon && !datei && !fehler ? t("Ansage wird vorbereitet…") : amEnde && (einfach || mitTon) ? t("Noch einmal") : zeit > 0 ? t("Weiter") : einfach || mitTon ? t("Starten") : t("Vorschau ansehen")}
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
            muted={!mitTon}
            onPlay={() => {
              setLaeuft(true);
              // Nach dem Ende am Kopfhörer oder Sperrbildschirm neu gestartet.
              setFertig(null);
            }}
            onPause={() => setLaeuft(false)}
            onTimeUpdate={(e) => {
              const stelle = e.currentTarget.currentTime;
              if (stelle >= fruehestens.current) fruehestens.current = 0;
              setZeit(Math.max(stelle, fruehestens.current));
            }}
            onEnded={() => {
              setLaeuft(false);
              // Die Vorschau ansehen ist kein Training.
              if (einfach || mitTon) {
                setFertig(gewaehlt);
                onFertig?.();
              } else setZeit(0);
            }}
          />
          {fertig && (
            <div ref={danachRef}>
              {(frage ?? ((danach: ReactNode) => danach))(nachher ?? (inApp ? <NachDemLaufApp slug={slug} titel={titel} gelaufen={fertig} /> : <NachDemLaufGast />))}
            </div>
          )}
        </CardContent>
      </Card>

      <ListenGruppe>
        <SchalterZeile
          an={mitTon}
          onChange={setMitTon}
          titel={t("Ansage einschalten")}
          beschreibung={einfach ? t("Eine Stimme sagt jede Minute die Zeit an.") : t("Eine Stimme sagt die Schritte an, für alle, die mit Kopfhörern üben. Sie sagt nie ein Hörzeichen.")}
        />
        {mitTon && !einfach && (
          <SchalterZeile an={takt} onChange={setTakt} titel={t("Schritte mitticken")} beschreibung={t("Ein leiser Takt gibt Normalschritt, Laufschritt und langsamen Schritt vor.")} />
        )}
      </ListenGruppe>
      {mitTon && !einfach && (
        <>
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
          </div>
        </>
      )}

      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 text-lg font-semibold tracking-tight">{t("Der ganze Ablauf")}</h2>
          {blind && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 shrink-0 text-primary-text"
              onClick={() => {
                ton.current?.pause();
                springe(0);
                setAufgedeckt(new Set());
                setWeitest(0);
              }}
            >
              {t("Wieder verdecken")}
            </Button>
          )}
        </div>
        {gewaehlt.map((u, i) => (
          <div key={u.id} className="flex min-w-0 flex-col gap-1">
            <h3 className="text-sm font-semibold">{t(u.titel)}</h3>
            <ol className="flex min-w-0 flex-col">
              {u.schritte.map((s, j) => {
                const hier = i === marke.uebung && j === marke.schritt;
                const stelle = ablauf.marken.findIndex((m) => m.uebung === i && m.schritt === j);
                const zu = verdeckt(stelle);
                return (
                  <li key={j}>
                    <button
                      type="button"
                      aria-current={hier ? "step" : undefined}
                      onClick={() => (zu ? setAufgedeckt((v) => new Set(v).add(stelle)) : springe(stelle))}
                      className={cn(
                        "flex min-h-11 w-full min-w-0 items-baseline gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                        hier ? "bg-primary/10 text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {zu ? (
                        <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 pl-8">
                          <span className="font-medium">{t("Schritt {n}", { n: j + 1 })}</span>
                          <span>{t("Antippen zum Aufdecken")}</span>
                        </span>
                      ) : (
                        <>
                          <span className="w-5 shrink-0 text-right tabular-nums">{j + 1}</span>
                          <span className="min-w-0 [overflow-wrap:anywhere]">{t(s.text)}</span>
                        </>
                      )}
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
