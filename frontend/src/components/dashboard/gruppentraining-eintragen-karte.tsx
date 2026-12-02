"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { BEWERTUNGEN, sammelWerte, type Bewertung } from "@/lib/eintragen";
import { vorgegebenerHund } from "@/lib/gruppen-anwesenheit";
import { useSprache, useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { ortsformat } from "@/lib/ortsformat";
import { useVorschauVereinsleben } from "@/lib/system-features";
import type { Dog, OffeneAnwesenheit } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

// Dieselben Texte wie "Wie lief es?" im Eintragen-Fenster.
const BEWERTUNG_TEXT: Record<Bewertung, string> = {
  maessig: uebersetzbar("Mäßig"),
  gut: uebersetzbar("Gut"),
  top: uebersetzbar("Top"),
};

function abonniereVerbindung(melde: () => void) {
  window.addEventListener("online", melde);
  window.addEventListener("offline", melde);
  return () => {
    window.removeEventListener("online", melde);
    window.removeEventListener("offline", melde);
  };
}

/**
 * "Gruppentraining eintragen" (Vereinsleben): Die Trainer:in hat dich als anwesend abgehakt, der Inhalt des
 * Termins wird mit EINEM Tipp auf "Wie lief's?" ein Training im Tagebuch. Nie automatisch - "Nicht übernehmen"
 * verwirft den Vorschlag. Ohne offenen Vorschlag (oder mit Schalter aus) erscheint nichts. Offline gesperrt:
 * Für diesen Weg gibt es keine Warteschlange.
 */
export function GruppentrainingEintragenKarte({ hunde, onChanged }: { hunde: Dog[]; onChanged: () => Promise<void> }) {
  const an = useVorschauVereinsleben();
  const [offene, setOffene] = useState<OffeneAnwesenheit[]>([]);

  useEffect(() => {
    if (!an) return;
    let abgebrochen = false;
    api
      .get<OffeneAnwesenheit[]>("/api/group-training/attendance/open")
      .then((liste) => {
        if (!abgebrochen) setOffene(liste);
      })
      .catch(() => {});
    return () => {
      abgebrochen = true;
    };
  }, [an]);

  if (!an || offene.length === 0) return null;
  const aktive = hunde.filter((h) => !h.archivedAt);
  return (
    <>
      {offene.map((o) => (
        <Vorschlag
          key={o.id}
          vorschlag={o}
          hunde={aktive}
          onErledigt={async () => {
            setOffene((alt) => alt.filter((x) => x.id !== o.id));
            await onChanged();
          }}
        />
      ))}
    </>
  );
}

function Vorschlag({
  vorschlag,
  hunde,
  onErledigt,
}: {
  vorschlag: OffeneAnwesenheit;
  hunde: Dog[];
  onErledigt: () => Promise<void>;
}) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const online = useSyncExternalStore(abonniereVerbindung, () => navigator.onLine, () => true);
  const [hundId, setHundId] = useState<string | null>(() => vorgegebenerHund(hunde));
  const [laeuft, setLaeuft] = useState(false);

  const beginn = new Date(vorschlag.startsAt);
  const datum = `${beginn.toLocaleDateString(ort, { weekday: "short", day: "2-digit", month: "2-digit" })} ${beginn.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })}`;
  const gesperrt = laeuft || !online;

  async function uebernehmen(stufe: Bewertung) {
    if (!hundId) return;
    setLaeuft(true);
    try {
      const { rating, success } = sammelWerte(stufe);
      await api.post(`/api/group-training/attendance/${vorschlag.id}/diary`, { dogId: hundId, rating, success });
      toast.success(t("Im Tagebuch eingetragen."));
      await onErledigt();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das hat nicht geklappt."));
      setLaeuft(false);
    }
  }

  async function verwerfen() {
    setLaeuft(true);
    try {
      await api.post(`/api/group-training/attendance/${vorschlag.id}/dismiss`);
      await onErledigt();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das hat nicht geklappt."));
      setLaeuft(false);
    }
  }

  return (
    <section
      aria-label={t("Gruppentraining eintragen")}
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-l-2 border-primary/25 border-l-primary bg-primary/6 p-3 dark:border-primary/35 dark:bg-primary/12"
    >
      <p className="flex min-w-0 items-start gap-2 text-sm font-medium">
        <Users className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t("Gruppentraining eintragen")}: {vorschlag.groupName} · {datum}
        </span>
      </p>
      {vorschlag.items.length > 0 && (
        <p className="truncate text-xs text-muted-foreground">{vorschlag.items.join(" · ")}</p>
      )}

      {hunde.length > 1 && (
        <div role="group" aria-label={t("Für welchen Hund?")} className="flex flex-wrap gap-2">
          {hunde.map((h) => (
            <Chip key={h.id} gewaehlt={hundId === h.id} haken kompakt onClick={() => setHundId(h.id)}>
              {h.name}
            </Chip>
          ))}
        </div>
      )}

      <p id={`wie-lief-${vorschlag.id}`} className="text-sm font-medium">
        {t("Wie lief's?")}
      </p>
      <div role="group" aria-labelledby={`wie-lief-${vorschlag.id}`} className="grid grid-cols-3 gap-2">
        {BEWERTUNGEN.map((stufe) => (
          <button
            key={stufe}
            type="button"
            disabled={gesperrt || !hundId}
            onClick={() => uebernehmen(stufe)}
            className={cn(
              "min-h-12 rounded-md border border-input px-2 text-base font-medium transition-colors",
              "hover:border-primary/50 hover:bg-accent/30 disabled:opacity-50",
            )}
          >
            {t(BEWERTUNG_TEXT[stufe])}
          </button>
        ))}
      </div>
      {!online && <p className="text-xs text-muted-foreground">{t("Zum Eintragen brauchst du eine Verbindung.")}</p>}

      <div>
        <Button type="button" size="sm" variant="ghost" className="coarse:min-h-11" disabled={gesperrt} onClick={verwerfen}>
          {t("Nicht übernehmen")}
        </Button>
      </div>
    </section>
  );
}
