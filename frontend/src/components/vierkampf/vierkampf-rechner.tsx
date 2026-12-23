"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BookOpenCheck, ChevronDown, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { getWithCache } from "@/lib/get-with-cache";
import { heuteIso } from "@/lib/kalendertag";
import { ladeSportarten } from "@/lib/sportarten";
import type { EintragEntwurf } from "@/lib/probepruefung";
import type { Dog, Exercise } from "@/lib/types";
import {
  AUFSTIEG_GEHORSAM,
  aufstieg,
  ausSpeicher,
  DISZIPLINEN,
  entwurfAusVierkampf,
  gelaendeSekunden,
  istGueltigerGehorsam,
  laufzeit,
  leereEingaben,
  minuten,
  OHNE_BEWERTUNG,
  rechne,
  SPEICHER,
  streckenlaenge,
  STUFEN,
  STUFEN_IDS,
  zahl,
  type Altersklasse,
  type Disziplin,
  type Eingaben,
  type Ergebnis,
  type Stufe,
  type Wertung,
} from "@/lib/vierkampf";
import { useSprache, useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { EintragenSheet } from "@/components/dogs/eintragen-sheet";
import { NachDemLaufGast } from "@/components/laufschema/nach-dem-lauf";
import { DAUMENLEISTE } from "@/components/training/training-laeuft";
import { cn } from "@/lib/utils";

const ALTERSKLASSEN: [Altersklasse, string][] = [
  ["jugend", uebersetzbar("bis 18")],
  ["aktive", uebersetzbar("19 bis 49")],
  ["senioren", uebersetzbar("ab 50")],
];
const WERTUNGEN: [Wertung, string][] = [
  ["w", uebersetzbar("weiblich")],
  ["m", uebersetzbar("männlich")],
];

const nichtsAbonnieren = () => () => {};

/** Der Rechner; erst im Browser, weil er den Stand aus dem Gerät holt. */
export function VierkampfRechner({ inApp = false }: { inApp?: boolean }) {
  const imBrowser = useSyncExternalStore(nichtsAbonnieren, () => true, () => false);
  return imBrowser ? <Rechner inApp={inApp} /> : <div className="min-h-96" />;
}

/** ?stufe= (Link von Ordnung oder Ziel) geht vor dem zuletzt Gerechneten. */
function anfang() {
  let text: string | null = null;
  try {
    text = window.localStorage.getItem(SPEICHER);
  } catch {}
  const stand = ausSpeicher(text, heuteIso());
  const adresse = new URLSearchParams(window.location.search);
  return { ...stand, stufe: STUFEN_IDS.find((s) => s === adresse.get("stufe")) ?? stand.stufe, hund: adresse.get("hund") };
}

function Rechner({ inApp }: { inApp: boolean }) {
  const t = useT();
  const sprache = useSprache();
  const [start] = useState(anfang);
  const [stufe, setStufe] = useState<Stufe>(start.stufe);
  const [eingaben, setEingaben] = useState<Eingaben>(start.eingaben);

  useEffect(() => {
    try {
      window.localStorage.setItem(SPEICHER, JSON.stringify({ tag: heuteIso(), stufe, eingaben }));
    } catch {}
  }, [stufe, eingaben]);

  const ergebnis = rechne(stufe, eingaben);
  const setze = (teil: Partial<Eingaben>) => setEingaben((vorher) => ({ ...vorher, ...teil }));
  const punkte = zahl(ergebnis.punkte, sprache, 2);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div role="group" aria-label={t("Stufe")} className="flex flex-wrap gap-2">
        {STUFEN_IDS.map((s) => (
          <Chip key={s} haken gewaehlt={stufe === s} onClick={() => setStufe(s)}>
            {STUFEN[s].titel}
          </Chip>
        ))}
      </div>

      {STUFEN[stufe].gehorsam && (
        <Feld
          id="vk-gehorsam"
          label={t("Gehorsam, alle Übungen zusammen (höchstens 60)")}
          wert={eingaben.gehorsam}
          fehler={istGueltigerGehorsam(eingaben.gehorsam) ? null : t("Bitte 0 bis {max} Punkte eintragen, ganze oder halbe.", { max: 60 })}
          onChange={(gehorsam) => setze({ gehorsam })}
        />
      )}

      {DISZIPLINEN.map(({ id, uebung }) => (
        <Lauf
          key={id}
          id={id}
          titel={t(uebung)}
          zeit={eingaben.zeiten[id]}
          anzahl={eingaben.fehler[id]}
          onZeit={(wert) => setEingaben((v) => ({ ...v, zeiten: { ...v.zeiten, [id]: wert } }))}
          onAnzahl={(art, n) => setEingaben((v) => ({ ...v, fehler: { ...v.fehler, [id]: { ...v.fehler[id], [art]: n } } }))}
        />
      ))}

      {stufe === "s-vk" && (
        <section className="flex flex-col gap-3 rounded-lg border border-surface-border bg-surface p-4">
          <h2 className="font-semibold">{t("1000-m-Lauf")}</h2>
          <Feld
            id="vk-gelaende"
            label={t("Zeit (Minuten:Sekunden)")}
            wert={eingaben.gelaende}
            inputMode="text"
            fehler={Number.isNaN(gelaendeSekunden(eingaben.gelaende)) ? t("Bitte so eintragen: 4:30 oder 270 Sekunden.") : null}
            onChange={(gelaende) => setze({ gelaende })}
          />
          <Feld
            id="vk-laenge"
            label={t("Streckenlänge in Metern, wenn nicht 1000")}
            wert={eingaben.laenge}
            inputMode="numeric"
            fehler={Number.isNaN(streckenlaenge(eingaben.laenge)) ? t("Bitte die Länge in Metern eintragen.") : null}
            onChange={(laenge) => setze({ laenge })}
          />
        </section>
      )}

      <div className={cn(inApp ? DAUMENLEISTE : "sticky bottom-0 z-30 -mx-4 border-t border-border/60 bg-background px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]")} role="status">
        {ergebnis.begonnen ? (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-extrabold tabular-nums">{punkte}</span>
            <span className="font-medium">{t("Punkte")}</span>
            {ergebnis.fehlt.length > 0 && (
              <span className="text-sm text-muted-foreground">{t("Zwischenstand, es fehlt: {teile}", { teile: ergebnis.fehlt.map((f) => t(f)).join(", ") })}</span>
            )}
          </p>
        ) : (
          <p className="py-1.5 text-sm text-muted-foreground">{t("Trag ein, was ihr schon habt. Das Ergebnis steht dann hier.")}</p>
        )}
      </div>

      {ergebnis.begonnen && <Rechnung stufe={stufe} ergebnis={ergebnis} />}

      {ergebnis.ohneBewertung ? (
        <p className="rounded-lg border border-surface-border bg-surface p-4 text-sm font-medium">
          {t("Ohne Bewertung: unter {gehorsam} Punkten im Gehorsam und zugleich über {fehler} Fehlerpunkte.", OHNE_BEWERTUNG)}
        </p>
      ) : (
        STUFEN[stufe].aufstieg && <Aufstiegsstand stufe={stufe} ergebnis={ergebnis} eingaben={eingaben} setze={setze} />
      )}

      {inApp ? <Eintragen stufe={stufe} eingaben={eingaben} hundId={start.hund} /> : ergebnis.begonnen && <NachDemLaufGast />}

      {ergebnis.begonnen && (
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 self-start"
          onClick={() => setze({ ...leereEingaben(), altersklasse: eingaben.altersklasse, wertung: eingaben.wertung })}
        >
          {t("Alles leeren")}
        </Button>
      )}
    </div>
  );
}

