"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { TEXTLAENGE } from "@/lib/textlaengen";
import type { MitteilungsZiele } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useEingabeSchutz } from "@/components/ui/eingabe-schutz";

const textareaClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** Der Schlüssel der Auswahl "Ganzer Verein" (Gruppen-Ids sind Guids, es gibt keinen Zusammenstoß). */
const VEREIN = "verein";

/**
 * Mitteilung schreiben: an wen (ganzer Verein und/oder eine der Gruppen, in die man schreiben darf), Titel, Text
 * und - für Dringendes - der Haken, der die Mitteilung zusätzlich per E-Mail schickt. Gibt es nur ein Ziel,
 * steht es fest da, ohne Auswahl.
 */
export function MitteilungSheet({
  clubId,
  ziele,
  open,
  onOpenChange,
  onGesendet,
}: {
  clubId: string;
  ziele: MitteilungsZiele;
  open: boolean;
  onOpenChange: (offen: boolean) => void;
  onGesendet: () => void;
}) {
  const t = useT();
  const schutz = useEingabeSchutz(open, onOpenChange);
  return (
    <Sheet open={open} onOpenChange={schutz.onOpenChange}>
      <BottomSheetContent onChange={schutz.onEingabe}>
        <SheetHeader>
          <SheetTitle>{t("Mitteilung schreiben")}</SheetTitle>
          <SheetDescription>{t("Alle Empfänger:innen bekommen einen Hinweis in der App. Antworten gibt es nicht, und gesendet lässt sich nichts ändern - nur löschen.")}</SheetDescription>
        </SheetHeader>
        {/* Erst beim Öffnen aufgebaut: So startet das Formular jedes Mal leer. */}
        {open && <Formular clubId={clubId} ziele={ziele} onGesendet={onGesendet} />}
      </BottomSheetContent>
    </Sheet>
  );
}

function Formular({ clubId, ziele, onGesendet }: { clubId: string; ziele: MitteilungsZiele; onGesendet: () => void }) {
  const t = useT();
  const optionen = [
    ...(ziele.canWriteClub ? [{ id: VEREIN, name: t("Ganzer Verein") }] : []),
    ...ziele.groups.map((g) => ({ id: g.id, name: g.name })),
  ];
  const [ziel, setZiel] = useState(optionen[0]?.id ?? VEREIN);
  const [titel, setTitel] = useState("");
  const [text, setText] = useState("");
  const [wichtig, setWichtig] = useState(false);
  const [sendet, setSendet] = useState(false);

  const fehlt = !titel.trim() || !text.trim();

  async function senden(e: FormEvent) {
    e.preventDefault();
    if (fehlt || optionen.length === 0) return;
    setSendet(true);
    try {
      await api.post(`/api/clubs/${clubId}/announcements`, {
        groupId: ziel === VEREIN ? null : ziel,
        title: titel.trim(),
        body: text.trim(),
        isImportant: wichtig,
      });
      toast.success(t("Mitteilung gesendet."));
      onGesendet();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Mitteilung konnte nicht gesendet werden."));
    } finally {
      setSendet(false);
    }
  }

  return (
    <form onSubmit={senden} className="flex min-w-0 flex-col gap-4 p-4 pt-0">
      <div className="flex min-w-0 flex-col gap-2">
        <Label>{t("An")}</Label>
        {optionen.length === 1 ? (
          <p className="text-sm [overflow-wrap:anywhere]">{optionen[0].name}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {optionen.map((o) => (
              <Chip key={o.id} kompakt gewaehlt={o.id === ziel} onClick={() => setZiel(o.id)}>
                {o.name}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="mt-titel">{t("Titel")}</Label>
        <Input
          id="mt-titel"
          required
          value={titel}
          maxLength={TEXTLAENGE.mitteilungTitel}
          placeholder={t("z. B. Platz gesperrt")}
          onChange={(e) => setTitel(e.target.value)}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="mt-text">{t("Text")}</Label>
        <textarea
          id="mt-text"
          required
          rows={5}
          className={textareaClass}
          value={text}
          maxLength={TEXTLAENGE.mitteilungText}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="text-right text-xs text-muted-foreground">{t("{n} von {max} Zeichen", { n: text.length, max: TEXTLAENGE.mitteilungText })}</p>
      </div>
      <label className="flex min-h-9 items-center gap-2 text-sm coarse:min-h-11">
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={wichtig} onChange={(e) => setWichtig(e.target.checked)} />
        {t("Wichtig – auch per E-Mail senden")}
      </label>
      <Button type="submit" disabled={sendet || fehlt || optionen.length === 0} className="coarse:min-h-11">
        {sendet ? t("Sendet…") : t("Senden")}
      </Button>
    </form>
  );
}
