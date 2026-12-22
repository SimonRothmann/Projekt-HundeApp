"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, HandHelping, Users } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useVorschauVereinsleben } from "@/lib/system-features";
import type { Club } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CatalogSection } from "@/components/sports/catalog-section";
import { ClubAnfragenKarte } from "@/components/trainer/club-anfragen-karte";
import { ClubEinrichtungKarte } from "@/components/trainer/club-einrichtung-karte";
import { ClubOeffentlicheSeite } from "@/components/trainer/club-oeffentliche-seite";
import { ClubInviteSection } from "@/components/trainer/club-invite-section";
import { ClubMembersSection } from "@/components/trainer/club-members-section";
import { ClubOverviewSection } from "@/components/trainer/club-overview-section";
import { ClubRolesSection } from "@/components/trainer/club-roles-section";
import { ClubStammdatenSection } from "@/components/trainer/club-stammdaten-section";
import { VereinspaketHinweis } from "@/components/trainer/vereinspaket-hinweis";
import { Ladefehler } from "@/components/ui/ladefehler";

/**
 * Alles, was zum Verein gehört - je nach Rolle: Vereinsübersicht (Vorstand,
 * Verwaltung), Stammdaten (Verwaltung), Rollen im Verein (Ausbildungswart:in,
 * Verwaltung), Beitrittsanfragen, Einladungslink und Mitglieder
 * (Mitgliederverwaltung, Verwaltung) und der vereinseigene Katalog (Trainer:innen). Das lag früher als Block ganz unten auf der
 * Trainer-Übersicht, mit je einer Karte pro Verein untereinander.
 *
 * Bei mehreren Vereinen wählt man oben EINEN aus - die Seite zeigt dann nur
 * dessen Bereiche statt aller Vereine hintereinander. Der Server entscheidet
 * über die Rechte und liefert sie mit den Vereinen mit; die Seite blendet nur
 * aus. Sie ist auch für Personen ohne Trainer-Rolle da (Mitgliederverwaltung, Vorstand):
 * Sie erreichen sie über die Vereinsseite, nicht über die Trainer-Navigation.
 */
