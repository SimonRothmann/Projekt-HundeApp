"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { vorauswahl } from "@/lib/gruppen-anwesenheit";
import { useT } from "@/lib/i18n";
import type { GroupTrainingSession, TerminAnwesenheit } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * Anwesenheit zu einem Gruppentermin: die Trainer:in hakt ab, wer da war (Vereinsleben). Die Mitglieder
 * bekommen daraus einen Vorschlag für ihr Tagebuch - ob sie ihn übernehmen, sieht hier niemand.
 */
export function AnwesenheitSheet({
  termin,
  open,
  onOpenChange,
  onSaved,
}: {
  termin: GroupTrainingSession;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Mit der Anzahl der Anwesenden nach dem Speichern. */
  onSaved: (anzahl: number) => void;
}) {
  const t = useT();
  const [liste, setListe] = useState<TerminAnwesenheit | null>(null);
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(new Set());
  const [ladefehler, setLadefehler] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let abgebrochen = false;
    // Beim Öffnen frisch laden: Der Stand der letzten Öffnung darf nicht aufblitzen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListe(null);
    setLadefehler(false);
    api
      .get<TerminAnwesenheit>(`/api/group-training/sessions/${termin.id}/attendance`)
      .then((daten) => {
        if (abgebrochen) return;
        setListe(daten);
        setGewaehlt(vorauswahl(daten));
      })
      .catch(() => {
        if (!abgebrochen) setLadefehler(true);
      });
    return () => {
      abgebrochen = true;
    };
  }, [open, termin.id]);

  function umschalten(userId: string) {
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      if (!neu.delete(userId)) neu.add(userId);
      return neu;
    });
  }

  async function speichern() {
    setSaving(true);
    try {
      const antwort = await api.put<TerminAnwesenheit>(`/api/group-training/sessions/${termin.id}/attendance`, {
        userIds: [...gewaehlt],
      });
      toast.success(t("Anwesenheit gespeichert."));
      onSaved(antwort.members.filter((m) => m.present).length);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das hat nicht geklappt."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[92dvh] gap-0 overflow-hidden rounded-t-xl p-0">
        <SheetHeader className="shrink-0 p-4 pb-2">
          <SheetTitle className="text-lg [overflow-wrap:anywhere]">{t("Anwesenheit")} · {termin.groupName}</SheetTitle>
          <SheetDescription>
            {t("Wer war dabei? Die Mitglieder können das Training danach in ihr Tagebuch übernehmen.")}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
          {ladefehler ? (
            <p className="py-4 text-sm text-muted-foreground">{t("Das hat nicht geklappt.")}</p>
          ) : liste === null ? (
            <div aria-busy="true">
              <span className="sr-only">{t("Lädt…")}</span>
              <div className="h-24 rounded-xl bg-card motion-safe:animate-pulse" />
            </div>
          ) : liste.members.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">{t("Die Gruppe hat noch keine aktiven Mitglieder.")}</p>
          ) : (
            <ul className="flex flex-col">
              {liste.members.map((m) => {
                const name = `${m.firstName} ${m.lastName}`.trim() || "?";
                return (
                  <li key={m.userId} className="border-b last:border-b-0">
                    <label className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 py-2">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-primary"
                        checked={gewaehlt.has(m.userId)}
                        onChange={() => umschalten(m.userId)}
                      />
                      <span className="min-w-0 flex-1 text-base [overflow-wrap:anywhere]">{name}</span>
                      {m.attending !== null && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {m.attending ? t("Hat zugesagt") : t("Hat abgesagt")}
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t bg-popover p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <Button type="button" disabled={saving || liste === null} onClick={speichern}>
            {saving ? t("Speichert…") : t("Speichern")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("Abbrechen")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
