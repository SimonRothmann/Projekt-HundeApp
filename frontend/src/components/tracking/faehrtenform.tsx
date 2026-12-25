"use client";

import { useMemo, useState } from "react";
import { SchemaPlatzieren } from "@/components/tracking/schema-platzieren";
import { TrackMap } from "@/components/tracking/track-map";
import { faehrtenForm, type FaehrtenVorlage } from "@/lib/faehrten-form";
import { automatischePunkte } from "@/lib/geo";
import { useT } from "@/lib/i18n";
import { SCHEMA_FARBE } from "@/lib/karte/spur-daten";
import { abstand, aufKarte, folgeWeg, stelleAuf, stelleVon, vomPlatz, type Spur } from "@/lib/schema-karte";
import type { GpsPoint } from "@/lib/types";

/** So nah gilt eine Stelle als erreicht. */
const DA_M = 4;
/** Ab hier passt der Hinweis nicht mehr zu dem, was man läuft. */
const DANEBEN_M = 15;

function nummeriert(form: ReturnType<typeof faehrtenForm>) {
  return form.ereignisse.filter((e) => e.art === "gegenstand").map((e, i) => ({ ort: e.ort, zeichen: String(i + 1) }));
}

/** Eine Fährtenform zur gewählten Stufe auf der Karte an ihren Platz legen, mit Losgehen als Abschluss. */
export function FaehrtenformPlatzieren({ stufe, titel, schrittM, onLos, onAbbrechen }: {
  stufe: string;
  titel: string;
  schrittM: number;
  onLos: (vorlage: FaehrtenVorlage) => void;
  onAbbrechen: () => void;
}) {
  const t = useT();
  const [samen, setSamen] = useState(() => Math.floor(Math.random() * 1e9));
  const form = useMemo(() => faehrtenForm(stufe, samen, schrittM), [stufe, samen, schrittM]);
  const punkte = useMemo(() => nummeriert(form), [form]);
  return (
    <SchemaPlatzieren
      titel={titel}
      angaben={t("≈ {schritte} Schritte · Winkel: {winkel} · Gegenstände: {gegenstaende}", { schritte: form.schritte, winkel: form.winkel, gegenstaende: punkte.length })}
      weg={form.weg}
      punkte={punkte}
      los={t("Legen starten")}
      onLos={(platz) => onLos({ stufe, samen, schrittM, platz })}
      onAbbrechen={onAbbrechen}
      onAndereForm={() => setSamen(Math.floor(Math.random() * 1e9))}
    />
  );
}

/** Die Karte beim Legen mit der Form darunter und dem, was als Nächstes kommt. */
export function FaehrtenformKarte({ vorlage, points }: { vorlage: FaehrtenVorlage; points: GpsPoint[] }) {
  const t = useT();
  const form = useMemo(() => faehrtenForm(vorlage.stufe, vorlage.samen, vorlage.schrittM), [vorlage]);
  const schema = useMemo(
    () => ({
      linien: [{ orte: form.weg.map((p) => aufKarte(p, vorlage.platz)), farbe: SCHEMA_FARBE }],
      punkte: nummeriert(form).map((p) => ({ ort: aufKarte(p.ort, vorlage.platz), farbe: SCHEMA_FARBE, zeichen: p.zeichen })),
      sicht: "",
    }),
    [form, vorlage],
  );

  // Nur neue Punkte verarbeiten; nach dem Fortsetzen einer Sicherung sind das einmal alle.
  const orte = automatischePunkte(points);
  const [lauf, setLauf] = useState<{ n: number; spur: Spur | null }>({ n: 0, spur: null });
  if (orte.length > lauf.n) {
    let spur = lauf.spur;
    for (let i = lauf.n; i < orte.length; i++) {
      const ort = vomPlatz(orte[i], vorlage.platz);
      spur = folgeWeg(form.weg, spur, 0, i ? abstand(vomPlatz(orte[i - 1], vorlage.platz), ort) : 0, ort);
    }
    setLauf({ n: orte.length, spur });
  }

  const stelle = lauf.spur ? stelleVon(lauf.spur) : 0;
  const naechstes = form.ereignisse.find((e) => e.ab > stelle - DA_M) ?? form.ereignisse[form.ereignisse.length - 1];
  const rest = naechstes.ab - stelle;
  const daneben = orte.length ? abstand(vomPlatz(orte[orte.length - 1], vorlage.platz), stelleAuf(form.weg, stelle)) : 0;

  return (
    <>
      <TrackMap points={points} live fill schema={schema} />
      <div className="pointer-events-none absolute inset-x-3 top-14 z-10 flex justify-center">
        <div role="status" className="min-w-0 rounded-xl border border-border bg-background/95 px-4 py-2.5 text-center shadow-md">
          <p className="text-base font-medium text-balance">
            {rest <= DA_M
              ? t("Jetzt: {was}", { was: t(naechstes.text) })
              : t("In etwa {n} Schritten: {was}", { n: Math.max(5, Math.round(rest / vorlage.schrittM / 5) * 5), was: t(naechstes.text) })}
          </p>
          {daneben > DANEBEN_M ? (
            <p className="text-sm text-muted-foreground">{t("Du bist etwa {n} m neben der Form.", { n: Math.round(daneben) })}</p>
          ) : (
            // Schon auf dem Weg dorthin: Wer am letzten Gegenstand stehen bleibt, bekommt keine neue Position mehr.
            naechstes === form.ereignisse[form.ereignisse.length - 1] && (
              <p className="text-sm text-muted-foreground">{t("Dann das Legen beenden und noch 10 Schritte geradeaus weitergehen.")}</p>
            )
          )}
        </div>
      </div>
    </>
  );
}
