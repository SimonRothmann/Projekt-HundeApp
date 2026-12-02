"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { MAX_SOLL_STUNDEN, pruefeSoll, sollAusEingabe } from "@/lib/arbeitseinsaetze";
import { useT } from "@/lib/i18n";
import type { ArbeitseinsatzAuswertung } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * "Soll je Mitglied und Jahr" (Verwaltung, Vorschau Vereinsleben): freiwillig, leer = kein Soll. Es steuert nur,
 * was Mitglieder bei "Meine Arbeitseinsätze" und die Verwaltung in der Auswertung sehen - gezählt wird weiter nur,
 * was abgehakt ist. Den gespeicherten Wert liefert die Jahresauswertung mit.
 */
export function SollEinstellung({ clubId, onGeaendert }: { clubId: string; onGeaendert: () => void }) {
  const t = useT();
  const [gespeichert, setGespeichert] = useState<number | null | undefined>(undefined);
  const [eingabe, setEingabe] = useState("");
  const [speichert, setSpeichert] = useState(false);

  useEffect(() => {
    let aktuell = true;
    api
      .get<ArbeitseinsatzAuswertung>(`/api/clubs/${clubId}/work-events/summary`)
      .then((a) => {
        if (!aktuell) return;
        setGespeichert(a.targetHours ?? null);
        setEingabe(a.targetHours == null ? "" : String(a.targetHours));
      })
      .catch(() => {
        // still: Ohne den Wert bleibt die Einstellung weg, die Seite ist auch so vollständig.
      });
    return () => {
      aktuell = false;
    };
  }, [clubId]);

  if (gespeichert === undefined) return null;

  const fehler = pruefeSoll(t, eingabe);
  const neu = eingabe.trim() ? sollAusEingabe(eingabe) : null;
  const geaendert = neu !== gespeichert;

  async function speichern(e: FormEvent) {
    e.preventDefault();
    if (fehler || !geaendert) return;
    setSpeichert(true);
    try {
      await api.put(`/api/clubs/${clubId}/work-events/target`, { hours: neu });
      setGespeichert(neu);
      toast.success(neu === null ? t("Soll entfernt.") : t("Soll gespeichert."));
      onGeaendert();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das Soll konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <form onSubmit={speichern} className="flex min-w-0 flex-col gap-2 border-t pt-4">
      <Label htmlFor="arbeit-soll">{t("Soll je Mitglied und Jahr (Stunden)")}</Label>
      <div className="flex min-w-0 items-center gap-2">
        <Input
          id="arbeit-soll"
          inputMode="numeric"
          value={eingabe}
          maxLength={String(MAX_SOLL_STUNDEN).length}
          placeholder={t("kein Soll")}
          aria-invalid={fehler !== null}
          onChange={(e) => setEingabe(e.target.value)}
          className="min-w-0 max-w-32"
        />
        <Button type="submit" variant="outline" disabled={speichert || fehler !== null || !geaendert} className="coarse:min-h-11">
          {speichert ? t("Speichert…") : t("Speichern")}
        </Button>
      </div>
      {fehler && <p className="text-xs text-destructive">{fehler}</p>}
      <p className="text-xs text-muted-foreground">
        {t("Freiwillig: Leer lassen, wenn dein Verein kein Soll hat. Mitglieder sehen ihren Stand; gezählt wird nur, was du abhakst.")}
      </p>
    </form>
  );
}
