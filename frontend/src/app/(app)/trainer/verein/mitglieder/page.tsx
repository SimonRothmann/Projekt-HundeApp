"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Circle, Download, FileUp, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { heuteIso } from "@/lib/kalendertag";
import { anzahlBeitragOffen, beitragText, filtereMitgliederliste, mitgliederAlsCsv, mitgliederCsvDateiname, mitgliedZeile, type Mitgliederfilter } from "@/lib/mitgliederliste";
import type { Club, VereinsMitglied } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CsvImportSheet } from "@/components/mitglieder/csv-import-sheet";
import { PersonSheet } from "@/components/mitglieder/person-sheet";
import { Ladefehler } from "@/components/ui/ladefehler";

/**
 * Die Vereinsliste mit Stammdaten (VL8, Vorschau Vereinsleben): Konten und Personen ohne Konto, mit Nummer,
 * Eintritt, Austritt und Familie, dazu "Beitrag bezahlt" je Jahr, CSV-Export (alle) und CSV-Import (Schreibende).
 * Schreiben dürfen Mitgliederverwaltung und Verwaltung, der Vorstand liest nur.
 * Bei mehreren Vereinen wählt man oben einen (?verein=). Wer nicht lesen darf, sieht hier nichts - der Server
 * antwortet dann mit 404.
 */
