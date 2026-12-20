"use client";

import { UserPlus } from "lucide-react";
import { useSprache, useT } from "@/lib/i18n";
import { tagAlsDatum } from "@/lib/kalendertag";
import { ortsformat } from "@/lib/ortsformat";
import type { AdminCohort } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Neue Konten je Anmeldemonat: Kommen sie nach dem ersten Tag wieder? */
export function NutzungKohortenSection({ cohorts }: { cohorts: AdminCohort[] }) {
  const t = useT();
  const sprache = useSprache();
  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <UserPlus className="size-5 shrink-0" />
          {t("Neue Konten je Monat")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("Konten nach Anmeldemonat: Kommen sie nach dem ersten Tag wieder? Regelmäßig heißt: in den letzten 30 Tagen an mindestens 2 Tagen etwas angelegt.")}
        </p>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-4">
          {[...cohorts].reverse().map((kohorte) => (
            <li key={kohorte.month} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 font-medium">
                  {tagAlsDatum(kohorte.month).toLocaleDateString(ortsformat(sprache), { month: "long", year: "numeric" })}
                </span>
                {kohorte.accounts === 0 ? (
                  <span className="shrink-0 text-muted-foreground">{t("keine neuen Konten")}</span>
                ) : (
                  <span className="shrink-0 tabular-nums">{t("Neue Konten: {n}", { n: kohorte.accounts })}</span>
                )}
              </div>
              {kohorte.accounts > 0 && (
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                  <Wert label={t("nie etwas angelegt")} wert={kohorte.neverCreated} />
                  <Wert label={t("nur an einem Tag")} wert={kohorte.oneDayOnly} />
                  <Wert label={t("kam wieder")} wert={kohorte.cameBack} />
                  <Wert label={t("davon jetzt regelmäßig")} wert={kohorte.regularLast30Days} />
                </dl>
              )}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function Wert({ label, wert }: { label: string; wert: number }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{wert}</dd>
    </div>
  );
}
