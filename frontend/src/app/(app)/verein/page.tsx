"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardCheck, ClipboardList, HandHelping, Heart, ListChecks, Building2, Users } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { heuteIso } from "@/lib/kalendertag";
import { ladeVereineUeberGruppen } from "@/lib/kurs";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { usePreferences } from "@/lib/preferences-context";
import { naechstePruefungText } from "@/lib/pruefungen";
import { useSystemFeatures } from "@/lib/system-features";
import { offeneAnfragen } from "@/lib/trainer-offen";
import { MODULE, type Club, type ClubMembership, type Group, type GroupTrainingSession, type TrainerOpenCounts } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { SectionHeading } from "@/components/ui/section-heading";
import { SupportButton } from "@/components/support-button";
import { NaechsteTermine } from "@/components/verein/naechste-termine";
import { Neuigkeiten } from "@/components/verein/neuigkeiten";
import { MeineArbeitseinsaetzeKarte } from "@/components/arbeitseinsaetze/meine-karte";
import { Werkzeug } from "@/components/trainer/werkzeug";

const GEWAEHLT_KEY = "dogity-verein-gewaehlt";

function gemerkterVerein(): string | null {
  try {
    return window.localStorage.getItem(GEWAEHLT_KEY);
  } catch {
    return null;
  }
}

function merkeVerein(id: string) {
  try {
    window.localStorage.setItem(GEWAEHLT_KEY, id);
  } catch {
    // ohne Speicher (privates Fenster) beginnt die Seite beim nächsten Mal wieder beim ersten Verein
  }
}

/**
 * Das Zuhause des Vereinslebens (Vorschau "Vereinsleben", Dogity 2.0): was im eigenen Verein ansteht -
 * Termine mit Zu- und Absage, die eigenen Gruppen und Arbeitseinsätze, die nächste Prüfung - und, mit Amt,
 * die Werkzeuge der Trainer-Seiten. Es gibt nur, was Inhalt hat; vorhandene Endpunkte, keine neuen Rechte.
 * Ohne Vorschau oder ohne Mitgliedschaft geht es zurück auf die Vereinsliste.
 */
