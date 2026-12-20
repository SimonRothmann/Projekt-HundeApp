"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useSprache, useT } from "@/lib/i18n";
import { nachMonaten } from "@/lib/kalender-eintraege";
import { ortsformat } from "@/lib/ortsformat";
import { useSystemFeatures } from "@/lib/system-features";
import type { Club, ClubMembership, KalenderEintrag } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { KalenderListe } from "@/components/verein/kalender-liste";
import { VereinsterminSheet } from "@/components/verein/vereinstermin-sheet";

/**
 * Der Vereinskalender (Vorschau "Vereinsleben"): alles, was im Verein ansteht - eigene Gruppentermine,
 * Vereinstermine, Prüfungstage, Arbeitseinsätze - nach Monaten, gut ein halbes Jahr ab heute. Jeder Eintrag
 * lässt sich in den Kalender des Geräts übernehmen; die Verwaltung legt Vereinstermine an.
 * Ohne Vorschau oder ohne Mitgliedschaft geht es zurück auf die Vereinsliste.
 */
export default function VereinKalenderPage() {
  const t = useT();
  const ort = ortsformat(useSprache());
  const router = useRouter();
  const features = useSystemFeatures();
  const { clubMember } = useAuth();
  const [verein, setVerein] = useState<{ id: string; name: string } | null>(null);
  const [verwaltung, setVerwaltung] = useState(false);
  const [eintraege, setEintraege] = useState<KalenderEintrag[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [anlegen, setAnlegen] = useState(false);

  const freigegeben = features?.vorschauVereinsleben === true && clubMember === true;
  const weg = (features !== null && !features.vorschauVereinsleben) || clubMember === false;

  useEffect(() => {
    if (weg) router.replace("/clubs");
  }, [weg, router]);

  const laden = useCallback(async (clubId: string) => {
    try {
      setEintraege(await api.get<KalenderEintrag[]>(`/api/clubs/${clubId}/kalender`));
      setFehler(false);
    } catch (err) {
      setFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Der Kalender konnte nicht geladen werden."));
    }
    // t nur für die Fehlermeldung: ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Der Verein: ?verein=..., sonst der erste, in dem man Mitglied ist.
  useEffect(() => {
    if (!freigegeben) return;
    let aktuell = true;
    Promise.all([api.get<ClubMembership[]>("/api/clubs/my-memberships"), api.get<Club[]>("/api/clubs/mine").catch(() => [] as Club[])])
      .then(([mitgliedschaften, meine]) => {
        if (!aktuell) return;
        // Wie auf /verein: auch Vereine, in denen man nur eine Rolle hat.
        const vereine = mitgliedschaften
          .filter((m) => m.status === 1)
          .map((m) => ({ id: m.clubId, name: m.clubName }))
          .concat(meine.map((c) => ({ id: c.id, name: c.name })));
        const gewuenscht = new URLSearchParams(window.location.search).get("verein");
        const gewaehlt = vereine.find((v) => v.id === gewuenscht) ?? vereine[0];
        if (!gewaehlt) {
          router.replace("/clubs");
          return;
        }
        setVerein(gewaehlt);
        setVerwaltung(meine.find((c) => c.id === gewaehlt.id)?.canManage === true);
        void laden(gewaehlt.id);
      })
      .catch(() => aktuell && setFehler(true));
    return () => {
      aktuell = false;
    };
  }, [freigegeben, router, laden]);

  const monate = useMemo(() => nachMonaten(eintraege ?? []), [eintraege]);

  if (weg || !freigegeben || (!verein && !fehler) || (verein && eintraege === null && !fehler)) {
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-8 w-40 rounded-md bg-card motion-safe:animate-pulse" />
        <div className="h-32 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  if (!verein || eintraege === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Vereinskalender")}</h1>
        <p className="text-sm text-muted-foreground">{t("Der Kalender konnte nicht geladen werden.")}</p>
        <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
          {t("Erneut versuchen")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 motion-safe:animate-einblenden">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Vereinskalender")}</h1>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{verein.name}</p>
      </div>

      {verwaltung && (
        <Button type="button" variant="outline" className="self-start coarse:min-h-11" onClick={() => setAnlegen(true)}>
          <CalendarPlus className="size-4" />
          {t("Vereinstermin anlegen")}
        </Button>
      )}

      {monate.length === 0 && <p className="text-sm text-muted-foreground">{t("In den nächsten Monaten steht im Verein nichts an.")}</p>}

      {monate.map((m) => {
        const [jahr, monat] = m.monat.split("-").map(Number);
        return (
          <section key={m.monat} className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">
              {new Date(jahr, monat - 1, 1).toLocaleDateString(ort, { month: "long", year: "numeric" })}
            </h2>
            <KalenderListe
              clubId={verein.id}
              eintraege={m.eintraege}
              onAktualisiert={(neu) =>
                setEintraege((alt) => alt?.map((e) => (e.art === neu.art && e.id === neu.id ? neu : e)) ?? alt)
              }
              onNeuLaden={() => void laden(verein.id)}
            />
          </section>
        );
      })}

      <VereinsterminSheet
        clubId={verein.id}
        open={anlegen}
        onOpenChange={setAnlegen}
        onGespeichert={() => {
          setAnlegen(false);
          void laden(verein.id);
        }}
      />
    </div>
  );
}
