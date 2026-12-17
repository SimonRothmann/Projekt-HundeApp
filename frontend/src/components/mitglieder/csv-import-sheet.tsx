"use client";

import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { uebersetzeMeldung, useSprache, useT } from "@/lib/i18n";
import { leseMitgliederZeilen, MAX_DATEIGROESSE, MAX_MITGLIEDER_ZEILEN, type MitgliederCsvLesen, type MitgliederZeile, type MitgliederZeilenFehler } from "@/lib/mitglieder-csv";
import { leseTabellendatei } from "@/lib/tabellen-datei";
import type { MitgliederImportErgebnis } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/** So viele fehlerhafte Zeilen werden einzeln aufgelistet - der Rest als Zahl. */
const MAX_FEHLERZEILEN = 10;

/**
 * Übernimmt eine Mitgliederliste aus einer CSV-Datei (VL8 Teil B): Die Datei wird im Browser gelesen und geprüft, der
 * Server ordnet die Zeilen den vorhandenen Personen zu und zeigt in der Vorschau (dryRun), was passieren würde -
 * erst "Übernehmen" speichert. Fehlerhafte Zeilen werden übersprungen, der Rest übernommen.
 */
export function CsvImportSheet({
  clubId,
  offen,
  onOffenChange,
  onImportiert,
}: {
  clubId: string;
  offen: boolean;
  onOffenChange: (offen: boolean) => void;
  onImportiert: () => Promise<void> | void;
}) {
  const t = useT();
  return (
    <Sheet open={offen} onOpenChange={onOffenChange}>
      <BottomSheetContent>
        <SheetHeader>
          <SheetTitle>{t("Aus Excel oder CSV übernehmen")}</SheetTitle>
          <SheetDescription>{t("Lade eine Mitgliederliste als Excel- oder CSV-Datei und übernimm sie in die Liste.")}</SheetDescription>
        </SheetHeader>
        {/* Erst beim Öffnen aufgebaut: Jedes Mal beginnt der Import ohne die Datei vom letzten Mal. */}
        {offen && (
          <Inhalt
            clubId={clubId}
            onFertig={async () => {
              onOffenChange(false);
              await onImportiert();
            }}
          />
        )}
      </BottomSheetContent>
    </Sheet>
  );
}

type Datei = { art: "keine" } | { art: "zuGross" } | { art: "nichtLesbar"; meldung?: string } | { art: "gelesen"; lesen: MitgliederCsvLesen };

/** Die Zeilen, die der Server prüft (ohne die schon im Browser abgelehnten), und was er dazu sagt. */
type Vorschau = { gesendet: MitgliederZeile[]; ergebnis: MitgliederImportErgebnis };

