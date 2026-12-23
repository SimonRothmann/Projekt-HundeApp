"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { FREIE_UEBUNGEN, LAUFPROGRAMME } from "@/lib/laufschema";
import { useT } from "@/lib/i18n";

/** Titel einer Laufschema-Seite; `zurueck` nur öffentlich - in der App führt der Zurück-Knopf der Kopfleiste. */
export function LaufschemaKopf({ slug, zurueck }: { slug: string; zurueck?: string }) {
  const t = useT();
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);
  const eintrag = programm ?? FREIE_UEBUNGEN.find((f) => f.slug === slug);
  if (!eintrag) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {zurueck && (
        <Link href={zurueck} className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" />
          {t("Alle Laufschemata")}
        </Link>
      )}
      <h1 className="text-2xl font-semibold tracking-tight text-balance">{programm ? t("Laufschema {pruefung}", { pruefung: programm.titel }) : t(eintrag.titel)}</h1>
      <p className="text-sm text-muted-foreground">{t(eintrag.beschreibung)}</p>
    </div>
  );
}
