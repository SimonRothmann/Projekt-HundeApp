"use client";

import { useEffect, useMemo, useState } from "react";
import { SkipBack, SkipForward } from "lucide-react";
import { AufzeichnungVollbild } from "@/components/tracking/aufzeichnung-vollbild";
import { GENAUIGKEIT_KLASSE } from "@/components/tracking/genauigkeit-klasse";
import { SchemaPlatzieren } from "@/components/tracking/schema-platzieren";
import { TrackMap } from "@/components/tracking/track-map";
import { Button } from "@/components/ui/button";
import { genauigkeitsStufe, GPS_PROFIL_ABLAUF } from "@/lib/gps-profil";
import { kurzeHaptik } from "@/lib/haptik";
import { useT } from "@/lib/i18n";
import { SCHEMA_FARBE, type KartenSchema } from "@/lib/karte/spur-daten";
import { istVerdeckt, type LaufUebung } from "@/lib/laufschema";
import { ANFANG, laufe, laufweg, springeZu } from "@/lib/laufschema-weg";
import { usePreferences } from "@/lib/preferences-context";
import { aufKarte, platzbedarf, vomPlatz, type Koordinate, type Platz } from "@/lib/schema-karte";
import { wirksameSchrittlaenge } from "@/lib/schritte";
import { useGpsRecorder } from "@/lib/use-gps-recorder";
import { cn } from "@/lib/utils";

const FARBE = { gelaufen: "#94a3b8", jetzt: SCHEMA_FARBE, kommt: "#475569", person: "#b45309", hund: "#15803d" };
const alsOrt = ({ coords }: GeolocationPosition): Koordinate => ({ latitude: coords.latitude, longitude: coords.longitude });

/**
 * Das Laufschema auf dem eigenen Platz: erst auf der Karte hinlegen, dann ablaufen. Die Karte zeigt, wo man ist, darüber
 * steht groß, was gerade dran ist und was als Nächstes kommt. Der Standort bleibt auf dem Gerät und wird nicht gespeichert.
 */
