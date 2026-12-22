"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { sportartenCacheLeeren } from "@/lib/sportarten";
import { rollenVon } from "@/lib/vereinsrollen";
import { naechstePruefungText } from "@/lib/pruefungen";
import { VEREIN_GRUENDEN, VereinsantragSection } from "@/components/clubs/vereinsantrag-section";
import { MeineGruppenSection } from "@/components/clubs/meine-gruppen-section";
import { MeineArbeitseinsaetzeKarte } from "@/components/arbeitseinsaetze/meine-karte";
import type { Club, ClubSummary, ClubMembership, Group } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AktionenMenue } from "@/components/ui/aktionen-menue";
import { Building2, LogOut, Users } from "lucide-react";
import { toast } from "sonner";

import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { useProfil } from "@/lib/use-profil";
import { Ladefehler } from "@/components/ui/ladefehler";
function membershipFor(memberships: ClubMembership[], clubId: string): ClubMembership | undefined {
  // Bei mehrfachen Anfragen (z.B. nach Ablehnung erneut angefragt) zählt
  // die jüngste Zeile.
  return memberships
    .filter((m) => m.clubId === clubId)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))[0];
}

export default function ClubsPage() {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const sprache = useSprache();
  const { profil } = useProfil();
  const [clubs, setClubs] = useState<ClubSummary[] | null>(null);
  const [ladeFehler, setLadeFehler] = useState(false);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [groupsByClub, setGroupsByClub] = useState<Record<string, Group[]>>({});
  // Die Vereine, in denen ich eine Rolle habe - samt Rechten (für den Link "Verein verwalten").
  const [meineVereine, setMeineVereine] = useState<Club[]>([]);
  const [joiningClubId, setJoiningClubId] = useState<string | null>(null);
  const [leavingClubId, setLeavingClubId] = useState<string | null>(null);
  const [antwortClubId, setAntwortClubId] = useState<string | null>(null);
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  // Zählt hoch, wenn hier unten eine Einladung angenommen wird - die Liste
  // "Deine Gruppen" oben lädt dann neu.
  const [gruppenStand, setGruppenStand] = useState(0);

  async function loadGroups(approvedClubIds: string[]) {
    const entries = await Promise.all(
      approvedClubIds.map((id) =>
        api
          .get<Group[]>(`/api/clubs/${id}/groups`)
          .then((gs) => [id, gs] as [string, Group[]])
          .catch(() => [id, []] as [string, Group[]]),
      ),
    );
    setGroupsByClub(Object.fromEntries(entries));
  }

  async function loadAll() {
    try {
      const [clubsData, membershipsData] = await Promise.all([
        api.get<ClubSummary[]>("/api/clubs"),
        api.get<ClubMembership[]>("/api/clubs/my-memberships"),
      ]);
      setLadeFehler(false);
      setClubs(clubsData);
      setMemberships(membershipsData);

      // Gruppen auch für Vereine laden, in denen man eine Rolle hat, ohne
      // Mitglied zu sein - die sahen ihre eigenen Gruppen hier sonst gar nicht.
      const meine = await api.get<Club[]>("/api/clubs/mine").catch(() => [] as Club[]);
      setMeineVereine(meine);
      const visibleIds = Array.from(
        new Set([...membershipsData.filter((m) => m.status === 1).map((m) => m.clubId), ...meine.map((c) => c.id)]),
      );
      if (visibleIds.length > 0) await loadGroups(visibleIds);
    } catch (err) {
      setLadeFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Vereine konnten nicht geladen werden."));
    }
  }

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleJoin(clubId: string) {
    setJoiningClubId(clubId);
    try {
      await api.post(`/api/clubs/${clubId}/join-requests`);
      toast.success(t("Beitrittsanfrage gesendet."));
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Anfrage fehlgeschlagen."));
    } finally {
      setJoiningClubId(null);
    }
  }

  // Eingeladen ist noch kein Mitglied: Erst "Annehmen" macht daraus eine
  // Mitgliedschaft, und bis dahin kennt der Verein nur die Adresse, die er
  // selbst eingetippt hat.
  async function handleInvitation(clubId: string, annehmen: boolean) {
    setAntwortClubId(clubId);
    try {
      await api.post(`/api/clubs/${clubId}/invitation/${annehmen ? "accept" : "decline"}`);
      sportartenCacheLeeren();
      toast.success(annehmen ? t("Einladung angenommen.") : t("Einladung abgelehnt."));
      // Neu laden: Nach dem Annehmen erscheinen die Gruppen des Vereins.
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das hat nicht geklappt."));
    } finally {
      setAntwortClubId(null);
    }
  }

  async function handleLeave(clubId: string, clubName: string) {
    if (!(await rueckfrage({ titel: t("„{name}“ wirklich verlassen?", { name: clubName }), bestaetigen: t("Verlassen") }))) return;
    setLeavingClubId(clubId);
    try {
      await api.delete(`/api/clubs/${clubId}/membership`);
      sportartenCacheLeeren();
      toast.success(t("Verein verlassen."));
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Verlassen fehlgeschlagen."));
    } finally {
      setLeavingClubId(null);
    }
  }

  async function handleJoinGroup(groupId: string, eingeladen = false) {
    setJoiningGroupId(groupId);
    try {
      await api.post(`/api/groups/${groupId}/join-requests`);
      toast.success(eingeladen ? t("Einladung angenommen.") : t("Gruppenanfrage gesendet."));
      if (eingeladen) setGruppenStand((n) => n + 1);
      // Ohne Neuladen stünde weiter "Beitreten" da und man tippt ein zweites Mal.
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Gruppenanfrage fehlgeschlagen."));
    } finally {
      setJoiningGroupId(null);
    }
  }

  // Wer eingeladen ist, wartet auf eine Antwort - diese Vereine zuerst.
  const eingeladen = (clubId: string) => membershipFor(memberships, clubId)?.status === 3;
  const geordnet = [...(clubs ?? [])].sort((a, b) => Number(eingeladen(b.id)) - Number(eingeladen(a.id)));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Vereine")}</h1>
        <p className="text-muted-foreground">
{t("Tritt einem Verein bei - der Verein gibt deine Anfrage frei.")}
        </p>
        {/* Vorher nur als grauer Knopf unter der ganzen Vereinsliste - kaum zu finden. */}
        {!profil?.guestUntil && (
          <a href={`#${VEREIN_GRUENDEN}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-text">
            <Building2 className="size-4 shrink-0" aria-hidden />
            {t("Dein Verein fehlt? Verein gründen")}
          </a>
        )}
      </div>

      <MeineGruppenSection key={gruppenStand} onChanged={loadAll} />

      {clubs === null && ladeFehler ? (
        <Ladefehler text={t("Vereine konnten nicht geladen werden.")} onNochmal={() => void loadAll()} />
      ) : clubs === null ? (
        <div aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-32 rounded-xl bg-card motion-safe:animate-pulse" />
          <div className="h-32 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : clubs.length === 0 ? (
        <p className="text-sm text-muted-foreground motion-safe:animate-einblenden">{t("Noch keine Vereine vorhanden.")}</p>
      ) : (
        <div className="flex flex-col gap-4 motion-safe:animate-einblenden">
          {geordnet.map((club) => {
            const membership = membershipFor(memberships, club.id);
            const isApproved = membership?.status === 1;
            // Gruppen, in denen ich Mitglied bin, stehen schon oben unter "Deine Gruppen"
            // (dieselbe Quelle: aktive Mitgliedschaft) - hier nicht noch einmal.
            const groups = (groupsByClub[club.id] ?? []).filter((g) => g.myRelation !== 2);
            const rollen = rollenVon(club.roles ?? 0);
            // Gibt es in diesem Verein für meine Rollen etwas zu tun? Der Vorstand allein hat nur die Übersicht - ohne Trainer-Navigation führt dieser Link dorthin.
            const meiner = meineVereine.find((m) => m.id === club.id);
            const kannVerwalten = !!meiner && (meiner.canManage || meiner.canManageMembers || meiner.canAppointTrainers || meiner.isTrainer);
            const kannVerwaltenOderLesen = kannVerwalten || !!meiner?.canViewOverview;
            return (
              <Card key={club.id}>
                <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                  <Building2 className="size-8 shrink-0 text-primary-text" />
                  <div className="min-w-0 flex-1">
                    <CardTitle className="[overflow-wrap:anywhere]">{club.name}</CardTitle>
                    {club.description && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{club.description}</p>}
                  </div>
                  {isApproved && (
                    <AktionenMenue
                      label={t("Aktionen für {name}", { name: club.name })}
                      disabled={leavingClubId === club.id}
                      aktionen={[
                        {
                          label: leavingClubId === club.id ? t("Wird verlassen…") : t("Verein verlassen"),
                          icon: LogOut,
                          onSelect: () => handleLeave(club.id, club.name),
                          destruktiv: true,
                        },
                      ]}
                    />
                  )}
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  {rollen.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {rollen.map((r) => (
                        <Badge key={r.bit} variant="secondary">
                          {t(r.name)}
                        </Badge>
                      ))}
                      {kannVerwaltenOderLesen && (
                        <Link
                          href={`/trainer/verein?verein=${club.id}&from=${encodeURIComponent("/clubs")}`}
                          className={buttonVariants({ size: "sm", variant: "ghost" })}
                        >
                          {kannVerwalten ? t("Verein verwalten") : t("Vereinsübersicht")}
                        </Link>
                      )}
                    </div>
                  )}
                  {/* Training, Vorstand und die Prüfungsleitung wissen vom nächsten Prüfungstag - ohne Link, die Meldeliste sieht nur die Prüfungsleitung. */}
                  {meiner?.nextExam && (
                    <p className="text-sm [overflow-wrap:anywhere]">{naechstePruefungText(t, meiner.nextExam, sprache)}</p>
                  )}
                  {/* Jedes Mitglied sieht die eigenen Arbeitseinsätze (nur, wenn es welche gibt). */}
                  {(isApproved || rollen.length > 0) && <MeineArbeitseinsaetzeKarte clubId={club.id} />}
                  {isApproved ? (
                    <div className="flex items-center gap-2">
                      <Badge>{t("Mitglied")}</Badge>
                    </div>
                  ) : club.isTrainer ? (
                    // Wer eine Rolle hat, hat keine Mitgliedschaftszeile und gehört
                    // trotzdem dazu - "Beitreten" wäre hier falsch; die Rollen stehen oben.
                    null
                  ) : membership?.status === 0 ? (
                    <Badge variant="secondary">{t("Anfrage ausstehend")}</Badge>
                  ) : membership?.status === 3 ? (
                    <div className="flex min-w-0 flex-col gap-2 border-t pt-3">
                      <p className="text-sm font-medium [overflow-wrap:anywhere]">
                        {t("„{verein}“ lädt dich ein", { verein: club.name })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t("Nimmst du an, bist du Mitglied im Verein - die Trainer:innen sehen dann deinen Namen und deine E-Mail-Adresse.")}
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <Button size="sm" disabled={antwortClubId === club.id} onClick={() => handleInvitation(club.id, true)}>
                          {t("Annehmen")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={antwortClubId === club.id}
                          onClick={() => handleInvitation(club.id, false)}
                        >
                          {t("Ablehnen")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" disabled={joiningClubId === club.id} onClick={() => handleJoin(club.id)}>
                      {joiningClubId === club.id ? t("Wird gesendet…") : t("Beitreten")}
                    </Button>
                  )}

                  {groups.length > 0 && (
                    <div className="flex flex-col gap-2 border-t pt-3">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("Gruppen")}</p>
                      {groups.map((g) => (
                        <div key={g.id} className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2 text-sm">
                            <Users className="size-4 shrink-0 text-muted-foreground" />
                            <span className="[overflow-wrap:anywhere]">{g.name}</span>
                            <Badge variant="outline" className="shrink-0 text-xs">
                              {g.memberCount === 1
                                ? t("1 Mitglied")
                                : t("{n} Mitglieder", { n: g.memberCount })}
                            </Badge>
                          </div>
                          {/* Beitreten nur, wenn man wirklich außen vor ist -
                              Trainer:innen und Mitgliedern bot die Seite vorher
                              denselben Knopf an. */}
                          {g.myRelation === 3 ? (
                            <Badge variant="secondary" className="shrink-0">{t("Trainer:in")}</Badge>
                          ) : g.myRelation === 2 ? (
                            <Badge variant="secondary" className="shrink-0">{t("Mitglied")}</Badge>
                          ) : g.myRelation === 1 ? (
                            <Badge variant="outline" className="shrink-0">{t("Anfrage ausstehend")}</Badge>
                          ) : g.myRelation === 4 ? (
                            // Eingeladen: Beitreten heißt hier Annehmen - das
                            // Backend wertet die Anfrage als Zusage.
                            <Button
                              size="sm"
                              disabled={joiningGroupId === g.id}
                              onClick={() => handleJoinGroup(g.id, true)}
                            >
                              {joiningGroupId === g.id ? t("Wird gesendet…") : t("Einladung annehmen")}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-primary-text"
                              disabled={joiningGroupId === g.id}
                              onClick={() => handleJoinGroup(g.id)}
                            >
                              {joiningGroupId === g.id ? t("Wird gesendet…") : t("Beitreten")}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <VereinsantragSection />
    </div>
  );
}
