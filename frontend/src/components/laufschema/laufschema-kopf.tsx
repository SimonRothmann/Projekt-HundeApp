"use client";

import Link from "next/link";
import { ChevronLeft, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FREIE_UEBUNGEN, LAUFPROGRAMME } from "@/lib/laufschema";
import { useT } from "@/lib/i18n";
import { kopiereText, teileLink } from "@/lib/zwischenablage";

/** Titel einer Laufschema-Seite; `zurueck` nur öffentlich - in der App führt der Zurück-Knopf der Kopfleiste. */
export function LaufschemaKopf({ slug, zurueck }: { slug: string; zurueck?: string }) {
  const t = useT();
  const programm = LAUFPROGRAMME.find((p) => p.slug === slug);
  const eintrag = programm ?? FREIE_UEBUNGEN.find((f) => f.slug === slug);
  if (!eintrag) return null;
  const titel = programm ? t("Laufschema {pruefung}", { pruefung: programm.titel }) : t(eintrag.titel);

  // Immer die öffentliche Adresse: Sie geht ohne Konto, Angemeldete landen von dort in der App.
  async function teilen() {
    const url = `${window.location.origin}/laufschema/${slug}`;
    const text = t("{titel} mit Ansage zum Anhören, kostenlos und ohne Konto:", { titel });
    if ((await teileLink({ title: titel, text, url })) !== "nichtVerfuegbar") return;
    if (await kopiereText(url)) toast.success(t("Link kopiert."));
    else toast.error(t("Link konnte nicht kopiert werden."));
  }

  return (
    <div className="flex flex-col gap-1.5">
      {zurueck && (
        <Link href={zurueck} className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" />
          {t("Alle Laufschemata")}
        </Link>
      )}
      <div className="flex items-start justify-between gap-2">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-balance">{titel}</h1>
        <Button type="button" variant="ghost" size="icon" className="-my-1.5 size-11 shrink-0 text-primary-text" aria-label={t("An die Trainingsgruppe schicken")} onClick={() => void teilen()}>
          <Share2 className="size-5" />
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t(eintrag.beschreibung)}</p>
    </div>
  );
}