export default function MitgliederlistePage() {
  const t = useT();
  const sprache = useSprache();
  const [vereine, setVereine] = useState<Club[] | null>(null);
  const [vereineFehler, setVereineFehler] = useState(false);
  // Wofür der Abruf der Liste gescheitert ist: Nach einem Wechsel gilt der Fehler nicht mehr.
  const [fehlerFuer, setFehlerFuer] = useState<string | null>(null);
  const [gewaehlt, setGewaehlt] = useState("");
  const [liste, setListe] = useState<VereinsMitglied[] | null>(null);
  const [suche, setSuche] = useState("");
  const [filter, setFilter] = useState<Mitgliederfilter>("aktuell");
  const [nurOffen, setNurOffen] = useState(false);
  const laufendesJahr = Number(heuteIso().slice(0, 4));
  const [jahr, setJahr] = useState(laufendesJahr);
  const [importOffen, setImportOffen] = useState(false);
  // Welche Zeile gerade ihren Haken setzt (Konto oder Datensatz) - gegen doppeltes Tippen.
  const [haken, setHaken] = useState<string | null>(null);
  const [offen, setOffen] = useState<{ person: VereinsMitglied | null; auf: boolean } | null>(null);

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    api
      .get<Club[]>("/api/clubs/mine")
      .then((alle) => setVereine(alle.filter((c) => c.canManageMembers || c.canViewOverview)))
      .catch((err) => {
        setVereineFehler(true);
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
      setListe(await api.get<VereinsMitglied[]>(`/api/clubs/${vereinId}/member-list?year=${jahr}`));
    } catch (err) {
      setFehlerFuer(`${vereinId}-${jahr}`);
      toast.error(err instanceof ApiError ? err.message : t("Die Mitgliederliste konnte nicht geladen werden."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vereinId, jahr]);

  useEffect(() => {
    // Beim Wechsel des Vereins soll nicht kurz die Liste des vorigen stehen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListe(null);
    void laden();
  }, [laden]);

  const treffer = useMemo(() => filtereMitgliederliste(liste ?? [], suche, filter, nurOffen), [liste, suche, filter, nurOffen]);
  const offeneBeitraege = useMemo(() => anzahlBeitragOffen(liste ?? [], filter), [liste, filter]);

  if (vereine === null && vereineFehler) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Mitgliederliste")}</h1>
        <Ladefehler text={t("Vereine konnten nicht geladen werden.")} />
      </div>
    );
  }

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

  /** Den Beitrag des Jahres setzen oder zurücknehmen; die Antwort ist die aktualisierte Zeile. */
  async function beitragSetzen(m: VereinsMitglied, bezahlt: boolean) {
    const schluessel = m.recordId ?? m.userId!;
    setHaken(schluessel);
    try {
      const basis = `/api/clubs/${verein!.id}/member-list`;
      const neu = bezahlt
        ? await api.put<VereinsMitglied>(m.recordId ? `${basis}/records/${m.recordId}/fees/${jahr}` : `${basis}/accounts/${m.userId}/fees/${jahr}`, {})
        : await api.delete<VereinsMitglied>(`${basis}/records/${m.recordId}/fees/${jahr}`);
      setListe((alt) => alt?.map((x) => ((x.recordId ?? x.userId) === schluessel ? neu : x)) ?? alt);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Der Beitrag konnte nicht gespeichert werden."));
    } finally {
      setHaken(null);
    }
  }

  function herunterladen() {
    const datei = new Blob([mitgliederAlsCsv(t, treffer, jahr, sprache)], { type: "text/csv;charset=utf-8" });
    const adresse = URL.createObjectURL(datei);
    const link = document.createElement("a");
    link.href = adresse;
    link.download = mitgliederCsvDateiname(jahr);
    // Safari lädt nur herunter, wenn das Element im Dokument hängt.
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(adresse);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Mitgliederliste")}</h1>
          {vereine.length === 1 && <p className="text-muted-foreground [overflow-wrap:anywhere]">{verein.name}</p>}
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setOffen({ person: null, auf: true })} className="coarse:min-h-11">
              <Plus className="size-4" />
              {t("Person ohne Konto hinzufügen")}
            </Button>
            <Button variant="ghost" onClick={() => setImportOffen(true)} className="coarse:min-h-11">
              <FileUp className="size-4" aria-hidden />
              {t("Aus Excel oder CSV übernehmen")}
            </Button>
          </div>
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
          <Chip kompakt haken gewaehlt={nurOffen} onClick={() => setNurOffen((v) => !v)}>
            {t("Beitrag offen")} ({offeneBeitraege})
          </Chip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="mitglieder-jahr" className="text-sm text-muted-foreground">{t("Beitrag für")}</Label>
          <Select value={String(jahr)} onValueChange={(v) => v && setJahr(Number(v))}>
            <SelectTrigger id="mitglieder-jahr" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[laufendesJahr + 1, laufendesJahr, laufendesJahr - 1, laufendesJahr - 2].map((j) => (
                <SelectItem key={j} value={String(j)}>
                  {j}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {liste !== null && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {treffer.length === 1 ? t("1 Mitglied") : t("{n} Mitglieder", { n: treffer.length })}
          </p>
        )}
      </div>

      {liste === null && fehlerFuer === `${vereinId}-${jahr}` ? (
        <Ladefehler text={t("Die Mitgliederliste konnte nicht geladen werden.")} onNochmal={() => void laden()} />
      ) : liste === null ? (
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
              <li key={m.recordId ?? m.userId} className="flex min-w-0 items-center">
                <button
                  type="button"
                  onClick={() => setOffen({ person: m, auf: true })}
                  className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 self-stretch px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted coarse:min-h-14"
                >
                  <span className="font-medium [overflow-wrap:anywhere]">{m.displayName}</span>
                  <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{mitgliedZeile(t, m, sprache).join(" · ")}</span>
                </button>
                <BeitragAnzeige m={m} canWrite={canWrite} laeuft={haken === (m.recordId ?? m.userId)} onSetzen={(bezahlt) => void beitragSetzen(m, bezahlt)} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button variant="ghost" onClick={herunterladen} disabled={treffer.length === 0} className="self-start coarse:min-h-11">
        <Download className="size-4" aria-hidden />
        {t("Als CSV speichern")}
      </Button>

      {canWrite && <CsvImportSheet clubId={verein.id} offen={importOffen} onOffenChange={setImportOffen} onImportiert={laden} />}

      <PersonSheet
        clubId={verein.id}
        person={offen?.person ?? null}
        alle={liste ?? []}
        canWrite={canWrite}
        open={offen?.auf ?? false}
        // Die Person bleibt bis zum Ende der Schließ-Animation stehen, sonst springt der Titel auf "Person ohne Konto hinzufügen".
        onOpenChange={(o) => !o && setOffen((alt) => alt && { ...alt, auf: false })}
        onGeaendert={laden}
      />
    </div>
  );
}

/**
 * Rechts in der Zeile: der Beitrag des gewählten Jahres. Wer schreiben darf, bekommt bei Einzelpersonen und
 * Hauptmitgliedern einen Haken-Knopf (Wort und Symbol, nie nur Farbe); Angehörige und nicht aktive Personen zeigen nur einen kleinen Text.
 */
function BeitragAnzeige({ m, canWrite, laeuft, onSetzen }: { m: VereinsMitglied; canWrite: boolean; laeuft: boolean; onSetzen: (bezahlt: boolean) => void }) {
  const t = useT();
  const text = beitragText(t, m);
  if (m.feeStatus === "viaFamily" || m.feeStatus === "notActive") {
    return <span className="max-w-28 shrink-0 pr-4 text-right text-xs text-muted-foreground [overflow-wrap:anywhere]">{text}</span>;
  }
  const bezahlt = m.feeStatus === "paid";
  const symbol = bezahlt ? <Check className="size-4" aria-hidden /> : <Circle className="size-4" aria-hidden />;
  if (!canWrite) {
    return (
      <span className={`flex shrink-0 items-center gap-1 pr-4 text-xs ${bezahlt ? "text-erfolg-text" : "text-warnung-text"}`}>
        {symbol}
        {text}
      </span>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={laeuft}
      aria-pressed={bezahlt}
      aria-label={`${text} · ${bezahlt ? t("Beitrag von {name} als offen markieren", { name: m.displayName }) : t("Beitrag von {name} als bezahlt markieren", { name: m.displayName })}`}
      onClick={() => onSetzen(!bezahlt)}
      className={`mr-2 shrink-0 coarse:min-h-11 ${bezahlt ? "text-erfolg-text" : "text-warnung-text"}`}
    >
      {symbol}
      {text}
    </Button>
  );
}