export default function VereinPage() {
  const t = useT();
  const sprache = useSprache();
  const ort = ortsformat(sprache);
  const router = useRouter();
  const features = useSystemFeatures();
  const { clubMember } = useAuth();
  const { moduleEnabled } = usePreferences();
  const [vereine, setVereine] = useState<{ id: string; name: string }[] | null>(null);
  const [meine, setMeine] = useState<Club[]>([]);
  const [termine, setTermine] = useState<GroupTrainingSession[]>([]);
  const [counts, setCounts] = useState<TrainerOpenCounts | null>(null);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [gruppen, setGruppen] = useState<Record<string, Group[]>>({});
  const [ladefehler, setLadefehler] = useState(false);
  // Vereine, in denen die Person nur über eine Gruppe ist (Kursteilnehmende): kein Kalender, keine Werkzeuge.
  const [nurGruppe, setNurGruppe] = useState<Set<string>>(new Set());
  // Für welchen Verein Termine bzw. Neuigkeiten schon da sind - die Karte "Dogity unterstützen" wartet darauf,
  // sonst stünde sie beim Öffnen kurz ganz oben und rutschte dann weg.
  const [termineDa, setTermineDa] = useState<string | null>(null);
  const [neuigkeitenDa, setNeuigkeitenDa] = useState<string | null>(null);

  const freigegeben = features?.vorschauVereinsleben === true && clubMember === true;
  const weg = (features !== null && !features.vorschauVereinsleben) || clubMember === false;

  useEffect(() => {
    if (weg) router.replace("/clubs");
  }, [weg, router]);

  useEffect(() => {
    if (!freigegeben) return;
    let aktuell = true;
    Promise.all([
      api.get<ClubMembership[]>("/api/clubs/my-memberships"),
      api.get<Club[]>("/api/clubs/mine").catch(() => [] as Club[]),
      api.get<GroupTrainingSession[]>(`/api/group-training/schedule/mine?from=${heuteIso()}`).catch(() => [] as GroupTrainingSession[]),
      ladeVereineUeberGruppen(),
    ])
      .then(([mitgliedschaften, mineClubs, sessions, ueberGruppen]) => {
        if (!aktuell) return;
        // Zum Verein gehört auch, wer dort nur eine Rolle hat (z. B. die Verwaltung im Gastzugang).
        const liste = mitgliedschaften
          .filter((m) => m.status === 1)
          .map((m) => ({ id: m.clubId, name: m.clubName }))
          .concat(mineClubs.map((c) => ({ id: c.id, name: c.name })))
          // Kursteilnehmende: nur über ihre Gruppe im Verein (eingeschränkte Ansicht, siehe nurGruppe).
          .concat(ueberGruppen)
          .filter((v, i, alle) => alle.findIndex((x) => x.id === v.id) === i);
        const gemerkt = gemerkterVerein();
        setVereine(liste);
        setNurGruppe(
          new Set(
            liste
              .filter((v) => !mitgliedschaften.some((m) => m.status === 1 && m.clubId === v.id) && !mineClubs.some((c) => c.id === v.id))
              .map((v) => v.id),
          ),
        );
        setMeine(mineClubs);
        setTermine(sessions);
        setGewaehlt(liste.find((v) => v.id === gemerkt)?.id ?? liste[0]?.id ?? null);
        // Zähler nur, wer irgendein Amt hat; sonst gäbe es nichts zu zählen.
        if (mineClubs.length > 0) {
          api
            .get<TrainerOpenCounts>("/api/groups/open-counts")
            .then((c) => aktuell && setCounts(c))
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (!aktuell) return;
        setLadefehler(true);
        toast.error(err instanceof ApiError ? err.message : t("Vereine konnten nicht geladen werden."));
      });
    return () => {
      aktuell = false;
    };
    // t bewusst nicht in der Liste: nur für die Fehlermeldung, ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freigegeben]);

  // Die Gruppen des gewählten Vereins - einmal je Verein, beim Wechsel zurück aus dem Zwischenspeicher.
  useEffect(() => {
    if (!gewaehlt || gruppen[gewaehlt]) return;
    let aktuell = true;
    api
      .get<Group[]>(`/api/clubs/${gewaehlt}/groups`)
      .then((gs) => aktuell && setGruppen((alt) => ({ ...alt, [gewaehlt]: gs })))
      .catch(() => aktuell && setGruppen((alt) => ({ ...alt, [gewaehlt]: [] })));
    return () => {
      aktuell = false;
    };
  }, [gewaehlt, gruppen]);

  const termineDesVereins = useMemo(() => termine.filter((s) => s.clubId === gewaehlt), [termine, gewaehlt]);

  if (weg || !freigegeben || (vereine === null && !ladefehler)) {
    return (
      <div aria-busy="true" className="platzhalter-verzoegert flex flex-col gap-4">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-8 w-40 rounded-md bg-card motion-safe:animate-pulse" />
        <div className="h-32 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  if (ladefehler || !vereine || vereine.length === 0 || !gewaehlt) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Verein")}</h1>
        <p className="text-sm text-muted-foreground">{t("Vereine konnten nicht geladen werden.")}</p>
        <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
          {t("Erneut versuchen")}
        </Button>
      </div>
    );
  }

  const verein = vereine.find((v) => v.id === gewaehlt)!;
  const mein = meine.find((c) => c.id === gewaehlt);
  const meineGruppen = (gruppen[gewaehlt] ?? []).filter((g) => g.myRelation === 2 || g.myRelation === 3);
  const leitetGruppe = meineGruppen.some((g) => g.myRelation === 3);
  const trainerBereich = (mein?.isTrainer || leitetGruppe) && moduleEnabled(MODULE.gruppentraining);
  const kannVerwalten = !!mein && (mein.canManage || mein.canManageMembers || mein.canAppointTrainers || mein.isTrainer);
  const anfragen = counts ? offeneAnfragen(counts) : 0;
  const amt =
    trainerBereich ||
    !!mein?.canManageExams ||
    !!mein?.canViewWork ||
    !!mein?.canManageMembers ||
    anfragen > 0 ||
    kannVerwalten ||
    !!mein?.canViewOverview;

  const naechsterTermin = (gruppeId: string) => {
    const s = termineDesVereins.find((x) => x.groupId === gruppeId && x.status === 0 && new Date(x.startsAt).getTime() > Date.now());
    return s
      ? new Date(s.startsAt).toLocaleString(ort, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
      : null;
  };

  return (
    <div className="flex flex-col gap-6 motion-safe:animate-einblenden">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{vereine.length === 1 ? verein.name : t("Verein")}</h1>
        {vereine.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {vereine.map((v) => (
              <Chip
                key={v.id}
                kompakt
                gewaehlt={v.id === gewaehlt}
                onClick={() => {
                  setGewaehlt(v.id);
                  merkeVerein(v.id);
                }}
              >
                {v.name}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {!nurGruppe.has(gewaehlt) && <NaechsteTermine clubId={gewaehlt} onGeladen={setTermineDa} />}

      <Neuigkeiten clubId={gewaehlt} vereinsname={verein.name} onGeladen={setNeuigkeitenDa} />

      {/* Freiwillig und ohne Gegenleistung: Sobald ein Beitrag etwas freischaltet, wäre er rechtlich ein Verkauf. */}
      {neuigkeitenDa === gewaehlt && (termineDa === gewaehlt || nurGruppe.has(gewaehlt)) && (
        <section className="flex flex-col gap-3">
          <SectionHeading icon={Heart} title={t("Dogity unterstützen")} />
          <Card className="items-start px-(--card-spacing)">
            <p className="text-sm">
              {t("Alle Vereinsfunktionen sind zurzeit kostenlos. Dogity entsteht in der Freizeit und läuft auf selbst bezahlten Servern. Wenn es euch im Verein hilft, freue ich mich über einen kleinen Beitrag.")}
            </p>
            <SupportButton />
            <p className="text-xs text-muted-foreground">
              {t("Freiwillig und bitte privat, nicht aus der Vereinskasse. Ein Beitrag schaltet nichts frei.")}
            </p>
          </Card>
        </section>
      )}

      {meineGruppen.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeading icon={Users} title={t("Meine Gruppen")} />
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {meineGruppen.map((g) => {
                const termin = naechsterTermin(g.id);
                const zeile = [g.trainerName ? t("Leitung: {name}", { name: g.trainerName }) : null, termin ? t("Nächster Termin: {datum}", { datum: termin }) : null]
                  .filter(Boolean)
                  .join(" · ");
                return <Werkzeug key={g.id} href="/clubs" icon={Users} titel={g.name} zeile={zeile || t("Kein Termin geplant")} />;
              })}
            </ul>
          </Card>
        </section>
      )}

      {!nurGruppe.has(gewaehlt) && <MeineArbeitseinsaetzeKarte clubId={gewaehlt} />}

      {mein?.nextExam && (
        <section className="flex flex-col gap-3">
          <SectionHeading icon={ClipboardCheck} title={t("Nächste Prüfung")} />
          <p className="text-sm [overflow-wrap:anywhere]">{naechstePruefungText(t, mein.nextExam, sprache)}</p>
        </section>
      )}

      {amt && (
        <section className="flex flex-col gap-3">
          <SectionHeading icon={ListChecks} title={t("Für dein Amt")} />
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {trainerBereich && (
                <>
                  <Werkzeug href="/trainer" icon={Users} titel={t("Trainer-Übersicht")} zeile={t("Gruppen, betreute Hunde und Offenes auf einen Blick.")} />
                  {mein?.isTrainer && (
                    <>
                      <Werkzeug href="/trainer/group-training" icon={ClipboardList} titel={t("Gruppentraining")} zeile={t("Einheiten und Bausteine")} />
                      <Werkzeug href="/trainer/schedule" icon={CalendarDays} titel={t("Terminplanung")} zeile={t("Termine und Serien")} />
                    </>
                  )}
                </>
              )}
              {mein?.canManageExams && (
                <Werkzeug href="/trainer/pruefungen" icon={ClipboardCheck} titel={t("Prüfungen")} zeile={t("Prüfungstage, Meldeliste und Ergebnisse")} />
              )}
              {mein?.canViewWork && (
                <Werkzeug href="/trainer/arbeitseinsaetze" icon={HandHelping} titel={t("Arbeitseinsätze")} zeile={t("Wer wie oft im Verein geholfen hat")} />
              )}
              {(mein?.canManageMembers || anfragen > 0) && (
                <Werkzeug
                  href="/trainer/anfragen"
                  icon={ListChecks}
                  titel={t("Anfragen")}
                  zeile={anfragen > 0 ? t("{n} offen", { n: anfragen }) : t("Beitrittsanfragen an Verein und Gruppen")}
                />
              )}
              {(kannVerwalten || mein?.canViewOverview) && (
                <Werkzeug
                  href={`/trainer/verein?verein=${gewaehlt}&from=${encodeURIComponent("/verein")}`}
                  icon={Building2}
                  titel={kannVerwalten ? t("Verein verwalten") : t("Vereinsübersicht")}
                  zeile={kannVerwalten ? t("Verein, Mitglieder, eigene Sportarten") : t("Zahlen und Mitglieder des Vereins")}
                />
              )}
            </ul>
          </Card>
        </section>
      )}

      <Link href="/clubs" className="inline-flex min-h-11 items-center self-start text-sm font-medium text-primary-text">
        {t("Alle Vereine")}
      </Link>
    </div>
  );
}
