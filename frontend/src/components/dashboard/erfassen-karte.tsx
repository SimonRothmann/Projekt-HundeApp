"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight, NotebookPen, Play, Route } from "lucide-react";
import type { Dog } from "@/lib/types";
import type { SpurArtName } from "@/lib/spurart";
import { Card, CardContent } from "@/components/ui/card";
import { DogAvatar } from "@/components/dogs/dog-avatar";
import { useSprache, useT } from "@/lib/i18n";
import { tageBis } from "@/lib/kalendertag";
import { getCachedData } from "@/lib/read-cache";
import { tagKurz } from "@/lib/tagebuch";
import { giltNoch, laufSchluessel, type Lauf } from "@/lib/training-vorschlag";

/**
 * Die häufigsten Handgriffe in EINER Karte: das geführte Training starten (für den zuletzt trainierten Hund,
 * dort lässt sich wechseln), Training erfassen und Fährte legen.
 *
 * Früher waren es zwei große Kacheln (zusammen etwa 390 px hoch), die bei
 * mehreren Hunden jeweils noch die Hunde enthielten. Jetzt gilt: Mit genau einem
 * Hund ist jeder Handgriff eine Zeile, die ganz der Knopf ist. Mit mehreren
 * Hunden gibt es eine Zeile je Hund (Avatar und Name) mit zwei kompakten Knöpfen,
 * "Training" und - wenn der Hund Fährten läuft - "Fährte" bzw. "Trail"; sonst
 * standen bei drei Hunden sechs fast gleiche Chips untereinander. Beide öffnen
 * ihr Fenster gleich hier auf der Startseite - "Fährte legen" führte früher erst
 * auf die Hundeseite. Knöpfe und Zeilen sind mindestens 44 px hoch.
 */
