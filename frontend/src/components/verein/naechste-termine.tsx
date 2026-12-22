"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { KalenderEintrag } from "@/lib/types";
import { SectionHeading } from "@/components/ui/section-heading";
import { KalenderListe } from "@/components/verein/kalender-liste";

/** So viele Einträge zeigt "Nächste Termine" auf der Vereinsseite. */
const ANZAHL = 3;

/**
 * "Nächste Termine" der Vereinsseite: die nächsten Einträge des Vereinskalenders (ohne abgesagte), mit
 * derselben Zeile wie im Kalender. Der Abschnitt fehlt, wenn nichts ansteht - der Link zum ganzen Kalender
 * steht immer, damit auch die Verwaltung ohne Termine einen ersten anlegen kann.
 */
export function NaechsteTermine({ clubId, onGeladen }: { clubId: string; onGeladen?: (clubId: string) => void }) {
  const t = useT();
  const [geladen, setGeladen] = useState<{ clubId: string; eintraege: KalenderEintrag[] } | null>(null);

  const laden = useCallback(() => {
    api
      .get<KalenderEintrag[]>(`/api/clubs/${clubId}/kalender`)
      .then((liste) => setGeladen({ clubId, eintraege: liste.filter((e) => !e.abgesagt).slice(0, ANZAHL) }))
      .catch(() => setGeladen({ clubId, eintraege: [] }))
      .then(() => onGeladen?.(clubId));
  }, [clubId, onGeladen]);

  useEffect(() => {
    laden();
  }, [laden]);

  // Beim Vereinswechsel nichts vom vorigen Verein zeigen, bis der neue Stand da ist.
  const eintraege = geladen?.clubId === clubId ? geladen.eintraege : [];

  return (
    <>
      {eintraege.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeading icon={CalendarDays} title={t("Nächste Termine")} />
          <KalenderListe
            clubId={clubId}
            eintraege={eintraege}
            onAktualisiert={(neu) =>
              setGeladen((alt) => alt && { ...alt, eintraege: alt.eintraege.map((e) => (e.art === neu.art && e.id === neu.id ? neu : e)) })
            }
            onNeuLaden={laden}
          />
        </section>
      )}
      <Link href={`/verein/kalender?verein=${clubId}`} className="inline-flex min-h-11 items-center self-start text-sm font-medium text-primary-text">
        {t("Ganzer Kalender")}
      </Link>
    </>
  );
}
