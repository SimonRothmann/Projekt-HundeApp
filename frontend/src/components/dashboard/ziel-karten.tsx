"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, CirclePause, ClipboardCheck, GraduationCap, Headphones, Plus, Target } from "lucide-react";
import type { Dog, DogPause, TrainingPlanItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ZielAbschliessen } from "@/components/dogs/ziel-abschliessen";
import { PruefungsreifeKarte } from "@/components/dogs/pruefungsreife-karte";
import { ZieldatumHinweis } from "@/components/dogs/zieldatum-hinweis";
import { laufschemaZu } from "@/lib/laufschema";
import { datumKurz, pruefungsName } from "@/lib/pruefung";
import { PRUEFUNGSTAG_AB_TAGEN, pruefungstagZu } from "@/lib/pruefungstag";
import { pausenZeile } from "@/lib/pausen";
import type { AbgelaufenesZiel, ZielKartenEintrag } from "@/lib/startseite";
import { useSprache, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useGeradeAn } from "@/lib/use-gerade-an";
import { planItemName } from "@/lib/trainingsplan";

/** Wie viele offene Wochenübungen eine Zielkarte auf der Startseite zeigt, bevor „+n weitere“ kommt. */
const MAX_UEBUNGEN = 2;

/** Schmale Zeilen (Pause, Ergebnis fehlt, ohne Ziel) stehen je Abschnitt in EINER Liste, nicht in Einzelkästen. */
const LISTE = "flex flex-col divide-y overflow-hidden rounded-lg border border-surface-border bg-surface";
const ZEILE =
  "flex min-h-11 w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60 active:bg-muted";

const LINK =
  "inline-flex min-h-11 items-center gap-0.5 rounded-md text-sm text-primary-text underline-offset-4 hover:underline";

/**
 * Je Hund mit laufendem Ziel EINE Karte: Prüfung und Restzeit, der Stand der
 * Woche und darunter die offenen Wochenübungen. Ein Tipp auf eine Übung öffnet
 * das Eintragen-Fenster mit dieser Übung schon gewählt.
 *
 * Sie führt, was früher zwei Blöcke waren - die Zielkarte oben und "Diese
 * Woche" weiter unten, beide mit demselben Hund, demselben Ziel und demselben
 * Link zum Plan. Wer alles erledigt hat, sieht den Stand der Woche mit Haken
 * statt einer leeren Liste.
 *
 * Bei einer Begleithundeprüfung steht (mit aktivem Sachkunde-Modul) eine kleine
 * Zeile "Sachkunde üben" in der Karte.
 */
export function ZielKarten({
  eintraege,
  sachkundeAn,
  onEintragen,
  onChanged,
}: {
  eintraege: ZielKartenEintrag[];
  sachkundeAn: boolean;
  onEintragen: (dogId: string, item: TrainingPlanItem) => void;
  /** Nach dem Verschieben des Zieldatums (Hinweis nach einer Pause): Startseite neu laden. */
  onChanged: () => Promise<void>;
}) {
  if (eintraege.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      {eintraege.map((eintrag) => (
        <ZielKarte key={eintrag.goal.id} eintrag={eintrag} sachkundeAn={sachkundeAn} onEintragen={onEintragen} onChanged={onChanged} />
      ))}
    </section>
  );
}

