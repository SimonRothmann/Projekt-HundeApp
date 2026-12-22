"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

/**
 * Ein Abruf ist gescheitert: Das ist weder "nichts da" noch "lädt noch". Sagt, was fehlt, und bietet einen neuen
 * Versuch an - ohne `onNochmal` wird die Seite neu geladen. Ohne eigenen Kasten: Wo einer nötig ist, hat ihn die Seite.
 */
export function Ladefehler({ text, onNochmal }: { text: string; onNochmal?: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 text-sm break-words text-muted-foreground">{text}</p>
      <Button type="button" variant="ghost" size="sm" className="coarse:min-h-11" onClick={onNochmal ?? (() => window.location.reload())}>
        {t("Erneut versuchen")}
      </Button>
    </div>
  );
}
