"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Megaphone, PenLine, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import type { Mitteilung, MitteilungsZiele } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/ui/section-heading";

/** So viele Mitteilungen zeigt "Neuigkeiten" auf der Vereinsseite. */
const ANZAHL = 3;

/** "Verein · Name · 12.03." bzw. "Gruppe X · Name · 12.03." - wer an wen, wann. */
export function mitteilungsZeile(t: (s: string, v?: Record<string, string | number>) => string, ort: string, m: Mitteilung, verein: string): string {
  const an = m.groupName ? t("Gruppe {name}", { name: m.groupName }) : verein;
  const datum = new Date(m.createdAt).toLocaleDateString(ort, { day: "2-digit", month: "2-digit", year: "numeric" });
  return [an, m.authorName, datum].filter(Boolean).join(" · ");
}

/** Kleine Kennzeichnung "Wichtig" - mit Symbol und Wort, nicht nur in Farbe. */
export function WichtigKennzeichen() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-warnung-text">
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      {t("Wichtig")}
    </span>
  );
}

/**
 * "Neuigkeiten" der Vereinsseite: die neuesten Mitteilungen, Text auf drei Zeilen gekürzt. Ohne Mitteilungen
 * erscheint der Abschnitt nur für Schreibberechtigte (mit kurzem Hinweis), sonst gar nicht.
 */
export function Neuigkeiten({ clubId, vereinsname, onGeladen }: { clubId: string; vereinsname: string; onGeladen?: (clubId: string) => void }) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const [geladen, setGeladen] = useState<{ clubId: string; liste: Mitteilung[]; ziele: MitteilungsZiele | null } | null>(null);

  useEffect(() => {
    let aktuell = true;
    Promise.all([
      api.get<Mitteilung[]>(`/api/clubs/${clubId}/announcements`).catch(() => [] as Mitteilung[]),
      api.get<MitteilungsZiele>(`/api/clubs/${clubId}/announcements/targets`).catch(() => null),
    ]).then(([liste, ziele]) => {
      if (!aktuell) return;
      setGeladen({ clubId, liste: liste.slice(0, ANZAHL), ziele });
      onGeladen?.(clubId);
    });
    return () => {
      aktuell = false;
    };
  }, [clubId, onGeladen]);

  // Beim Vereinswechsel nichts vom vorigen Verein zeigen, bis der neue Stand da ist.
  if (geladen?.clubId !== clubId) return null;
  const { liste, ziele } = geladen;
  const darfSchreiben = !!ziele && (ziele.canWriteClub || ziele.groups.length > 0);
  if (liste.length === 0 && !darfSchreiben) return null;

  return (
    <section className="flex flex-col gap-3">
      <SectionHeading icon={Megaphone} title={t("Neuigkeiten")} />
      {liste.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Noch keine Mitteilungen. Schreib die erste an den Verein oder eine Gruppe.")}</p>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {liste.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-col gap-1 px-4 py-3">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-medium [overflow-wrap:anywhere]">{m.title}</span>
                  {m.isImportant && <WichtigKennzeichen />}
                </span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{mitteilungsZeile(t, ort, m, vereinsname)}</span>
                <p className={cn("line-clamp-3 whitespace-pre-line text-sm [overflow-wrap:anywhere]")}>{m.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        <Link href={`/verein/mitteilungen?verein=${clubId}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary-text">
          {t("Alle Neuigkeiten")}
        </Link>
        {darfSchreiben && (
          <Link href={`/verein/mitteilungen?verein=${clubId}&neu=1`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-text">
            <PenLine className="size-4" aria-hidden />
            {t("Mitteilung schreiben")}
          </Link>
        )}
      </div>
    </section>
  );
}