function ZielKarte({
  eintrag,
  sachkundeAn,
  onEintragen,
  onChanged,
}: {
  eintrag: ZielKartenEintrag;
  sachkundeAn: boolean;
  onEintragen: (dogId: string, item: TrainingPlanItem) => void;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const [alleZeigen, setAlleZeigen] = useState(false);
  const { hund, goal, tage, fortschritt: wochenstand, bh, weitereZiele, pause } = eintrag;
  const laufschema = laufschemaZu(goal.regulationName);
  const pruefungstag = tage <= PRUEFUNGSTAG_AB_TAGEN ? pruefungstagZu(goal.regulationName) : undefined;
  // In einer Pause steht der Plan still: statt des Wochenstands die Pause, und
  // keine offenen Wochenübungen, die gerade niemand erledigen soll. Eintragen
  // geht trotzdem (Erfassen-Karte, "Ganzer Plan").
  const fortschritt = pause ? null : wochenstand;
  const offen = pause ? [] : eintrag.offen;
  // Höchstens zwei Übungen, je eine Zeile: Mit fünf zweizeiligen Kästen pro
  // Hund war die Startseite schon bei einem Ziel wieder zwei Bildschirme lang,
  // und auch drei Zeilen machten sie neben Fährte, Terminen und Feedback zu voll.
  const sichtbar = alleZeigen ? offen : offen.slice(0, MAX_UEBUNGEN);
  const versteckt = offen.length - sichtbar.length;
  const alles = fortschritt !== null && fortschritt.erledigt >= fortschritt.geplant;
  const hakenPlopp = useGeradeAn(alles);

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        <p className="flex items-start gap-1.5 font-semibold [overflow-wrap:anywhere]">
          <Target className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <span className="min-w-0">
            {hund.name} · {pruefungsName(goal, sprache)} ·{" "}
            <span className="font-medium text-muted-foreground">
              {tage === 0 ? t("heute") : tage === 1 ? t("noch 1 Tag") : t("noch {n} Tage", { n: tage })}
            </span>
          </span>
        </p>

        {pause && <PausenZeile pause={pause} />}

        {fortschritt && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {alles && <Check className={cn("size-4 shrink-0 text-erfolg-text", hakenPlopp && "motion-safe:animate-abhaken")} aria-hidden />}
            <span className="shrink-0">
              {t("Woche {woche} · {erledigt}/{geplant}", {
                woche: fortschritt.woche,
                erledigt: fortschritt.erledigt,
                geplant: fortschritt.geplant,
              })}
            </span>
            <span className="flex min-w-0 flex-1 gap-1" aria-hidden>
              {fortschritt.anteile.map((anteil, i) => (
                <span key={i} className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-primary/15">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${anteil * 100}%` }} />
                </span>
              ))}
            </span>
          </div>
        )}

        <ZieldatumHinweis goal={goal} onChanged={onChanged} />

        <PruefungsreifeKarte goal={goal} onChanged={onChanged} />

        <div className="flex flex-col divide-y">
          {sichtbar.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onEintragen(hund.id, item)}
              aria-haspopup="dialog"
              aria-label={`${planItemName(item, sprache)} · ${t("{erledigt}/{ziel}× erledigt", { erledigt: item.completedCount, ziel: item.repetitionsTarget })} · ${t("Training eintragen")}`}
              className="flex min-h-11 w-full items-center gap-3 py-3 text-left transition-colors first:pt-0 last:pb-0 hover:bg-muted/60 active:bg-muted"
            >
              <span className="min-w-0 flex-1 truncate font-medium">{planItemName(item, sprache)}</span>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {item.completedCount}/{item.repetitionsTarget}
              </span>
              <Plus className="size-4 shrink-0 text-primary-text" aria-hidden />
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4">
          {(versteckt > 0 || (alleZeigen && offen.length > MAX_UEBUNGEN)) && (
            <button type="button" onClick={() => setAlleZeigen((a) => !a)} className={LINK}>
              {alleZeigen ? t("Weniger anzeigen") : t("+{n} weitere", { n: versteckt })}
            </button>
          )}
          <Link href={`/dogs/${hund.id}#trainingsplan`} className={LINK}>
            {t("Ganzer Plan")}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
          {weitereZiele > 0 && (
            <Link href={`/dogs/${hund.id}#trainingsplan`} className={LINK}>
              {t("Weitere Ziele ({n})", { n: weitereZiele })}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
          {laufschema && (
            <Link href={`/lernen/laufschema/${laufschema.slug}?from=/dashboard`} className={LINK}>
              <Headphones className="size-4" aria-hidden />
              {t("Laufschema anhören")}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
          {pruefungstag && (
            <Link href={`/lernen/pruefungstag/${pruefungstag.art}?from=/dashboard`} className={LINK}>
              <ClipboardCheck className="size-4" aria-hidden />
              {t("Prüfungstag")}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
          {bh && sachkundeAn && (
            <Link href="/lernen" className={LINK}>
              <GraduationCap className="size-4" aria-hidden />
              {t("Sachkunde üben")}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Die Pause des Hundes als Zeile: "Pause: verletzt · bis 03.11." - mit dem Grund, den nur die Familie sieht. */
function PausenZeile({ pause }: { pause: DogPause }) {
  const t = useT();
  const sprache = useSprache();
  return (
    <p className="flex items-start gap-2 text-sm font-medium text-warnung-text">
      <CirclePause className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">{pausenZeile(t, pause, sprache)}</span>
    </p>
  );
}

/**
 * Hunde in einer Trainingspause ohne Zielkarte: je eine schmale Zeile "Flitzer ·
 * Pause: läufig · bis 03.11.", die zur Hundeseite führt. Hunde mit Karte zeigen
 * die Pause dort.
 */
export function PausenZeilen({ eintraege }: { eintraege: { hund: Dog; pause: DogPause }[] }) {
  const t = useT();
  const sprache = useSprache();
  if (eintraege.length === 0) return null;

  return (
    <section className={LISTE}>
      {eintraege.map(({ hund, pause }) => (
        <Link key={hund.id} href={`/dogs/${hund.id}`} className={ZEILE}>
          <CirclePause className="size-4 shrink-0 text-warnung-text" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="font-medium">{hund.name}</span>{" "}
            <span className="text-muted-foreground">· {pausenZeile(t, pause, sprache)}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      ))}
    </section>
  );
}

/**
 * "Wie lief die Prüfung?" - die Frage nach dem Ergebnis, sobald der Prüfungstag
 * vorbei ist. Steht in den ersten zwei Wochen weit oben (siehe `ergebnisFragen`),
 * danach bleibt die Zeile "Ergebnis fehlt" weiter unten.
 *
 * Beide Knöpfe öffnen den Dialog mit der Antwort schon gewählt. Bewusst ohne
 * "Später": Die Frage verschwindet von selbst.
 */
export function ErgebnisFrageKarten({
  eintraege,
  onChanged,
}: {
  eintraege: AbgelaufenesZiel[];
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const router = useRouter();

  return eintraege.map(({ hund, goal }) => (
    <Card key={goal.id} size="sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <Target className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-sm font-medium">{t("Wie lief die Prüfung?")}</h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {t("{pruefung} mit {hund}", { pruefung: pruefungsName(goal, sprache), hund: hund.name })} ·{" "}
              {datumKurz(goal.targetDate, sprache)}
            </p>
          </div>
        </div>
        <ZielAbschliessen
          goal={goal}
          hundName={hund.name}
          onChanged={onChanged}
          onFolgeziel={() => router.push(`/dogs/${hund.id}#trainingsplan`)}
          ausloeser={(oeffnen) => (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" className="h-11" aria-haspopup="dialog" onClick={() => oeffnen(true)}>
                {t("Bestanden")}
              </Button>
              <Button type="button" variant="outline" className="h-11" aria-haspopup="dialog" onClick={() => oeffnen(false)}>
                {t("Nicht bestanden")}
              </Button>
            </div>
          )}
        />
      </CardContent>
    </Card>
  ));
}

/**
 * Ziele, deren Prüfungstag vorbei ist und die auf ihr Ergebnis warten: eine
 * Zeile je Ziel. Ein Tipp öffnet den Dialog "Wie lief die Prüfung?" gleich hier
 * auf der Startseite; nach dem Speichern lädt sie neu.
 *
 * Für ein Folgeziel nach "bestanden" geht es zur Hundeseite: Das Formular zum
 * Anlegen sitzt dort bei den Zielen.
 */
export function AbgelaufeneZiele({
  eintraege,
  onChanged,
}: {
  eintraege: AbgelaufenesZiel[];
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const router = useRouter();
  if (eintraege.length === 0) return null;

  return (
    <section className={LISTE}>
      {eintraege.map(({ hund, goal }) => (
        <ZielAbschliessen
          key={goal.id}
          goal={goal}
          hundName={hund.name}
          onChanged={onChanged}
          onFolgeziel={() => router.push(`/dogs/${hund.id}#trainingsplan`)}
          ausloeser={(oeffnen) => (
            <button type="button" onClick={() => oeffnen(true)} className={ZEILE}>
              <Target className="size-4 shrink-0 text-primary-text" aria-hidden />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="font-medium">
                  {hund.name} · {pruefungsName(goal, sprache)}
                </span>{" "}
                <span className="text-muted-foreground">· {t("Ergebnis fehlt")}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          )}
        />
      ))}
    </section>
  );
}

/**
 * Hunde ohne Ziel: je eine schmale Zeile "Bello · Prüfungsziel setzen" statt
 * der früheren großen Werbekarte. Führt dorthin, wo das Ziel angelegt wird.
 */
export function OhneZielZeilen({ hunde }: { hunde: Dog[] }) {
  const t = useT();
  if (hunde.length === 0) return null;

  return (
    <section className={LISTE}>
      {hunde.map((hund) => (
        <Link key={hund.id} href={`/dogs/${hund.id}#ziel-setzen`} className={ZEILE}>
          <Target className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="font-medium">{hund.name}</span> <span className="text-muted-foreground">· {t("Prüfungsziel setzen")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      ))}
    </section>
  );
}
