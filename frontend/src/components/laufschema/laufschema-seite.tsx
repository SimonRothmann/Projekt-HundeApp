"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, Shuffle } from "lucide-react";
import {
  ABLAGE_MINUTEN,
  ABLAGE_STUFEN,
  ablageAufZeit,
  ablageNeu,
  FREIE_UEBUNGEN,
  LAUFPROGRAMME,
  leseStufe,
  merkeStufe,
  naechsteStufe,
  ueberraschung,
  zufallAus,
  type AblageStufe,
} from "@/lib/laufschema";
import { useSprache, useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { SchalterZeile } from "@/components/ui/switch";
import { SegmentUmschalter } from "@/components/ui/segment-umschalter";
import { LaufPlayer } from "@/components/laufschema/lauf-player";

const ZEILE =
  "flex min-h-16 min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** Alle Laufschemata und freien Übungen; `basis` ist /laufschema (öffentlich) oder /lernen/laufschema (in der App). */
export function LaufschemaListe({ basis }: { basis: string }) {
  const t = useT();
  const liste = (eintraege: readonly { slug: string; titel: string; beschreibung: string }[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
      {eintraege.map((p) => (
        <li key={p.slug}>
          <Link href={`${basis}/${p.slug}`} className={ZEILE}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t(p.titel)}</span>
              <span className="block text-sm text-muted-foreground">{t(p.beschreibung)}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Prüfungen")}</h2>
        {liste(LAUFPROGRAMME)}
      </section>
      <PruefungstagLink href={`${basis.replace("laufschema", "pruefungstag")}/bh`} />
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Freies Üben")}</h2>
        {liste(FREIE_UEBUNGEN)}
      </section>
    </div>
  );
}

/** Eine Zeile, die zum Prüfungstag führt. */
function PruefungstagLink({ href }: { href: string }) {
  const t = useT();
  return (
    <Link href={href} className={`${ZEILE} rounded-xl bg-card shadow-sm ring-1 ring-foreground/10`}>
      <ClipboardCheck className="size-5 shrink-0 text-primary-text" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t("Der Prüfungstag")}</span>
        <span className="block text-sm text-muted-foreground">{t("Was mitkommt, wie der Tag abläuft und was ein Fehler wirklich kostet.")}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** Ein Laufschema oder eine freie Übung, für die öffentliche Seite und für die App. */
export function LaufschemaInhalt({ slug, inApp = false }: { slug: string; inApp?: boolean }) {
  const t = useT();
  const sprache = useSprache();
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {programm ? (
        <LaufPlayer slug={slug} titel={programm.titel} uebungen={programm.uebungen} inApp={inApp} />
      ) : slug === "ablage" ? (
        <Ablage inApp={inApp} />
      ) : (
        <Ueberraschung inApp={inApp} />
      )}

      {programm && (
        <PruefungstagLink href={`${inApp ? "/lernen" : ""}/pruefungstag/${slug.split("-")[0]}${inApp ? `?from=/lernen/laufschema/${slug}` : ""}`} />
      )}

      <section className="flex flex-col gap-2 text-sm text-muted-foreground">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t("So übt ihr damit")}</h2>
        {programm && (
          <ol className="flex list-decimal flex-col gap-1.5 pl-5">
            <li>{t("Lauf das Schema erst ohne Hund, bis der Weg sitzt.")}</li>
            <li>{t("Mit Hund lieber einzelne Übungen als das ganze Schema. Sonst weiß er bald, was kommt, und nimmt es vorweg.")}</li>
            <li>{t("Kurz vor der Prüfung einmal alles am Stück.")}</li>
          </ol>
        )}
        {slug !== "ablage" && (
          <p>
            {t("Das GPS ist auf einige Meter genau. Passt der Schritt nicht zu dem, was ihr gerade tut, tippe auf „Weiter“ oder „Zurück“. Dein Standort wird dabei nicht gespeichert.")}
          </p>
        )}
        <p>
          {t("Mit eingeschalteter Ansage kann das Handy in der Tasche bleiben: Der Ton läuft bei gesperrtem Bildschirm weiter, Pause, Vor und Zurück gehen auch am Kopfhörer.")}
        </p>
        {sprache === "en" && <p>{t("Die Ansagen gibt es bisher nur auf Deutsch.")}</p>}
        {programm && (
          <>
            <h3 className="mt-2 font-semibold text-foreground">{t("Ablage in dieser Prüfung")}</h3>
            <p>{t(programm.ablage)}</p>
            <p>
              {t("Stand: FCI-Prüfungsordnung 2025. Die Schrittzahlen liegen in der erlaubten Spanne, die Pausen sind Richtwerte. Es gilt, was die Prüfungsordnung und deine Richter:in sagen.")}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function Ueberraschung({ inApp }: { inApp: boolean }) {
  const t = useT();
  const [minuten, setMinuten] = useState(2);
  const [samen, setSamen] = useState(1);
  const uebungen = useMemo(() => [ueberraschung(minuten, zufallAus(samen))], [minuten, samen]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 3, 5].map((m) => (
          <Chip key={m} haken gewaehlt={minuten === m} onClick={() => setMinuten(m)}>
            {t("{n} Min.", { n: m })}
          </Chip>
        ))}
        <Button type="button" variant="ghost" className="min-h-11 text-primary-text" onClick={() => setSamen(Math.floor(Math.random() * 1e9))}>
          <Shuffle className="size-4" />
          {t("Neu mischen")}
        </Button>
      </div>
      <LaufPlayer titel={t("Überraschungs-Fußarbeit")} uebungen={uebungen} inApp={inApp} />
    </>
  );
}

export function Ablage({ inApp, nachher }: { inApp: boolean; nachher?: ReactNode }) {
  const t = useT();
  const [art, setArt] = useState<"stufen" | "frei">("stufen");
  const [minuten, setMinuten] = useState(3);
  const [ablenkung, setAblenkung] = useState(false);
  const [samen, setSamen] = useState(1);
  // Server und erstes Rendern: Stufe 1, danach die gemerkte.
  const gemerkt = useSyncExternalStore(ohneAbo, leseStufe, () => 1);
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  const nr = gewaehlt ?? gemerkt;
  /** Ob er nach dem letzten Lauf liegen blieb und auf welcher Stufe der war. */
  const [antwort, setAntwort] = useState<{ blieb: boolean; von: number } | null>(null);
  const stufen = art === "stufen";
  const uebungen = useMemo(() => {
    const s = ABLAGE_STUFEN[nr - 1];
    return [stufen ? ablageAufZeit(s.minuten, s.ablenkung === "kleine", zufallAus(samen), s) : ablageAufZeit(minuten, ablenkung, zufallAus(samen))];
  }, [stufen, nr, minuten, ablenkung, samen]);

  function stelle(neu: number) {
    setGewaehlt(neu);
    merkeStufe(neu);
  }

  const frage = (danach: ReactNode) => {
    if (!antwort) {
      const antworte = (blieb: boolean) => {
        setAntwort({ blieb, von: nr });
        stelle(naechsteStufe(nr, blieb));
      };
      return (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">{t("Blieb er liegen?")}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="min-h-12" onClick={() => antworte(true)}>
              {t("Ja")}
            </Button>
            <Button type="button" variant="outline" className="min-h-12" onClick={() => antworte(false)}>
              {t("Nein")}
            </Button>
          </div>
        </div>
      );
    }
    const neu = naechsteStufe(antwort.von, antwort.blieb);
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="font-medium">
          {neu === antwort.von
            ? antwort.blieb
              ? t("Stark, das war schon die schwerste Stufe.")
              : t("Nächstes Mal übt ihr noch einmal Stufe 1.")
            : antwort.blieb
              ? t("Weiter geht es mit Stufe {n}.", { n: neu })
              : t("Kein Problem, nächstes Mal eine Stufe leichter: Stufe {n}.", { n: neu })}
        </p>
        {danach}
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <SegmentUmschalter
          ariaLabel={t("Ablage einstellen")}
          wert={art}
          segmente={[
            ["stufen", t("In Stufen")],
            ["frei", t("Frei einstellen")],
          ]}
          tabId={(wert) => `ablage-${wert}`}
          onChange={(wert) => {
            setArt(wert);
            setAntwort(null);
          }}
        />
        {stufen ? (
          <Stufe
            nr={nr}
            onStufe={(neu) => {
              setAntwort(null);
              stelle(neu);
            }}
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {ABLAGE_MINUTEN.map((m) => (
                <Chip key={m} haken gewaehlt={minuten === m} onClick={() => setMinuten(m)}>
                  {t("{n} Min.", { n: m })}
                </Chip>
              ))}
            </div>
            <SchalterZeile
              an={ablenkung}
              onChange={(an) => {
                setAblenkung(an);
                setSamen(Math.floor(Math.random() * 1e9));
              }}
              titel={t("Mit Ablenkungen")}
              beschreibung={t("Zum Beispiel klatschen oder in die Hocke gehen. Fang damit erst an, wenn die Zeit allein klappt.")}
            />
          </>
        )}
      </div>
      <LaufPlayer
        einfach
        titel={t("Ablage auf Zeit")}
        uebungen={uebungen}
        inApp={inApp}
        nachher={nachher}
        frage={stufen ? frage : undefined}
        onFertig={() => setAntwort(null)}
        behalteFertig={antwort !== null}
      />
    </>
  );
}

const ohneAbo = () => () => {};

/** Die vier Angaben der Stufe; was gegenüber der davor neu ist, steht hervorgehoben da. */
function Stufe({ nr, onStufe }: { nr: number; onStufe: (nr: number) => void }) {
  const t = useT();
  const jetzt = ABLAGE_STUFEN[nr - 1];
  const neu = ablageNeu(nr);
  const wert = (s: AblageStufe, was: keyof AblageStufe) =>
    ({
      minuten: s.minuten === 1 ? t("1 Minute") : t("{n} Minuten", { n: s.minuten }),
      abstand: t("{n} Meter", { n: s.abstand }),
      ablenkung: { keine: t("Keine Ablenkung"), kleine: t("Kleine Ablenkungen"), team: t("Zweites Team arbeitet in der Nähe") }[s.ablenkung],
      sicht: s.sicht ? t("Du bleibst in Sicht") : t("Du bist außer Sicht"),
    })[was];
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <p className="text-lg font-semibold tracking-tight">{t("Stufe {n} von {gesamt}", { n: nr, gesamt: ABLAGE_STUFEN.length })}</p>
        <ul className="flex flex-col gap-1">
          {(["minuten", "abstand", "ablenkung", "sicht"] as const).map((was) => (
            <li key={was} className={was === neu ? "font-semibold text-primary-text" : undefined}>
              {was === neu ? t("Neu: {jetzt} statt {vorher}", { jetzt: wert(jetzt, was), vorher: wert(ABLAGE_STUFEN[nr - 2], was) }) : wert(jetzt, was)}
            </li>
          ))}
        </ul>
        {jetzt.ablenkung === "team" && <p className="text-sm text-muted-foreground">{t("Dafür braucht ihr ein zweites Team.")}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={nr === 1} onClick={() => onStufe(nr - 1)}>
            {t("Leichter")}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={nr === ABLAGE_STUFEN.length} onClick={() => onStufe(nr + 1)}>
            {t("Schwerer")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
