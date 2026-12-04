"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { filtereMitgliederliste, mitgliedZeile, type Mitgliederfilter } from "@/lib/mitgliederliste";
import type { Club, VereinsMitglied } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { PersonSheet } from "@/components/mitglieder/person-sheet";

/**
 * Die Vereinsliste mit Stammdaten (VL8, Vorschau Vereinsleben): Konten und Personen ohne Konto, mit Nummer,
 * Eintritt, Austritt und Familie. Schreiben dürfen Mitgliederverwaltung und Verwaltung, der Vorstand liest nur.
 * Bei mehreren Vereinen wählt man oben einen (?verein=). Wer nicht lesen darf, sieht hier nichts - der Server
 * antwortet dann mit 404.
 */
export default function MitgliederlistePage() {
  const t = useT();
  const sprache = useSprache();
  const [vereine, setVereine] = useState<Club[] | null>(null);
  const [gewaehlt, setGewaehlt] = useState("");
  const [liste, setListe] = useState<VereinsMitglied[] | null>(null);
  const [suche, setSuche] = useState("");
  const [filter, setFilter] = useState<Mitgliederfilter>("aktuell");
  const [offen, setOffen] = useState<{ person: VereinsMitglied | null } | null>(null);

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    api
      .get<Club[]>("/api/clubs/mine")
      .then((alle) => setVereine(alle.filter((c) => c.canManageMembers || c.canViewOverview)))
      .catch((err) => {
        setVereine([]);
        toast.error(err instanceof ApiError ? err.message : t("Vereine konnten nicht geladen werden."));
      });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGewaehlt(new URLSearchParams(window.location.search).get("verein") ?? "");
    // t bewusst nicht in der Liste: nur für die Fehlermeldung, ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verein = vereine?.find((c) => c.id === gewaehlt) ?? vereine?.[0] ?? null;
  const vereinId = verein?.id ?? null;

  const laden = useCallback(async () => {
    if (!vereinId) return;
    try {
      setListe(await api.get<VereinsMitglied[]>(`/api/clubs/${vereinId}/member-list`));
    } catch (err) {
      setListe((alt) => alt ?? []);
      toast.error(err instanceof ApiError ? err.message : t("Die Mitgliederliste konnte nicht geladen werden."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vereinId]);

  useEffect(() => {
    // Beim Wechsel des Vereins soll nicht kurz die Liste des vorigen stehen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListe(null);
    void laden();
  }, [laden]);

  const treffer = useMemo(() => filtereMitgliederliste(liste ?? [], suche, filter), [liste, suche, filter]);

  if (vereine === null) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  if (!verein) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Mitgliederliste")}</h1>
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground">
            {t("Die Mitgliederliste sehen Mitgliederverwaltung, Verwaltung und Vorstand des Vereins.")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const canWrite = !!verein.canManageMembers;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Mitgliederliste")}</h1>
          {vereine.length === 1 && <p className="text-muted-foreground [overflow-wrap:anywhere]">{verein.name}</p>}
        </div>
        {canWrite && (
          <Button onClick={() => setOffen({ person: null })} className="coarse:min-h-11">
            <Plus className="size-4" />
            {t("Person ohne Konto hinzufügen")}
          </Button>
        )}
      </div>

      {vereine.length > 1 && (
        <div role="group" aria-label={t("Verein")} className="flex flex-wrap gap-2">
          {vereine.map((c) => (
            <Chip key={c.id} gewaehlt={c.id === verein.id} onClick={() => setGewaehlt(c.id)}>
              {c.name}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <Input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder={t("Name oder Nummer suchen")} aria-label={t("Name oder Nummer suchen")} />
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Anzeigen")}>
          {(
            [
              ["aktuell", t("Aktuell")],
              ["ausgetreten", t("Ausgetreten")],
              ["alle", t("Alle")],
            ] as const
          ).map(([wert, label]) => (
            <Chip key={wert} kompakt gewaehlt={filter === wert} onClick={() => setFilter(wert)}>
              {label}
            </Chip>
          ))}
        </div>
        {liste !== null && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {treffer.length === 1 ? t("1 Mitglied") : t("{n} Mitglieder", { n: treffer.length })}
          </p>
        )}
      </div>

      {liste === null ? (
        <div aria-busy="true">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : treffer.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">{t("Niemand gefunden.")}</CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {treffer.map((m) => (
              <li key={m.recordId ?? m.userId}>
                <button
                  type="button"
                  onClick={() => setOffen({ person: m })}
                  className="flex w-full min-w-0 flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted coarse:min-h-14"
                >
                  <span className="font-medium [overflow-wrap:anywhere]">{m.displayName}</span>
                  <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{mitgliedZeile(t, m, sprache).join(" · ")}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <PersonSheet
        clubId={verein.id}
        person={offen?.person ?? null}
        alle={liste ?? []}
        canWrite={canWrite}
        open={offen !== null}
        onOpenChange={(o) => !o && setOffen(null)}
        onGeaendert={laden}
      />
    </div>
  );
}
