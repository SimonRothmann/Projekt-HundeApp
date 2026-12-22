"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { PaketStatus, paketText, type VereinspaketKurz } from "@/lib/vereinspaket";

/**
 * Ein Satz für die Verwaltung des Vereins: "Vereinspaket: Test bis ...". Nur lesend, ohne Preis und Kaufen-Knopf;
 * gibt es keinen Paketstand (oder schlägt die Abfrage fehl), steht hier nichts.
 */
export function VereinspaketHinweis({ clubId }: { clubId: string }) {
  const t = useT();
  const sprache = useSprache();
  const [paket, setPaket] = useState<VereinspaketKurz | null>(null);

  useEffect(() => {
    let aktuell = true;
    api
      .get<VereinspaketKurz>(`/api/clubs/${clubId}/paket`)
      .then((p) => aktuell && setPaket(p))
      .catch(() => undefined);
    return () => {
      aktuell = false;
    };
  }, [clubId]);

  if (!paket || paket.status === PaketStatus.Keins) return null;
  return (
    <p className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      {t("Vereinspaket: {stand}", { stand: paketText(t, paket, sprache) })}
    </p>
  );
}
