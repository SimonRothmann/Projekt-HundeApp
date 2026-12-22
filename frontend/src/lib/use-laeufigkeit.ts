import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { DogGender, DogPause } from "@/lib/types";
import { schaetzeLaeufigkeit, type Laeufigkeitsschaetzung } from "@/lib/laeufigkeit";

/**
 * Die Schätzung der nächsten Läufigkeit für Stellen, die die Pausen nicht selbst
 * laden. Geladen wird nur bei Hündinnen und erst mit `aktiv`; ein neuer `stand`
 * lädt nach. Ein Fehler bleibt still: Die Schätzung ist nur ein Zusatz.
 */
export function useLaeufigkeit(dogId: string, geschlecht: DogGender, aktiv = true, stand?: unknown): Laeufigkeitsschaetzung | null {
  // Mit der Hunde-Id: Beim Wechsel des Hundes darf der vorige nicht durchscheinen.
  const [geladen, setGeladen] = useState<{ dogId: string; pausen: DogPause[] } | null>(null);

  useEffect(() => {
    if (!aktiv || geschlecht !== 1) return;
    let abgebrochen = false;
    api
      .get<DogPause[]>(`/api/dogs/${dogId}/pausen`)
      .then((pausen) => {
        if (!abgebrochen) setGeladen({ dogId, pausen });
      })
      .catch(() => {
        if (!abgebrochen) setGeladen(null);
      });
    return () => {
      abgebrochen = true;
    };
  }, [dogId, geschlecht, aktiv, stand]);

  return geladen?.dogId === dogId ? schaetzeLaeufigkeit(geladen.pausen, geschlecht) : null;
}
