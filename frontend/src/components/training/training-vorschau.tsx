"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Play, Plus, Route, StickyNote, X } from "lucide-react";
import { EintragenSuche } from "@/components/dogs/eintragen-suche";
import { DAUMENLEISTE } from "@/components/training/training-laeuft";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SchalterZeile } from "@/components/ui/switch";
import { ListenGruppe } from "@/components/profile/einstellungs-liste";
import { BottomSheetContent, Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { laufschemaZu } from "@/lib/laufschema";
import { LAENGEN, stelleZusammen, vorschlagsSchluessel, type Grund, type KettenUebung, type Laenge, type Vorschlag } from "@/lib/training-vorschlag";
import type { Exercise, Goal, MerkzettelEintrag, Sport } from "@/lib/types";
import { steigerungZu } from "@/lib/uebungs-tipps";
import { cn } from "@/lib/utils";

/** So viele weitere Übungen stehen als Chips bereit. */
const MAX_WEITERE = 5;

function grundText(t: ReturnType<typeof useT>, { grund, name, zuletzt }: Vorschlag): string {
  const warum = (g: Grund) => {
    switch (g.art) {
      case "gemerkt":
        return t("Gemerkt: {text}", { text: g.text });
      case "pruefung":
        return t("Letzte Prüfung: {punkte} von {max} Punkten", { punkte: g.punkte, max: g.hoechstens });
      case "woche":
        return t("Diese Woche {erledigt} von {ziel}", { erledigt: g.erledigt, ziel: g.ziel });
      case "maessig":
        return t("Letztes Mal mäßig");
      case "lange":
        return t("Seit {n} Wochen nicht geübt", { n: g.wochen });
      case "zuletzt":
        return t("Zuletzt geübt");
      case "einstieg":
        return t("Gehört zu eurer ersten Prüfung");
      case "basis":
        return t("Guter Anfang für jeden Hund");
      case "abschluss":
        return t("Zum Schluss etwas, das sitzt");
      case "selbst":
        return t("Selbst gewählt");
    }
  };
  if (zuletzt?.maessig && grund.art !== "maessig") return `${warum(grund)} · ${t("letztes Mal mäßig")}`;
  return steigerungZu(name, zuletzt?.gutInFolge ?? 0) ? `${warum(grund)} · ${t("heute eine Stufe schwerer")}` : warum(grund);
}

const RAHMEN_SCHLUESSEL = "training-aufwaermen";

/** Die Wahl des Geräts; ohne Speicher (privates Fenster) bleibt es bei an. */
function rahmenGemerkt(): boolean {
  try {
    return window.localStorage.getItem(RAHMEN_SCHLUESSEL) !== "aus";
  } catch {
    return true;
  }
}

/**
 * Vor dem Start: wie lange, welche Übungen und warum gerade die. Alles ist ein Vorschlag - Übungen lassen sich
 * streichen und dazunehmen. Ändert jemand die Zeit, stellt die App neu zusammen.
 */
export function TrainingVorschau({
  geeignet,
  sonst,
  gemerkteNotizen,
  goals,
  sports,
  katalog,
  offline,
  kette,
  onStart,
  onEintragen,
}: {
  geeignet: Vorschlag[];
  sonst: Vorschlag[];
  /** Gemerktes ohne Übung, nur zum Lesen. */
  gemerkteNotizen: MerkzettelEintrag[];
  goals: readonly Goal[] | null;
  sports: Sport[];
  katalog: Record<string, Exercise[]>;
  offline: boolean;
  /** Vorschlag für den Schluss ohne Belohnung; null, wenn zu wenig sitzt. */
  kette: KettenUebung[] | null;
  onStart: (uebungen: Vorschlag[], laenge: Laenge, extras: { rahmen: boolean; kette?: KettenUebung[] }) => void;
  onEintragen: () => void;
}) {
  const t = useT();
  const sprache = useSprache();
  const pfad = usePathname();
  const [laenge, setLaenge] = useState<Laenge>(10);
  // Solange niemand streicht oder dazunimmt, gilt der Vorschlag - auch wenn noch Daten nachkommen.
  const [eigene, setEigene] = useState<Vorschlag[] | null>(null);
  const [suche, setSuche] = useState(false);
  const [mitKette, setMitKette] = useState(true);
  const [rahmen, setRahmen] = useState(rahmenGemerkt);

  function waehleRahmen(an: boolean) {
    setRahmen(an);
    try {
      window.localStorage.setItem(RAHMEN_SCHLUESSEL, an ? "an" : "aus");
    } catch {
      // Ohne Speicher gilt die Wahl nur für heute.
    }
  }

  const uebungen = eigene ?? stelleZusammen(geeignet, laenge);
  const drin = new Set(uebungen.map(vorschlagsSchluessel));
  const weitere = [...geeignet, ...sonst].filter((v) => !drin.has(vorschlagsSchluessel(v))).slice(0, MAX_WEITERE);
  const laufschema = (goals ?? []).map((g) => (g.regulationName ? laufschemaZu(g.regulationName) : null)).find(Boolean);
  const dazu = (v: Vorschlag) => {
    if (!drin.has(vorschlagsSchluessel(v))) setEigene([...uebungen, v]);
  };
  const selbst = (exerciseId: string | null, name: string, nameEn: string | null): Vorschlag =>
    [...geeignet, ...sonst].find((v) => vorschlagsSchluessel(v) === vorschlagsSchluessel({ exerciseId, name })) ??
    { exerciseId, name, nameEn, plan: null, grund: { art: "selbst" }, zuletzt: null };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium" id="laenge">
          {t("Wie viel Zeit habt ihr?")}
        </h2>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="laenge">
          {LAENGEN.map((m) => (
            <Chip
              key={m}
              gewaehlt={laenge === m}
              onClick={() => {
                setLaenge(m);
                setEigene(null);
              }}
            >
              {t("{n} Min.", { n: m })}
            </Chip>
          ))}
        </div>
      </div>

      {gemerkteNotizen.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-label={t("Gemerkt fürs heutige Training")}>
          {gemerkteNotizen.map((e) => (
            <li key={e.id} className="flex min-w-0 items-start gap-2">
              <StickyNote className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{e.text}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">{t("Das passt heute")}</h2>
        {uebungen.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Nimm unten mindestens eine Übung dazu.")}</p>
        ) : (
          <ListenGruppe>
            {uebungen.map((v, i) => {
              const name = katalogName(v, sprache);
              return (
                <div key={vorschlagsSchluessel(v)} className="flex min-h-14 min-w-0 items-center gap-3 py-1 pl-4 pr-1">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary-text tabular-nums" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="block font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">{grundText(t, v)}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-muted-foreground"
                    aria-label={t("{name} streichen", { name })}
                    onClick={() => setEigene(uebungen.filter((u) => u !== v))}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              );
            })}
          </ListenGruppe>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Dazunehmen")}>
          {weitere.map((v) => (
            <Chip key={vorschlagsSchluessel(v)} kompakt onClick={() => dazu(v)}>
              <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">{katalogName(v, sprache)}</span>
            </Chip>
          ))}
          <Chip kompakt onClick={() => setSuche(true)}>
            <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            {t("Andere Übung")}
          </Chip>
        </div>
      </div>

      <ListenGruppe>
        {kette && (
          <SchalterZeile
            an={mitKette}
            onChange={setMitKette}
            titel={t("Zum Schluss: {n} Übungen ohne Leckerli", { n: kette.length })}
            beschreibung={t("{namen}. Danach wird richtig belohnt.", { namen: kette.map((u) => katalogName(u, sprache)).join(", ") })}
          />
        )}
        <SchalterZeile an={rahmen} onChange={waehleRahmen} titel={t("Aufwärmen und Abkühlen")} />
      </ListenGruppe>

      <div className={cn(DAUMENLEISTE, "flex flex-col gap-1")}>
        <Button type="button" className="h-12 w-full text-base" disabled={uebungen.length === 0} onClick={() => onStart(uebungen, laenge, { rahmen, ...(kette && mitKette && { kette }) })}>
          <Play className="size-4" />
          {t("Los geht's")}
        </Button>
      </div>
      <Button type="button" variant="ghost" className="-mt-4 min-h-11 self-center text-primary-text" onClick={onEintragen}>
        {t("Schon trainiert? Eintragen")}
      </Button>

      {laufschema && (
        <Link href={`/lernen/laufschema/${laufschema.slug}?from=${pfad}`} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
          <Route className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t("Lieber die ganze Prüfung durchlaufen? Laufschema {titel}", { titel: laufschema.titel })}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      )}

      <Sheet open={suche} onOpenChange={setSuche}>
        <BottomSheetContent className="h-[85dvh] gap-0 overflow-hidden p-0">
          <SheetHeader>
            <SheetTitle>{t("Übung wählen")}</SheetTitle>
          </SheetHeader>
          <EintragenSuche
            sports={sports}
            katalog={katalog}
            gewaehlt={drin}
            offline={offline}
            onWaehle={(u) => {
              dazu(selbst(u.id, u.name, u.nameEn ?? null));
              setSuche(false);
            }}
            onFreitext={(text) => {
              dazu(selbst(null, text, null));
              setSuche(false);
            }}
            onZurueck={() => setSuche(false)}
          />
        </BottomSheetContent>
      </Sheet>
    </div>
  );
}