export function LaufschemaAblaufen({ uebungen, ausDemKopf, onSchliessen }: {
  /** Nur Übungen, die sich auf der Karte lohnen (lohntKarte). */
  uebungen: LaufUebung[];
  /** Der nächste Schritt bleibt verdeckt, bis man nachsieht. */
  ausDemKopf?: boolean;
  /** `gelaufen`: bis zum Ende gekommen. */
  onSchliessen: (gelaufen: boolean) => void;
}) {
  const t = useT();
  const { preferences } = usePreferences();
  const schrittM = wirksameSchrittlaenge(preferences.stepLengthCm) / 100;
  const [nr, setNr] = useState(0);
  const uebung = uebungen[nr];
  const naechste = uebungen[nr + 1];
  const l = useMemo(() => laufweg(uebung, schrittM), [uebung, schrittM]);
  const [platz, setPlatz] = useState<Platz | null>(null);
  const [nachgesehen, setNachgesehen] = useState<ReadonlySet<number>>(new Set());
  const { points, currentAccuracy, start } = useGpsRecorder(alsOrt, GPS_PROFIL_ABLAUF);

  const [lauf, setLauf] = useState({ stand: ANFANG, n: 0 });
  if (platz && points.length > lauf.n) {
    setLauf({ stand: points.slice(lauf.n).reduce((stand, p) => laufe(stand, vomPlatz(p, platz), l), lauf.stand), n: points.length });
  }
  const { schritt, stelle } = lauf.stand;
  const etappe = l.etappen[schritt];
  const letzter = schritt === l.etappen.length - 1;
  const springe = (zu: number) => setLauf((v) => ({ ...v, stand: springeZu(v.stand, zu, l) }));

  // Beim Stehen läuft die Zeit, beim Gehen der Weg.
  const haltMs = platz && !etappe.gang && !letzter ? (uebung.schritte[schritt].sekunden ?? 0) * 1000 : null;
  useEffect(() => {
    if (haltMs == null) return;
    const zeitgeber = setTimeout(() => setLauf((v) => ({ ...v, stand: springeZu(v.stand, schritt + 1, l) })), haltMs);
    return () => clearTimeout(zeitgeber);
  }, [haltMs, schritt, l]);
  useEffect(() => {
    if (platz) kurzeHaptik(40);
  }, [platz, schritt]);

  const standort = points[points.length - 1];
  const schema = useMemo((): KartenSchema | null => {
    if (!platz) return null;
    const hund = l.etappen.slice(0, schritt + 1).findLast((e) => e.hund)?.hund;
    return {
      linien: l.etappen
        .map((e, i) => ({
          orte: e.punkte.map((p) => aufKarte(p, platz)),
          farbe: i < schritt ? FARBE.gelaufen : i === schritt ? FARBE.jetzt : FARBE.kommt,
          verdeckt: ausDemKopf && istVerdeckt(i, schritt, nachgesehen),
        }))
        // Was gerade dran ist, liegt oben: Hin- und Rückweg überdecken sich.
        .sort((a, b) => Number(a.farbe === FARBE.jetzt) - Number(b.farbe === FARBE.jetzt)),
      punkte: [
        { ort: aufKarte([0, 0], platz), farbe: FARBE.kommt, zeichen: "S" },
        ...l.etappen.flatMap((e) => e.personen ?? []).map((p) => ({ ort: aufKarte(p, platz), farbe: FARBE.person, zeichen: "P" })),
        ...(hund ? [{ ort: aufKarte(hund, platz), farbe: FARBE.hund, zeichen: "H" }] : []),
      ],
      standort,
      sicht: uebung.id,
      // Losgelaufen wird auf dem Bildschirm nach oben, so ist das Schema auf dem hochkant gehaltenen Handy am größten.
      oben: platz.winkel,
    };
  }, [platz, l, schritt, standort, uebung.id, ausDemKopf, nachgesehen]);

  if (!platz || !schema) {
    const [lang, breit] = platzbedarf(l.weg);
    return (
      <SchemaPlatzieren
        titel={t(uebung.titel)}
        angaben={t("Braucht etwa {lang} × {breit} m", { lang, breit })}
        weg={l.weg}
        los={t("Loslaufen")}
        onLos={(p) => {
          setPlatz(p);
          start();
        }}
        onAbbrechen={() => onSchliessen(false)}
      />
    );
  }

  const danach = uebung.schritte[schritt + 1];
  const rest = Math.max(5, Math.round((etappe.bis - stelle) / schrittM / 5) * 5);
  const verdeckt = ausDemKopf && !!danach && !nachgesehen.has(schritt + 1);
  const nochmal = (index: number) => {
    setNr(index);
    setNachgesehen(new Set());
    setLauf({ stand: ANFANG, n: points.length });
  };

  return (
    <AufzeichnungVollbild
      ohneSperre
      titel={t(uebung.titel)}
      status={
        currentAccuracy == null ? (
          t("Dein Standort wird gesucht…")
        ) : (
          <>
            {t("Standort auf")} <span className={GENAUIGKEIT_KLASSE[genauigkeitsStufe(currentAccuracy, GPS_PROFIL_ABLAUF)]}>±{Math.round(currentAccuracy)} m</span>
          </>
        )
      }
      aktionen={
        letzter ? (
          <div className="grid grid-flow-col gap-2">
            <Button type="button" variant="outline" className="min-h-12" onClick={() => nochmal(nr)}>
              {t("Noch einmal")}
            </Button>
            {naechste && (
              <Button type="button" variant="outline" className="min-h-12" onClick={() => onSchliessen(true)}>
                {t("Fertig")}
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="min-h-12" disabled={schritt === 0} onClick={() => springe(schritt - 1)}>
              <SkipBack className="size-4" />
              {t("Zurück")}
            </Button>
            <Button type="button" variant="outline" className="min-h-12" onClick={() => springe(schritt + 1)}>
              {t("Weiter")}
              <SkipForward className="size-4" />
            </Button>
          </div>
        )
      }
      abschlussLabel={!letzter ? t("Beenden") : naechste ? t("Nächste Übung") : t("Fertig")}
      onAbschluss={() => (letzter && naechste ? nochmal(nr + 1) : onSchliessen(letzter))}
    >
      <div className="flex h-full flex-col">
        {/* Feste Mindesthöhe, damit die Karte beim Laufen nicht springt; aus dem Kopf ganz fest, weil Frage und Ergebnis dazukommen. */}
        <div
          role="status"
          className={cn("flex flex-col border-b border-border/60 px-4 py-3", ausDemKopf ? "h-44 overflow-y-auto" : "min-h-34")}
        >
          <div className="my-auto flex flex-col gap-1">
            <p className="text-xl font-semibold tracking-tight text-balance">{t(uebung.schritte[schritt].text)}</p>
            {verdeckt ? (
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-base text-muted-foreground">
                  {etappe.gang ? t("In etwa {n} Schritten: {was}", { n: rest, was: t("Was kommt?") }) : t("Danach: {schritt}", { schritt: t("Was kommt?") })}
                </p>
                <Button type="button" variant="secondary" className="min-h-11 shrink-0" onClick={() => setNachgesehen((v) => new Set(v).add(schritt + 1))}>
                  {t("Nachsehen")}
                </Button>
              </div>
            ) : (
              (danach ?? naechste) && (
                <p className="text-base text-muted-foreground">
                  {danach && etappe.gang
                    ? t("In etwa {n} Schritten: {was}", { n: rest, was: t(danach.text) })
                    : t("Danach: {schritt}", { schritt: t(danach?.text ?? naechste.titel) })}
                </p>
              )
            )}
            {ausDemKopf && letzter && (
              <div className="text-base">
                <p className="font-semibold">
                  {nachgesehen.size === 0
                    ? t("Ohne Nachsehen geschafft.")
                    : t("Nachgesehen bei {n} von {gesamt} Schritten", { n: nachgesehen.size, gesamt: uebung.schritte.length })}
                </p>
                <ul className="text-sm text-muted-foreground">
                  {[...nachgesehen]
                    .sort((a, b) => a - b)
                    .map((i) => (
                      <li key={i}>
                        {t("Schritt {n}", { n: i + 1 })}: {t(uebung.schritte[i].text)}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          <TrackMap points={[]} fill schema={schema} />
        </div>
      </div>
    </AufzeichnungVollbild>
  );
}
