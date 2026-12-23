"use client";

import Link from "next/link";
import { Headphones } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { auswahlRahmen } from "@/components/ui/chip";
import { TeilenKnopf } from "@/components/laufschema/teilen-knopf";
import { useT } from "@/lib/i18n";
import { PRUEFUNGSTAGE } from "@/lib/pruefungstag";
import { cn } from "@/lib/utils";

const LISTE = "divide-y divide-border overflow-hidden rounded-xl bg-card text-sm shadow-sm ring-1 ring-foreground/10";

/** Der Prüfungstag einer Prüfung (docs/LAUFSCHEMA.md): öffentlich unter /pruefungstag, in der App unter /lernen/pruefungstag. */
export function PruefungstagSeite({ art, inApp = false }: { art: string; inApp?: boolean }) {
  const t = useT();
  const tag = PRUEFUNGSTAGE.find((p) => p.art === art);
  if (!tag) return null;
  const titel = t("Prüfungstag {pruefung}", { pruefung: tag.titel });
  const basis = inApp ? "/lernen" : "";

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-balance">{titel}</h1>
          <TeilenKnopf titel={titel} text={t("{titel}: was mitkommt, wie der Tag abläuft und was ein Fehler kostet.", { titel })} pfad={`/pruefungstag/${art}`} />
        </div>
        <p className="text-sm text-muted-foreground">{t("Was mitkommt, wie der Tag abläuft und was ein Fehler wirklich kostet.")}</p>
        <nav aria-label={t("Prüfungen")} className="flex flex-wrap gap-2">
          {PRUEFUNGSTAGE.map((p) => (
            <Link
              key={p.art}
              href={`${basis}/pruefungstag/${p.art}`}
              replace
              scroll={false}
              aria-current={p.art === art ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors", auswahlRahmen(p.art === art), p.art === art && "text-primary-text")}
            >
              {p.titel}
            </Link>
          ))}
        </nav>
      </div>

      <section className="flex flex-col gap-1 rounded-xl border border-erfolg/40 bg-erfolg/10 p-4">
        <h2 className="font-semibold text-erfolg-text">{t("Es muss nicht alles klappen")}</h2>
        <p className="text-sm">{t(tag.luft)}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Einpacken")}</h2>
        <ul className={LISTE}>
          {tag.einpacken.map((text) => (
            <li key={text} className="px-4 py-3">{t(text)}</li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("So läuft der Tag ab")}</h2>
        <ol className={LISTE}>
          {tag.ablauf.map((text, i) => (
            <li key={text} className="flex gap-3 px-4 py-3">
              <span className="w-4 shrink-0 font-semibold tabular-nums text-primary-text" aria-hidden>{i + 1}</span>
              <span className="min-w-0">{t(text)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Was ein Fehler kostet")}</h2>
        <dl className={LISTE}>
          {tag.fehler.map(({ was, folge }) => (
            <div key={was} className="px-4 py-3">
              <dt className="font-semibold">{t(was)}</dt>
              <dd className="text-muted-foreground">{t(folge)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Loben")}</h2>
        <p className="text-sm">{t(tag.loben)}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Gegen das Lampenfieber")}</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>{t("Lauf das Schema in der Woche davor ohne Hund, bis du nicht mehr überlegen musst.")}</li>
          <li>{t("Übt einmal wie in der Prüfung: ohne Futter und Spielzeug, mit einem zweiten Team, am besten auf einem fremden Platz.")}</li>
          <li>{t("Geht etwas schief, geh weiter, als wäre nichts. Die nächste Übung beginnt wieder mit voller Punktzahl.")}</li>
        </ul>
        <Link href={`${basis}/laufschema${art === "bh" ? "/bh" : ""}`} className={cn(buttonVariants({ variant: "outline" }), "min-h-11 self-start")}>
          <Headphones className="size-4" />
          {t("Laufschema anhören")}
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("Gut zu wissen")}</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {tag.gutZuWissen.map((text) => (
            <li key={text}>{t(text)}</li>
          ))}
        </ul>
      </section>

      {!inApp && (
        <div className="flex flex-col gap-2 rounded-lg border border-surface-border bg-surface p-4">
          <p className="font-semibold">{t("Dein Prüfungstag steht schon?")}</p>
          <p className="text-sm text-muted-foreground">{t("Dogity rechnet von dort zurück und sagt dir jede Woche, was dran ist. Kostenlos.")}</p>
          <Link href="/register" className={cn(buttonVariants(), "min-h-11 self-start")}>
            {t("Kostenlos starten")}
          </Link>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        {t("Stand: FCI-Prüfungsordnung 2025, in eigenen Worten. Verband und Verein können Einzelnes ergänzen. Es gilt, was Prüfungsleitung und Richter:in sagen.")}
      </p>
    </div>
  );
}