function Inhalt({ clubId, onFertig }: { clubId: string; onFertig: () => Promise<void> }) {
  const t = useT();
  const sprache = useSprache();
  const [datei, setDatei] = useState<Datei>({ art: "keine" });
  const [vorschau, setVorschau] = useState<Vorschau | null>(null);
  const [arbeitet, setArbeitet] = useState(false);
  const url = `/api/clubs/${clubId}/member-list/import`;

  const zeilenBody = (zeilen: MitgliederZeile[]) =>
    zeilen.map((z) => ({ lastName: z.nachname, firstName: z.vorname, memberNumber: z.nummer, joinedOn: z.eintritt, leftOn: z.austritt }));

  async function dateiGewaehlt(e: ChangeEvent<HTMLInputElement>) {
    const gewaehlt = e.target.files?.[0];
    setVorschau(null);
    if (!gewaehlt) return setDatei({ art: "keine" });
    if (gewaehlt.size > MAX_DATEIGROESSE) return setDatei({ art: "zuGross" });
    let lesen: MitgliederCsvLesen;
    try {
      const zeilen = await leseTabellendatei(gewaehlt);
      if ("fehler" in zeilen) return setDatei({ art: "nichtLesbar", meldung: zeilen.fehler });
      lesen = leseMitgliederZeilen(zeilen);
    } catch {
      return setDatei({ art: "nichtLesbar" });
    }
    setDatei({ art: "gelesen", lesen });
    if (lesen.art !== "ok") return;
    const gesendet = lesen.zeilen.filter((z) => !z.fehler);
    if (gesendet.length === 0) return;
    setArbeitet(true);
    try {
      const ergebnis = await api.post<MitgliederImportErgebnis>(url, { rows: zeilenBody(gesendet), dryRun: true });
      setVorschau({ gesendet, ergebnis });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Datei konnte nicht geprüft werden."));
    } finally {
      setArbeitet(false);
    }
  }

  const browserFehler = datei.art === "gelesen" && datei.lesen.art === "ok" ? datei.lesen.zeilen.filter((z) => z.fehler) : [];
  const ergebnis = vorschau?.ergebnis ?? null;
  const zuUebernehmen = ergebnis ? ergebnis.new + ergebnis.updated + ergebnis.account : 0;
  const fehlerAnzahl = browserFehler.length + (ergebnis?.errors ?? 0);
  // Fehlerzeilen mit Zeilennummer der Tabelle: erst die aus dem Browser, dann die vom Server.
  const fehlerZeilen = [
    ...browserFehler.map((z) => ({ zeile: z.zeile, text: browserFehlerText(t, z.fehler!) })),
    ...(vorschau?.ergebnis.rows ?? []).flatMap((r, i) => (r.status === "error" ? [{ zeile: vorschau!.gesendet[i].zeile, text: uebersetzeMeldung(sprache, r.message ?? "") }] : [])),
  ].sort((a, b) => a.zeile - b.zeile);

  async function uebernehmen() {
    if (!vorschau || zuUebernehmen === 0) return;
    setArbeitet(true);
    try {
      const echt = await api.post<MitgliederImportErgebnis>(url, { rows: zeilenBody(vorschau.gesendet), dryRun: false });
      const n = echt.new + echt.updated + echt.account;
      toast.success(n === 1 ? t("1 Person übernommen.") : t("{n} Personen übernommen.", { n }));
      await onFertig();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Der Import hat nicht geklappt."));
      setArbeitet(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 p-4 pt-0">
      <p className="text-sm text-muted-foreground">
        {t("Gebraucht werden die Spalten Nachname und Vorname; dazu optional Mitgliedsnummer, Eintritt und Austritt (TT.MM.JJJJ oder JJJJ-MM-TT). Bis zu {n} Zeilen.", { n: MAX_MITGLIEDER_ZEILEN })}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("Passt die Mitgliedsnummer oder der Name zu einer Person in der Liste, werden deren Angaben ergänzt; leere Zellen ändern nichts.")}
      </p>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="mitglieder-datei">{t("Excel- oder CSV-Datei")}</Label>
        <Input id="mitglieder-datei" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void dateiGewaehlt(e)} className="h-auto min-w-0 py-2" />
      </div>

      {datei.art === "zuGross" && <p role="alert" className="text-sm text-destructive">{t("Die Datei ist zu groß für einen Import.")}</p>}
      {datei.art === "nichtLesbar" && <p role="alert" className="text-sm text-destructive">{t(datei.meldung ?? "Die Datei konnte nicht gelesen werden.")}</p>}
      {datei.art === "gelesen" && datei.lesen.art === "leer" && <p role="alert" className="text-sm text-destructive">{t("In der Datei stehen keine Mitglieder.")}</p>}
      {datei.art === "gelesen" && datei.lesen.art === "spaltenFehlen" && (
        <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
          {t("In der Datei fehlen Spalten: {spalten}.", { spalten: datei.lesen.fehlend.map((s) => (s === "nachname" ? t("Nachname") : t("Vorname"))).join(", ") })}
        </p>
      )}
      {datei.art === "gelesen" && datei.lesen.art === "zuViele" && (
        <p role="alert" className="text-sm text-destructive">{t("Die Datei hat {n} Zeilen, mehr als {max} auf einmal.", { n: datei.lesen.anzahl, max: MAX_MITGLIEDER_ZEILEN })}</p>
      )}

      {arbeitet && !ergebnis && <p className="text-sm text-muted-foreground">{t("Prüft…")}</p>}

      {datei.art === "gelesen" && datei.lesen.art === "ok" && (ergebnis || fehlerAnzahl > 0) && (
        <div className="flex min-w-0 flex-col gap-2 border-t pt-3 text-sm">
          <p className="font-medium [overflow-wrap:anywhere]">
            {t("{neu} neu, {akt} ergänzt, {konto} mit Konto, {gleich} unverändert, {fehler} fehlerhaft", {
              neu: ergebnis?.new ?? 0,
              akt: ergebnis?.updated ?? 0,
              konto: ergebnis?.account ?? 0,
              gleich: ergebnis?.unchanged ?? 0,
              fehler: fehlerAnzahl,
            })}
          </p>
          {fehlerZeilen.length > 0 && (
            <>
              <p className="text-muted-foreground">{t("Fehlerhafte Zeilen werden übersprungen:")}</p>
              <ul className="flex flex-col gap-1">
                {fehlerZeilen.slice(0, MAX_FEHLERZEILEN).map((f) => (
                  <li key={f.zeile} className="text-warnung-text [overflow-wrap:anywhere]">
                    {t("Zeile {n}: {grund}", { n: f.zeile, grund: f.text })}
                  </li>
                ))}
              </ul>
              {fehlerZeilen.length > MAX_FEHLERZEILEN && <p className="text-muted-foreground">{t("… und {n} weitere", { n: fehlerZeilen.length - MAX_FEHLERZEILEN })}</p>}
            </>
          )}
        </div>
      )}

      <Button onClick={() => void uebernehmen()} disabled={arbeitet || zuUebernehmen === 0} className="coarse:min-h-11">
        {arbeitet && ergebnis ? t("Übernimmt…") : zuUebernehmen === 1 ? t("1 übernehmen") : t("{n} übernehmen", { n: zuUebernehmen })}
      </Button>
    </div>
  );
}

function browserFehlerText(t: ReturnType<typeof useT>, fehler: MitgliederZeilenFehler): string {
  switch (fehler) {
    case "name":
      return t("Vor- oder Nachname fehlt.");
    case "zuLang":
      return t("Name oder Nummer ist zu lang.");
    case "datum":
      return t("Datum nicht lesbar (TT.MM.JJJJ oder JJJJ-MM-TT).");
    case "reihenfolge":
      return t("Der Austritt liegt vor dem Eintritt.");
  }
}
