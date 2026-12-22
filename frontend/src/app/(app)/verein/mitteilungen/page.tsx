"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PenLine, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useSprache, useT } from "@/lib/i18n";
import { ladeVereineUeberGruppen } from "@/lib/kurs";
import { ortsformat } from "@/lib/ortsformat";
import { useSystemFeatures } from "@/lib/system-features";
import type { Club, ClubMembership, Group, Mitteilung, MitteilungsZiele } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { MitteilungSheet } from "@/components/verein/mitteilung-sheet";
import { WichtigKennzeichen, mitteilungsZeile } from "@/components/verein/neuigkeiten";

/**
 * Alle Neuigkeiten des Vereins (Vorschau "Vereinsleben"): die Mitteilungen der letzten 365 Tage an den Verein und
 * die eigenen Gruppen, neueste zuerst, mit vollem Text. Wer schreiben darf, sieht den Knopf (`?neu=1` öffnet das
 * Formular gleich); Verfasser:in und Verwaltung können löschen. Ohne Vorschau, Mitgliedschaft oder betreute Gruppe zurück zur Vereinsliste.
 */
export default function VereinMitteilungenPage() {
  const t = useT();
  const ort = ortsformat(useSprache());
  const router = useRouter();
  const rueckfrage = useRueckfrage();
  const features = useSystemFeatures();
  const { clubMember, isTrainer } = useAuth();
  const [verein, setVerein] = useState<{ id: string; name: string } | null>(null);
  const [liste, setListe] = useState<Mitteilung[] | null>(null);
  const [ziele, setZiele] = useState<MitteilungsZiele | null>(null);
  const [fehler, setFehler] = useState(false);
  const [schreiben, setSchreiben] = useState(false);

  // Mit-Trainer:innen einer Gruppe gehören nicht zwingend zum Verein, dürfen dort aber lesen und schreiben.
  const freigegeben = features?.vorschauVereinsleben === true && (clubMember === true || isTrainer === true);
  const weg = (features !== null && !features.vorschauVereinsleben) || (clubMember === false && isTrainer === false);

  useEffect(() => {
    if (weg) router.replace("/clubs");
  }, [weg, router]);

  const laden = useCallback(async (clubId: string) => {
    try {
      const [mitteilungen, z] = await Promise.all([
        api.get<Mitteilung[]>(`/api/clubs/${clubId}/announcements`),
        // Kursteilnehmende ohne Vereinsmitgliedschaft dürfen nirgends schreiben: Der Server antwortet 404.
        api.get<MitteilungsZiele>(`/api/clubs/${clubId}/announcements/targets`).catch(() => ({ canWriteClub: false, groups: [] }) as MitteilungsZiele),
      ]);
      setListe(mitteilungen);
      setZiele(z);
      setFehler(false);
    } catch (err) {
      setFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Die Neuigkeiten konnten nicht geladen werden."));
    }
    // t nur für die Fehlermeldung: ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Der Verein: ?verein=..., sonst der erste, in dem man Mitglied ist (wie im Kalender).
  useEffect(() => {
    if (!freigegeben) return;
    let aktuell = true;
    Promise.all([
      api.get<ClubMembership[]>("/api/clubs/my-memberships"),
      api.get<Club[]>("/api/clubs/mine").catch(() => [] as Club[]),
      ladeVereineUeberGruppen(),
      isTrainer ? api.get<Group[]>("/api/groups").catch(() => [] as Group[]) : ([] as Group[]),
    ])
      .then(([mitgliedschaften, meine, ueberGruppen, alsTrainerin]) => {
        if (!aktuell) return;
        const vereine = mitgliedschaften
          .filter((m) => m.status === 1)
          .map((m) => ({ id: m.clubId, name: m.clubName }))
          .concat(meine.map((c) => ({ id: c.id, name: c.name })))
          .concat(ueberGruppen)
          .concat(alsTrainerin.flatMap((g) => (g.clubId && g.clubName ? [{ id: g.clubId, name: g.clubName }] : [])));
        const suche = new URLSearchParams(window.location.search);
        const gewaehlt = vereine.find((v) => v.id === suche.get("verein")) ?? vereine[0];
        if (!gewaehlt) {
          router.replace("/clubs");
          return;
        }
        setVerein(gewaehlt);
        setSchreiben(suche.get("neu") === "1");
        void laden(gewaehlt.id);
      })
      .catch(() => aktuell && setFehler(true));
    return () => {
      aktuell = false;
    };
  }, [freigegeben, isTrainer, router, laden]);

  async function loeschen(m: Mitteilung) {
    if (!verein) return;
    const ja = await rueckfrage({
      titel: t("Mitteilung löschen?"),
      text: t("Die Mitteilung verschwindet für alle. Das lässt sich nicht rückgängig machen."),
      bestaetigen: t("Löschen"),
      gefaehrlich: true,
    });
    if (!ja) return;
    try {
      await api.delete(`/api/clubs/${verein.id}/announcements/${m.id}`);
      toast.success(t("Mitteilung gelöscht."));
      void laden(verein.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Mitteilung konnte nicht gelöscht werden."));
    }
  }

  if (weg || !freigegeben || (!verein && !fehler) || (verein && liste === null && !fehler)) {
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-8 w-40 rounded-md bg-card motion-safe:animate-pulse" />
        <div className="h-32 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  if (!verein || liste === null || ziele === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Neuigkeiten")}</h1>
        <p className="text-sm text-muted-foreground">{t("Die Neuigkeiten konnten nicht geladen werden.")}</p>
        <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
          {t("Erneut versuchen")}
        </Button>
      </div>
    );
  }

  const darfSchreiben = ziele.canWriteClub || ziele.groups.length > 0;

  return (
    <div className="flex flex-col gap-6 motion-safe:animate-einblenden">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Neuigkeiten")}</h1>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{verein.name}</p>
      </div>

      {darfSchreiben && (
        <Button type="button" variant="outline" className="self-start coarse:min-h-11" onClick={() => setSchreiben(true)}>
          <PenLine className="size-4" />
          {t("Mitteilung schreiben")}
        </Button>
      )}

      {liste.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Noch keine Mitteilungen.")}</p>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {liste.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-col gap-1 px-4 py-3">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-medium [overflow-wrap:anywhere]">{m.title}</span>
                  {m.isImportant && <WichtigKennzeichen />}
                </span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{mitteilungsZeile(t, ort, m, verein.name)}</span>
                <p className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{m.body}</p>
                {m.canDelete && (
                  <Button type="button" variant="ghost" size="sm" className="-ml-2 self-start text-destructive coarse:min-h-11" onClick={() => void loeschen(m)}>
                    <Trash2 className="size-4" />
                    {t("Löschen")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <MitteilungSheet
        clubId={verein.id}
        ziele={ziele}
        open={schreiben}
        onOpenChange={setSchreiben}
        onGesendet={() => {
          setSchreiben(false);
          void laden(verein.id);
        }}
      />
    </div>
  );
}