export function ErfassenKarte({
  hunde,
  faehrtenHundeIds,
  spurArtJeHund = {},
  starten: startenVorgabe,
  onEintragen,
  onFaehrte,
}: {
  hunde: Dog[];
  faehrtenHundeIds: string[];
  /** Was der Hund legt (hauptSpurArt): "Trail legen" bzw. "Schweißfährte legen" statt "Fährte legen". Fehlt ein Hund: Fährte. */
  spurArtJeHund?: Record<string, SpurArtName>;
  /** Für welchen Hund "Training starten" gilt und sein nächster Trainingstag; null = keiner in Frage (alle archiviert) oder eine andere Karte bietet es schon an. */
  starten: { dogId: string; trainingstag: string | null } | null;
  onEintragen: (dogId: string) => void;
  onFaehrte: (dogId: string) => void;
}) {
  const t = useT();
  const sprache = useSprache();
  // Ein angefangenes Training (App neu geladen, Reiter gewechselt) geht vor.
  const [lauf, setLauf] = useState<Lauf | null>(null);
  const hundeIds = hunde.map((h) => h.id).join(",");
  useEffect(() => {
    let abgebrochen = false;
    void Promise.all(hundeIds.split(",").map((id) => getCachedData<Lauf>(laufSchluessel(id)))).then((laeufe) => {
      if (!abgebrochen) setLauf(laeufe.find((l) => giltNoch(l)) ?? null);
    });
    return () => {
      abgebrochen = true;
    };
  }, [hundeIds]);
  const startenId = lauf?.dogId ?? startenVorgabe?.dogId;
  const trainingstag = startenVorgabe?.trainingstag;
  const rest = trainingstag ? tageBis(trainingstag) : null;
  const name = hunde.find((h) => h.id === startenId)?.name ?? "";
  const starten = startenId && (
    <Zeile
      icon={Play}
      titel={lauf ? (lauf.ende ? t("Training abschließen") : t("Training fortsetzen")) : t("Training starten")}
      beschreibung={
        lauf
          ? lauf.ende
            ? t("Euer Training mit {name} ist noch nicht eingetragen", { name })
            : t("Euer Training mit {name} läuft noch", { name })
          : rest === 0
            ? t("Heute ist Trainingstag mit {name}. Zehn Minuten reichen.", { name })
            : trainingstag
              ? t("Nächster Trainingstag mit {name}: {tag}", { name, tag: rest === 1 ? t("morgen") : tagKurz(trainingstag, sprache) })
              : t("Dogity sucht passende Übungen aus und führt euch durch")
      }
      href={`/dogs/${startenId}/training?from=/dashboard`}
    />
  );

  if (hunde.length > 1) {
    return (
      <Card size="sm">
        {/* divide-y zieht die Linie UNTER jede Zeile außer der letzten (Tailwind 4): Der
            Abstand gehört deshalb oben UND unten an jede Zeile. Knapp, weil die
            Knöpfe selbst schon 44 px hoch sind. */}
        <CardContent className="flex flex-col gap-2">
          {starten && <div className="border-b pb-3">{starten}</div>}
          <p className="text-sm font-semibold">{t("Eintragen")}</p>
          <ul className="flex flex-col divide-y">
            {hunde.map((hund) => {
              const art = spurArtJeHund[hund.id] ?? "faehrte";
              return (
                <li key={hund.id} className="flex min-w-0 items-center gap-1 py-1 first:pt-0 last:pb-0">
                  <DogAvatar dogId={hund.id} hasImage={hund.hasImage} name={hund.name} className="size-8" iconClassName="size-4" />
                  <span className="min-w-0 flex-1 truncate font-medium">{hund.name}</span>
                  <KompaktKnopf
                    icon={NotebookPen}
                    text={t("Training")}
                    name={t("Training für {name} eintragen", { name: hund.name })}
                    onClick={() => onEintragen(hund.id)}
                  />
                  {faehrtenHundeIds.includes(hund.id) && (
                    <KompaktKnopf
                      icon={Route}
                      text={art === "trail" ? t("Trail") : art === "schweiss" ? t("Schweißfährte") : t("Fährte")}
                      name={
                        art === "trail"
                          ? t("Trail mit {name} legen", { name: hund.name })
                          : art === "schweiss"
                            ? t("Schweißfährte mit {name} legen", { name: hund.name })
                            : t("Fährte mit {name} legen", { name: hund.name })
                      }
                      onClick={() => onFaehrte(hund.id)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    );
  }

  const faehrtenHunde = hunde.filter((h) => faehrtenHundeIds.includes(h.id));
  const art = (faehrtenHunde.length > 0 && spurArtJeHund[faehrtenHunde[0].id]) || "faehrte";

  return (
    <Card size="sm">
      <CardContent className="flex flex-col divide-y">
        {starten}
        <Zeile
          icon={NotebookPen}
          titel={t("Training eintragen")}
          beschreibung={hunde.length === 1 ? t("Einheit für {name} eintragen", { name: hunde[0].name }) : null}
          onWaehle={() => onEintragen(hunde[0].id)}
        />
        {faehrtenHunde.length > 0 && (
          <Zeile
            icon={Route}
            titel={art === "trail" ? t("Trail legen") : art === "schweiss" ? t("Schweißfährte legen") : t("Fährte legen")}
            beschreibung={
              art === "trail"
                ? t("Trail mit {name} legen", { name: faehrtenHunde[0].name })
                : art === "schweiss"
                  ? t("Schweißfährte mit {name} legen", { name: faehrtenHunde[0].name })
                  : t("Fährte mit {name} legen", { name: faehrtenHunde[0].name })
            }
            onWaehle={() => onFaehrte(faehrtenHunde[0].id)}
          />
        )}
      </CardContent>
    </Card>
  );
}

/** Gleicher Abstand über und unter der Trennlinie zwischen den Zeilen. */
const ABSTAND = "py-3 first:pt-0 last:pb-0";

function KompaktKnopf({ icon: Icon, text, name, onClick }: { icon: LucideIcon; text: string; name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={name}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-primary-text transition-colors hover:bg-muted active:bg-muted"
    >
      <Icon className="size-4" aria-hidden />
      {text}
    </button>
  );
}

/** Eine ganze Zeile als Knopf - für genau einen Hund. Ohne Rundung: Die Trennlinie von divide-y sitzt am Knopf selbst und bog sich sonst an den Enden hoch. */
function Zeile({
  icon: Icon,
  titel,
  beschreibung,
  href,
  onWaehle,
}: {
  icon: LucideIcon;
  titel: string;
  beschreibung: string | null;
  /** Eine eigene Seite; sonst öffnet `onWaehle` ein Fenster. */
  href?: string;
  onWaehle?: () => void;
}) {
  const klasse = `group flex min-h-11 w-full min-w-0 items-center gap-3 text-left transition-transform duration-150 active:scale-[0.98] active:duration-75 ${ABSTAND}`;
  // Alle Symbole in derselben Farbe: verschiedene Akzentfarben nebeneinander
  // lasen sich wie Zustände, es sind aber gleichrangige Wege.
  const inhalt = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-text ring-1 ring-primary/20">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{titel}</span>
        {beschreibung && <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{beschreibung}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
    </>
  );
  return href ? (
    <Link href={href} className={klasse}>
      {inhalt}
    </Link>
  ) : (
    <button type="button" onClick={onWaehle} aria-haspopup="dialog" className={klasse}>
      {inhalt}
    </button>
  );
}
