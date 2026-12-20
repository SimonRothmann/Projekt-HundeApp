"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT, useSprache } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { useSystemFeatures } from "@/lib/system-features";
import type { GroupPlan } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Gruppenplan (Vorschau Vereinsleben): die letzten und nächsten Wochen der Gruppe, die Schwerpunkte der
 * letzten vier Wochen und was lange nicht dran war. Nur lesen - bearbeitet wird in der Terminplanung.
 */
export default function GruppenplanPage() {
  const t = useT();
  const ort = ortsformat(useSprache());
  const { groupId } = useParams<{ groupId: string }>();
  const features = useSystemFeatures();
  const [plan, setPlan] = useState<GroupPlan | null>(null);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    if (features?.vorschauVereinsleben !== true) return;
    api
      .get<GroupPlan>(`/api/group-training/schedule/groups/${groupId}/plan`)
      .then(setPlan)
      .catch(() => setFehler(true));
  }, [groupId, features?.vorschauVereinsleben]);

  const tag = (iso: string) => new Date(iso).toLocaleDateString(ort, { weekday: "short", day: "2-digit", month: "2-digit" });
  const uhr = (iso: string) => new Date(iso).toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" });
  const datum = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(ort, { day: "2-digit", month: "2-digit", year: "numeric" });

  if (features !== null && !features.vorschauVereinsleben) return <p className="text-muted-foreground">{t("Gruppe nicht gefunden.")}</p>;
  if (fehler) return <p className="min-w-0 break-words text-muted-foreground">{t("Der Gruppenplan konnte nicht geladen werden.")}</p>;
  if (plan === null) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-12 w-2/3 rounded-xl bg-card motion-safe:animate-pulse" />
        <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 motion-safe:animate-einblenden">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{t("Gruppenplan")}</h1>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{plan.groupName}</p>
      </div>

      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {plan.weeks.map((w) => (
            <li key={w.monday} className="flex flex-col gap-1 px-4 py-3">
              <p className="text-sm font-medium">
                {t("KW {n}", { n: w.isoWeek })}
                {w.current && <span className="text-primary-text"> · {t("diese Woche")}</span>}
              </p>
              {w.sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("Kein Termin")}</p>
              ) : (
                w.sessions.map((s) => {
                  const abgesagt = s.status === 1;
                  return (
                    <div key={s.id} className="min-w-0 text-sm">
                      <span className={cn("font-medium", abgesagt && "text-muted-foreground line-through")}>{tag(s.startsAt)} · {uhr(s.startsAt)}</span>
                      {abgesagt && <span className="text-muted-foreground"> · {t("abgesagt")}</span>}
                      <p className={cn("[overflow-wrap:anywhere]", abgesagt ? "text-muted-foreground line-through" : "text-muted-foreground")}>
                        {s.items.length === 0 ? t("Noch kein Inhalt") : s.items.map((i) => (i.focus ? `${i.name} (${i.focus})` : i.name)).join(" · ")}
                      </p>
                    </div>
                  );
                })
              )}
            </li>
          ))}
        </ul>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{t("Schwerpunkte der letzten 4 Wochen")}</h2>
        {plan.focusCounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("In den letzten 4 Wochen wurde nichts mit Schwerpunkt geübt.")}</p>
        ) : (
          <Card><CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {plan.focusCounts.map((f) => (
                <li key={f.focus} className="flex justify-between gap-3"><span className="min-w-0 [overflow-wrap:anywhere]">{f.focus}</span><span className="shrink-0 text-muted-foreground">{f.count}×</span></li>
              ))}
            </ul>
          </CardContent></Card>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{t("Lange nicht dran")}</h2>
        {plan.longAgo.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Alle Bausteine der Bibliothek kamen in den letzten 6 Wochen vor.")}</p>
        ) : (
          <Card><CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {plan.longAgo.map((b) => (
                <li key={b.exerciseId} className="flex justify-between gap-3">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{b.title}{b.focus && <span className="text-muted-foreground"> · {b.focus}</span>}</span>
                  <span className="shrink-0 text-muted-foreground">{b.lastUsed ? datum(b.lastUsed) : t("noch nie")}</span>
                </li>
              ))}
            </ul>
          </CardContent></Card>
        )}
      </section>

      <Link href="/trainer/schedule" className="min-h-9 self-start py-1 text-sm text-primary-text underline-offset-4 hover:underline coarse:min-h-11">{t("Zur Terminplanung")}</Link>
    </div>
  );
}