function Feld({
  id,
  label,
  wert,
  fehler,
  inputMode = "decimal",
  onChange,
}: {
  id: string;
  label: string;
  wert: string;
  fehler: string | null;
  inputMode?: "decimal" | "numeric" | "text";
  onChange: (wert: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {/* Text statt number: Das Zahlenfeld verwirft auf manchen Geräten das Komma. */}
      <Input
        id={id}
        inputMode={inputMode}
        autoComplete="off"
        maxLength={6}
        value={wert}
        aria-invalid={fehler !== null}
        aria-describedby={fehler ? `${id}-fehler` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 max-w-40 text-lg md:text-lg"
      />
      {fehler && (
        <p id={`${id}-fehler`} className="text-xs text-destructive">
          {fehler}
        </p>
      )}
    </div>
  );
}

function Lauf({
  id,
  titel,
  zeit,
  anzahl,
  onZeit,
  onAnzahl,
}: {
  id: Disziplin;
  titel: string;
  zeit: string;
  anzahl: Record<string, number>;
  onZeit: (wert: string) => void;
  onAnzahl: (art: string, n: number) => void;
}) {
  const t = useT();
  const arten = DISZIPLINEN.find((d) => d.id === id)!.fehler;
  const summe = arten.reduce((s, f) => s + f.punkte * (anzahl[f.id] ?? 0), 0);
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-surface-border bg-surface p-4">
      <h2 className="font-semibold">{titel}</h2>
      <Feld
        id={`vk-${id}`}
        label={t("Zeit in Sekunden")}
        wert={zeit}
        fehler={Number.isNaN(laufzeit(zeit)) ? t("Bitte Sekunden eintragen, zum Beispiel 14,25.") : null}
        onChange={onZeit}
      />
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-primary-text [&::-webkit-details-marker]:hidden">
          {t("Fehlerpunkte: {n}", { n: summe })}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="flex flex-col divide-y divide-border">
          {arten.map((f) => {
            const n = anzahl[f.id] ?? 0;
            const name = t(f.label);
            return (
              <li key={f.id} className="flex min-w-0 items-center gap-2 py-2">
                <span className="min-w-0 flex-1 text-sm">
                  {name} <span className="whitespace-nowrap text-muted-foreground">({t("je {n}", { n: f.punkte })})</span>
                </span>
                <Button type="button" variant="outline" className="size-11 shrink-0" disabled={n === 0} aria-label={t("{fehler}: eins weniger", { fehler: name })} onClick={() => onAnzahl(f.id, n - 1)}>
                  <Minus className="size-4" aria-hidden />
                </Button>
                <span className="w-6 shrink-0 text-center text-lg tabular-nums" aria-live="polite">
                  {n}
                </span>
                <Button type="button" variant="outline" className="size-11 shrink-0" disabled={n >= f.max} aria-label={t("{fehler}: eins mehr", { fehler: name })} onClick={() => onAnzahl(f.id, n + 1)}>
                  <Plus className="size-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}

/** Die Rechnung, eine Zeile je Teil. */
function Rechnung({ stufe, ergebnis }: { stufe: Stufe; ergebnis: Ergebnis }) {
  const t = useT();
  const sprache = useSprache();
  const zeilen: [string, string][] = [[t("Ausgangspunkte"), zahl(STUFEN[stufe].basis, sprache)]];
  if (ergebnis.gehorsam !== null) zeilen.push([t("Gehorsam"), `+ ${zahl(ergebnis.gehorsam, sprache)}`]);
  for (const l of ergebnis.laeufe) {
    if (l.sekunden === null && l.fehler === 0) continue;
    const zeit = l.sekunden === null ? "" : `− ${zahl(l.sekunden, sprache, 2)}`;
    zeilen.push([t(l.uebung), [zeit, l.fehler > 0 ? t("Fehlerpunkte: {n}", { n: `− ${l.fehler}` }) : ""].filter(Boolean).join(" · ")]);
  }
  if (ergebnis.gelaende) zeilen.push([`${t("1000-m-Lauf")} (${minuten(ergebnis.gelaende.sekunden)})`, `− ${zahl(ergebnis.gelaende.abzug, sprache)}`]);
  return (
    <dl className="flex flex-col gap-1 text-sm">
      {zeilen.map(([name, wert]) => (
        <div key={name} className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="tabular-nums">{wert}</dd>
        </div>
      ))}
    </dl>
  );
}

function Aufstiegsstand({ stufe, ergebnis, eingaben, setze }: { stufe: Stufe; ergebnis: Ergebnis; eingaben: Eingaben; setze: (teil: Partial<Eingaben>) => void }) {
  const t = useT();
  const sprache = useSprache();
  const ziel = STUFEN[stufe].aufstieg!.ziel;
  const stand = aufstieg(stufe, ergebnis, eingaben.altersklasse, eingaben.wertung);
  const z = (n: number) => zahl(n, sprache);

  const saetze: string[] = [];
  if (stand) {
    const { gehorsamFehlt, punkteFehlen, rest, schwelle } = stand;
    if (gehorsamFehlt === null) {
      saetze.push(t("Für den {ziel} braucht ihr in derselben Prüfung mindestens {gehorsam} Punkte im Gehorsam und {schwelle} insgesamt.", { ziel, gehorsam: AUFSTIEG_GEHORSAM, schwelle }));
    } else {
      if (gehorsamFehlt > 0) saetze.push(t("Zum Aufstieg in den {ziel} fehlen im Gehorsam noch {punkte} Punkte.", { ziel, punkte: z(gehorsamFehlt) }));
      if (punkteFehlen !== null && punkteFehlen > 0)
        saetze.push(t("Zum Aufstieg in den {ziel} fehlen noch {punkte} Punkte. Das sind {punkte} Sekunden weniger in den Läufen.", { ziel, punkte: z(punkteFehlen) }));
      // Fehlt es am Gehorsam, helfen schnelle Läufe nicht mehr.
      if (rest !== null && gehorsamFehlt === 0)
        saetze.push(
          rest >= 0
            ? t("Für die fehlenden Läufe bleiben zusammen höchstens {punkte} Sekunden (Zeit und Fehler), damit es für {schwelle} Punkte reicht.", { punkte: z(rest), schwelle })
            : t("Die {schwelle} Punkte für den {ziel} sind in dieser Prüfung nicht mehr zu erreichen.", { ziel, schwelle }),
        );
      if (gehorsamFehlt === 0 && punkteFehlen === 0) saetze.push(t("Das reicht für den Aufstieg in den {ziel}.", { ziel }));
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-surface-border bg-surface p-4">
      <h2 className="font-semibold">{t("Aufstieg in den {ziel}", { ziel })}</h2>
      <div role="group" aria-label={t("Alter, das du dieses Jahr wirst")} className="flex flex-col gap-1.5">
        <span className="text-sm text-muted-foreground">{t("Alter, das du dieses Jahr wirst")}</span>
        <div className="flex flex-wrap gap-2">
          {ALTERSKLASSEN.map(([wert, label]) => (
            <Chip key={wert} haken gewaehlt={eingaben.altersklasse === wert} onClick={() => setze({ altersklasse: wert })}>
              {t(label)}
            </Chip>
          ))}
        </div>
      </div>
      <div role="group" aria-label={t("Wertung")} className="flex flex-col gap-1.5">
        <span className="text-sm text-muted-foreground">{t("Wertung")}</span>
        <div className="flex flex-wrap gap-2">
          {WERTUNGEN.map(([wert, label]) => (
            <Chip key={wert} haken gewaehlt={eingaben.wertung === wert} onClick={() => setze({ wertung: wert })}>
              {t(label)}
            </Chip>
          ))}
        </div>
      </div>
      <div aria-live="polite" className="flex flex-col gap-1.5 font-medium">
        {saetze.map((satz) => (
          <p key={satz}>{satz}</p>
        ))}
      </div>
    </section>
  );
}

/** In der App: das Ergebnis ins Eintragen-Fenster übernehmen, gespeichert wird dort. */
function Eintragen({ stufe, eingaben, hundId }: { stufe: Stufe; eingaben: Eingaben; hundId: string | null }) {
  const t = useT();
  const sprache = useSprache();
  const [laedt, setLaedt] = useState(false);
  const [offen, setOffen] = useState(false);
  const [ziel, setZiel] = useState<{ hunde: Dog[]; hund: string; entwurf: EintragEntwurf } | null>(null);
  const ergebnis = rechne(stufe, eingaben);
  if (!ergebnis.gelaende && !ergebnis.laeufe.some((l) => l.sekunden !== null || l.fehler > 0)) return null;

  async function vorbereiten() {
    setLaedt(true);
    try {
      const hunde = (await getWithCache<Dog[]>("/api/dogs")).filter((hund) => !hund.archivedAt);
      if (hunde.length === 0) {
        toast.info(t("Leg zuerst deinen Hund an, dann kannst du Trainings festhalten."));
        return;
      }
      // Ohne Netz oder Katalog bleibt der Name als freie Eingabe - gespeichert wird das Training trotzdem.
      let katalog: Exercise[] = [];
      try {
        const ths = (await ladeSportarten()).find((s) => s.code === "THS");
        if (ths) katalog = await getWithCache<Exercise[]>(`/api/sports/${ths.id}/exercises`);
      } catch {}
      setZiel({
        hunde,
        hund: hunde.find((h) => h.id === hundId)?.id ?? hunde[0].id,
        entwurf: entwurfAusVierkampf(t, sprache, stufe, eingaben, katalog),
      });
      setOffen(true);
    } catch {
      toast.error(t("Deine Hunde konnten nicht geladen werden."));
    } finally {
      setLaedt(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" className="min-h-11" disabled={laedt} onClick={() => void vorbereiten()}>
        <BookOpenCheck className="size-4" />
        {t("Als Training eintragen")}
      </Button>
      {ziel && (
        <EintragenSheet open={offen} onOpenChange={setOffen} dogId={ziel.hund} hunde={ziel.hunde} vorgabeEntwurf={ziel.entwurf} onSaved={async () => setOffen(false)} />
      )}
    </>
  );
}
