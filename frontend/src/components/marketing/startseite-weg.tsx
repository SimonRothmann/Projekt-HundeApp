"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AudioLines, Target, TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Der Kern von Dogity in drei Schritten: Plan bis zum Prüfungstag, geführtes Training, Laufschema mit Ansage. Die
 * Ausschnitte sind nachgebaut statt Bildschirmfotos: Sie folgen Sprache und Darstellung und bleiben scharf. Sie
 * zeigen nur, was die App wirklich so anzeigt.
 */
export function StartseiteWeg() {
  const t = useT();
  return (
    <section className="border-t border-border/60 py-12">
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("So kommt ihr zum Prüfungstag")}</h2>
      <ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-6">
        <Schritt
          nummer={1}
          titel={t("Dein Termin wird zum Plan")}
          text={t("Wähle Prüfung und Datum. Daraus entsteht ein Wochenplan, der schwache Übungen öfter einplant. Die Prüfungsreife zeigt dir, was schon sicher sitzt und was noch wackelt.")}
        >
          <p className="flex min-w-0 items-center gap-2 font-semibold">
            <Target className="size-4 shrink-0 text-primary-text" />
            <span className="min-w-0">
              BH/VT <span className="font-normal text-muted-foreground">· {t("noch {n} Tage", { n: 62 })}</span>
            </span>
          </p>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{t("Woche {woche} · {erledigt}/{geplant}", { woche: 3, erledigt: 2, geplant: 4 })}</span>
            <span className="flex flex-1 gap-1">
              {[true, true, false, false].map((voll, i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full", voll ? "bg-primary" : "bg-primary/20")} />
              ))}
            </span>
          </div>
          <p className="flex items-center gap-2 rounded-md border border-warnung/40 bg-warnung/10 px-3 py-2 font-medium text-warnung-text">
            <TriangleAlert className="size-4 shrink-0" />
            {t("Prüfungsreife: {ampel}", { ampel: t("gelb") })} · {t("{n} wackelig", { n: 2 })}
          </p>
        </Schritt>

        <Schritt
          nummer={2}
          titel={t("Du weißt, was heute dran ist")}
          text={t("Tippe auf „Training starten“. Dogity stellt für 10 bis 30 Minuten die passenden Übungen zusammen, führt euch durch und hilft, wenn etwas hakt. Der Eintrag ist danach fertig.")}
        >
          {[
            [t("Fußarbeit"), t("Letztes Mal mäßig")],
            [t("Ablegen unter Ablenkung"), t("Diese Woche {erledigt} von {ziel}", { erledigt: 1, ziel: 2 })],
            [t("Sitzübung"), t("Zum Schluss etwas, das sitzt")],
          ].map(([name, grund], i) => (
            <div key={name} className="flex min-w-0 items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-medium text-primary-text">{i + 1}</span>
              <span className="min-w-0">
                <span className="block font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground">{grund}</span>
              </span>
            </div>
          ))}
        </Schritt>

        <Schritt
          nummer={3}
          titel={t("Eine Stimme sagt das Laufschema an")}
          text={t("Handy in die Tasche und loslaufen: Dogity sagt jede Wendung und jeden Tempowechsel an. Oder du hörst nur die Richter:in, wie in der Prüfung. Für BH/VT, IBGH 1–3 und IGP 1–3.")}
          darunter={
            <Link href="/laufschema/bh" className={cn(buttonVariants({ variant: "outline" }), "h-11 self-start px-4")}>
              <AudioLines className="size-4" aria-hidden />
              {t("Gleich anhören, ohne Konto")}
            </Link>
          }
        >
          <svg viewBox="0 0 100 26" className="w-full" fill="none" strokeLinecap="round" strokeWidth={1.6}>
            <path d="M8 6H46" className="stroke-primary/45" />
            <path d="M46 6H66" className="stroke-primary" strokeDasharray="0.1 3.2" />
            <path d="M66 6H88a7 7 0 0 1 0 14H20" className="stroke-muted-foreground/45" />
            <circle cx={58} cy={6} r={3} className="fill-primary stroke-card" strokeWidth={1.2} />
          </svg>
          <div>
            <p className="font-medium text-primary-text">{t("Leinenführigkeit")}</p>
            <p className="text-base font-semibold">{t("Laufschritt")}</p>
          </div>
        </Schritt>
      </ol>
    </section>
  );
}

function Schritt({ nummer, titel, text, darunter, children }: { nummer: number; titel: string; text: string; darunter?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-4">
      {/* Nur Anschauung: Der Text daneben sagt dasselbe. */}
      <Card aria-hidden className="md:min-h-44">
        <CardContent className="my-auto flex flex-col gap-3">{children}</CardContent>
      </Card>
      <div className="min-w-0">
        <h3 className="font-semibold">
          <span className="text-primary-text">{nummer}.</span> {titel}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
      {darunter}
    </li>
  );
}