export default function TrainerVereinPage() {
  const t = useT();
  const vereinsleben = useVorschauVereinsleben();
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [gewaehlt, setGewaehlt] = useState("");
  const [ladeFehler, setLadeFehler] = useState(false);
  // Zählen hoch, wenn die jeweils andere Liste veraltet ist (Rolle vergeben -> Mitgliederliste; Mitglied befördert -> Rollenliste).
  const [mitgliederStand, setMitgliederStand] = useState(0);
  const [rollenStand, setRollenStand] = useState(0);
  // Zählt nach dem Speichern der Stammdaten hoch: Die Checkliste "Verein einrichten" lädt dann neu.
  const [stammdatenStand, setStammdatenStand] = useState(0);

  const laden = useCallback(async () => {
    try {
      setClubs(await api.get<Club[]>("/api/clubs/mine"));
    } catch (err) {
      setLadeFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Vereine konnten nicht geladen werden."));
    }
    // t bewusst nicht in der Liste: nur für die Fehlermeldung, ein Sprachwechsel soll nicht neu laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laden();
    // Der Link von der Vereinsseite nennt den Verein (?verein=...); ein unbekannter fällt auf den ersten zurück.
    setGewaehlt(new URLSearchParams(window.location.search).get("verein") ?? "");
  }, [laden]);

  if (clubs === null && ladeFehler) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Verein")}</h1>
        <Ladefehler text={t("Vereine konnten nicht geladen werden.")} onNochmal={() => void laden()} />
      </div>
    );
  }

  if (clubs === null) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
        <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );
  }

  if (clubs.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Verein")}</h1>
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground">
            {t("Du hast in keinem Verein eine Rolle. Einladungslink, Mitglieder und Katalog findest du hier, sobald ein Verein dir eine Rolle gegeben hat.")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const club = clubs.find((c) => c.id === gewaehlt) ?? clubs[0];
  // Falls eine Rolle (noch) ohne eigene Funktion dazukommt: die Seite sagt es, statt leer zu bleiben.
  const hatAbschnitte = club.canManage || club.canAppointTrainers || club.canManageMembers || club.isTrainer || club.canViewOverview;

  // Sprungleiste: nur die Abschnitte, die diese Rolle sieht. Ab drei lohnt sie
  // sich - darunter passt alles auf einen Blick. Die Mitgliederliste lag sonst
  // hinter bis zu sechs anderen Abschnitten.
  const sprungziele = [
    club.canViewOverview && { id: "verein-uebersicht", label: t("Übersicht") },
    club.canManage && { id: "verein-stammdaten", label: t("Stammdaten") },
    club.canAppointTrainers && { id: "verein-rollen", label: t("Rollen") },
    club.canManageMembers && { id: "verein-anfragen", label: t("Anfragen") },
    club.canManageMembers && { id: "verein-einladung", label: t("Einladung") },
    club.canManageMembers && { id: "verein-mitglieder", label: t("Mitglieder") },
    club.isTrainer && { id: "verein-katalog", label: t("Katalog") },
  ].filter((z): z is { id: string; label: string } => z !== false);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Verein")}</h1>
        {clubs.length === 1 && <p className="text-muted-foreground [overflow-wrap:anywhere]">{club.name}</p>}
      </div>

      {clubs.length > 1 && (
        <div role="radiogroup" aria-label={t("Verein")} className="flex flex-wrap gap-2">
          {clubs.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={c.id === club.id}
              onClick={() => setGewaehlt(c.id)}
              className={cn(
                "inline-flex min-h-9 max-w-full min-w-0 items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors coarse:min-h-11",
                c.id === club.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background hover:bg-muted",
              )}
            >
              <span className="truncate">{c.name}</span>
            </button>
          ))}
        </div>
      )}

      {sprungziele.length >= 3 && (
        <nav aria-label={t("Abschnitte")} className="flex flex-wrap gap-2">
          {sprungziele.map((z) => (
            <Chip
              key={z.id}
              kompakt
              onClick={() => document.getElementById(z.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              {z.label}
            </Chip>
          ))}
        </nav>
      )}

      {!hatAbschnitte && (
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground">
            {t("Mit deiner Rolle gibt es hier noch nichts zu tun.")}
          </CardContent>
        </Card>
      )}

      {vereinsleben && club.canManage && <ClubEinrichtungKarte key={`einrichtung-${club.id}-${stammdatenStand}`} clubId={club.id} />}
      {vereinsleben && club.canManage && <ClubOeffentlicheSeite key={`oeffentlich-${club.id}`} clubId={club.id} clubName={club.name} />}
      {/* key: Jeder Verein bekommt frische Abschnitte - sonst zeigt die
          Mitgliederliste beim Wechsel noch den vorigen Verein, bis die neue geladen ist. */}
      {club.canViewOverview && (
        <div id="verein-uebersicht" className="scroll-mt-20">
          <ClubOverviewSection key={`uebersicht-${club.id}`} clubId={club.id} />
        </div>
      )}
      {/* Der Vorstand ohne Trainer-Rolle hat kein Trainer-Menü - von hier kommt er zu den Arbeitseinsätzen. */}
      {club.canViewWork && (
        <Link
          href={`/trainer/arbeitseinsaetze?verein=${club.id}&from=${encodeURIComponent(`/trainer/verein?verein=${club.id}`)}`}
          className="flex min-w-0 items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-accent/30 coarse:min-h-14"
        >
          <HandHelping className="size-5 shrink-0 text-primary-text" aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium">{t("Arbeitseinsätze")}</span>
            <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t("Wer wie oft im Verein geholfen hat")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      )}
      {/* Mitgliederliste mit Nummer, Eintritt und Familie (VL8, Vorschau Vereinsleben): der Vorstand findet sie unter "Übersicht". */}
      {vereinsleben && club.canViewOverview && !club.canManageMembers && <MitgliederlisteLink clubId={club.id} />}
      {club.canManage && (
        <div id="verein-stammdaten" className="scroll-mt-20">
          <ClubStammdatenSection key={`stammdaten-${club.id}`} club={club} onGespeichert={async () => {
              await laden();
              setStammdatenStand((n) => n + 1);
            }} />
          {vereinsleben && <VereinspaketHinweis key={`paket-${club.id}`} clubId={club.id} />}
        </div>
      )}
      {club.canAppointTrainers && (
        <div id="verein-rollen" className="scroll-mt-20">
        <ClubRolesSection
          key={`rollen-${club.id}-${rollenStand}`}
          clubId={club.id}
          canManage={club.canManage}
          canAppointTrainers={club.canAppointTrainers}
          mitgliederLesbar={club.canManageMembers}
          onGeaendert={async () => {
            setMitgliederStand((n) => n + 1);
            await laden();
          }}
        />
        </div>
      )}
      {club.canManageMembers && (
        <div id="verein-anfragen" className="scroll-mt-20">
          <ClubAnfragenKarte key={`anfragen-${club.id}`} club={club} />
        </div>
      )}
      {club.canManageMembers && (
        <div id="verein-einladung" className="scroll-mt-20">
          <ClubInviteSection key={`einladung-${club.id}`} club={club} />
        </div>
      )}
      {club.canManageMembers && (
        <div id="verein-mitglieder" className="flex scroll-mt-20 flex-col gap-6">
          {vereinsleben && <MitgliederlisteLink clubId={club.id} />}
          <ClubMembersSection
            key={`mitglieder-${club.id}-${mitgliederStand}`}
            club={club}
            onBefoerdert={() => setRollenStand((n) => n + 1)}
          />
        </div>
      )}
      {club.isTrainer && (
        <div id="verein-katalog" className="scroll-mt-20">
        <CatalogSection
          key={`katalog-${club.id}`}
          scope={{ kind: "club", clubId: club.id, clubName: club.name }}
          title={t("Vereinseigener Katalog · {name}", { name: club.name })}
          description={t("Eigene Sportarten und Übungen dieses Vereins - nur für Mitglieder und Trainer:innen sichtbar.")}
        />
        </div>
      )}
    </div>
  );
}

/** Die Zeile zur Mitgliederliste mit Stammdaten; Zurück führt auf diese Seite des Vereins. */
function MitgliederlisteLink({ clubId }: { clubId: string }) {
  const t = useT();
  return (
    <Link
      href={`/trainer/verein/mitglieder?verein=${clubId}&from=${encodeURIComponent(`/trainer/verein?verein=${clubId}`)}`}
      className="flex min-w-0 items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-accent/30 coarse:min-h-14"
    >
      <Users className="size-5 shrink-0 text-primary-text" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{t("Mitgliederliste")}</span>
        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t("Alle Mitglieder mit Nummer, Eintritt und Familie – auch ohne Dogity")}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
