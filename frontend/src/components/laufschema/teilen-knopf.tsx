"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { kopiereText, teileLink } from "@/lib/zwischenablage";

/** Teilen-Symbol neben einem Titel. `pfad` ist die öffentliche Adresse: Sie geht ohne Konto, Angemeldete landen von dort in der App. */
export function TeilenKnopf({ titel, text, pfad }: { titel: string; text: string; pfad: string }) {
  const t = useT();

  async function teilen() {
    const url = `${window.location.origin}${pfad}`;
    if ((await teileLink({ title: titel, text, url })) !== "nichtVerfuegbar") return;
    if (await kopiereText(url)) toast.success(t("Link kopiert."));
    else toast.error(t("Link konnte nicht kopiert werden."));
  }

  return (
    <Button type="button" variant="ghost" size="icon" className="-my-1.5 size-11 shrink-0 text-primary-text" aria-label={t("An die Trainingsgruppe schicken")} onClick={() => void teilen()}>
      <Share2 className="size-5" />
    </Button>
  );
}
