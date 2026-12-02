"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { ortsformat } from "@/lib/ortsformat";
import { datumLang } from "@/lib/pruefungen";
import type { ClubYearReport } from "@/lib/types";
import { monatsLabel } from "@/lib/vereinsuebersicht";
import { Button, buttonVariants } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

/** Bis Ende Februar fragt der Vorstand nach dem Vorjahr, danach nach dem laufenden Jahr. */
function standardJahr(heute: Date): number {
  return heute.getMonth() < 2 ? heute.getFullYear() - 1 : heute.getFullYear();
}

/**
 * Der Jahresbericht des Vereins für die Jahreshauptversammlung: nur Summen aus den Vereinsdaten
 * (Mitglieder am Stichtag, Gruppen, Termine je Monat, Prüfungen je Ordnung). Druckfreundlich wie die
 * Prüfungs-Druckansicht - die Tabellen scrollen am Telefon nicht seitlich, die Navigation fehlt beim Drucken.
 */
export default function JahresberichtPage() {
  const t = useT();
  const sprache = useSprache();
  const ort = ortsformat(sprache);
  const [vereinId, setVereinId] = useState("");
  const [bericht, setBericht] = useState<ClubYearReport | null>(null);
  const [fehler, setFehler] = useState(false);

  const laden = useCallback(
    async (verein: string, jahr: number, ausweichen: boolean): Promise<void> => {
      // Das Standardjahr kann vor der Gründung liegen: dann das laufende nehmen.
      const versuche = ausweichen && jahr !== new Date().getFullYear() ? [jahr, new Date().getFullYear()] : [jahr];
      for (const [i, j] of versuche.entries()) {
        try {
          setBericht(await api.get<ClubYearReport>(`/api/clubs/${verein}/overview/year/${j}`));
          const url = new URL(window.location.href);
          url.searchParams.set("jahr", String(j));
          window.history.replaceState(null, "", url);
          return;
        } catch (err) {
          if (i < versuche.length - 1) continue;
          setFehler(true);
          toast.error(err instanceof ApiError ? err.message : t("Der Jahresbericht konnte nicht geladen werden."));
        }
      }
    },
    // t bewusst nicht in der Liste: nur für die Fehlermeldung, ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verein = params.get("verein");
    if (!verein) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFehler(true);
      return;
    }
    setVereinId(verein);
    const gewuenscht = Number(params.get("jahr"));
    void laden(verein, gewuenscht > 0 ? gewuenscht : standardJahr(new Date()), !(gewuenscht > 0));
  }, [laden]);

  if (fehler) return <p className="p-6 text-muted-foreground">{t("Der Jahresbericht konnte nicht geladen werden.")}</p>;
  if (!bericht) return <p className="p-6 text-muted-foreground">{t("Lädt…")}</p>;

  const jahre = Array.from({ length: new Date().getFullYear() - bericht.firstYear + 1 }, (_, i) => bericht.firstYear + i);
  const summe = (f: (m: ClubYearReport["months"][number]) => number) => bericht.months.reduce((s, m) => s + f(m), 0);
  const zahl = "px-1 py-1.5 text-right tabular-nums";
  const kopf = "px-1 py-1 text-right font-medium";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 p-6 print:p-0">
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{t("Jahresbericht")}</h1>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/trainer/verein?verein=${vereinId}`}
              className={buttonVariants({ variant: "outline", className: "coarse:min-h-11" })}
            >
              {t("Zurück")}
            </Link>
            <Button onClick={() => window.print()} className="coarse:min-h-11">
              <Printer className="size-4" />
              {t("Drucken")}
            </Button>
          </div>
        </div>
        {jahre.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Jahr")}>
            {jahre.map((j) => (
              <Chip key={j} gewaehlt={j === bericht.year} kompakt onClick={() => void laden(vereinId, j, false)}>
                {j}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <header className="border-b pb-4">
        <h1 className="text-2xl font-semibold [overflow-wrap:anywhere]">{bericht.clubName}</h1>
        <p className="text-lg font-medium">{t("Jahresbericht {jahr}", { jahr: bericht.year })}</p>
        <p className="text-sm text-muted-foreground">{t("Stand: {datum}", { datum: datumLang(bericht.asOf, sprache) })}</p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("Mitglieder")}</h2>
        <p className="text-sm">
          {t("Mitglieder am Stichtag")}: <span className="font-medium tabular-nums">{bericht.memberCount}</span>
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("Gruppen")}</h2>
        {bericht.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Noch keine Gruppen.")}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {bericht.groups.map((g) => (
              <li key={g.name} className="flex min-w-0 break-inside-avoid flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                <span className="text-sm font-medium [overflow-wrap:anywhere]">{g.name}</span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {t("Mitglieder: {mitglieder} · Termine: {termine} · Abgesagt: {abgesagt} · Zusagen: {zusagen} · Anmeldungen ohne Konto: {anmeldungen}", {
                    mitglieder: g.memberCount,
                    termine: g.planned,
                    abgesagt: g.cancelled,
                    zusagen: g.attendances,
                    anmeldungen: g.registrations,
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex break-inside-avoid flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("Termine je Monat")}</h2>
        <table className="w-full table-fixed text-sm hyphens-auto [overflow-wrap:anywhere]">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="w-2/5 py-1 pr-2 font-medium">{t("Monat")}</th>
              <th scope="col" className={kopf}>{t("Termine")}</th>
              <th scope="col" className={kopf}>{t("Abgesagt")}</th>
              <th scope="col" className={kopf}>{t("Zusagen")}</th>
            </tr>
          </thead>
          <tbody>
            {bericht.months.map((m) => (
              <tr key={m.month} className="border-t">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">{monatsLabel(m.year, m.month, ort)}</th>
                <td className={zahl}>{m.planned}</td>
                <td className={zahl}>{m.cancelled}</td>
                <td className={zahl}>{m.attendances}</td>
              </tr>
            ))}
            <tr className="border-t font-medium">
              <th scope="row" className="py-1.5 pr-2 text-left font-medium">{t("Summe")}</th>
              <td className={zahl}>{summe((m) => m.planned)}</td>
              <td className={zahl}>{summe((m) => m.cancelled)}</td>
              <td className={zahl}>{summe((m) => m.attendances)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="flex break-inside-avoid flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("Prüfungen")}</h2>
        <p className="text-sm">{t("Prüfungstage: {anzahl}", { anzahl: bericht.examDays })}</p>
        {bericht.regulations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Keine Prüfung in diesem Jahr.")}</p>
        ) : (
          <table className="w-full table-fixed text-sm hyphens-auto [overflow-wrap:anywhere]">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="w-2/5 py-1 pr-2 font-medium">{t("Ordnung")}</th>
                <th scope="col" className={kopf}>{t("Teams")}</th>
                <th scope="col" className={kopf}>{t("Bestanden")}</th>
                <th scope="col" className={kopf}>{t("Nicht bestanden")}</th>
                <th scope="col" className={kopf}>{t("Nicht angetreten")}</th>
              </tr>
            </thead>
            <tbody>
              {bericht.regulations.map((o) => (
                <tr key={o.name} className="border-t align-top">
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal">{katalogName(o, sprache)}</th>
                  <td className={zahl}>{o.teams}</td>
                  <td className={zahl}>{o.passed}</td>
                  <td className={zahl}>{o.failed}</td>
                  <td className={zahl}>{o.notStarted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        {t("Gezählt wird der Stand am Stichtag. Termine: stattgefundene und geplante, ohne abgesagte. Zusagen: Summe der Zusagen von Gruppenmitgliedern zu diesen Terminen. Nur Zahlen des Vereins, keine Namen.")}
      </p>
    </div>
  );
}
