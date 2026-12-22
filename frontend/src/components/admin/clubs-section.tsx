"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Club, ClubDetail } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, UserPlus, Trash2, ChevronDown, Download, Package } from "lucide-react";
import { toast } from "sonner";

import { useSprache, useT } from "@/lib/i18n";
import { useVorschauVereinsleben } from "@/lib/system-features";
import {
  RECHNUNGSLISTE_DATEI,
  laeuftBald,
  paketFarbe,
  paketText,
  paketZahlen,
  paketZusammenfassung,
  rechnungslisteAlsCsv,
  type Vereinspaket,
} from "@/lib/vereinspaket";
import { Chip } from "@/components/ui/chip";
import { VereinspaketSheet } from "@/components/admin/vereinspaket-sheet";
import { ClubRolesSection } from "@/components/trainer/club-roles-section";
export function ClubsSection() {
  const t = useT();
  const sprache = useSprache();
  const vereinsleben = useVorschauVereinsleben();
  const [pakete, setPakete] = useState<Vereinspaket[]>([]);
  const [nurBald, setNurBald] = useState(false);
  const [paketOffen, setPaketOffen] = useState<Vereinspaket | null>(null);
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [memberEmail, setMemberEmail] = useState("");
  // Zählt hoch, wenn sich unten in der Mitgliederliste etwas ändert: Dann lädt
  // die Rollenkarte neu. Ihre eigenen Änderungen lädt sie selbst nach - ein
  // Neuaufbau schlösse dabei den offenen Rollen-Editor.
  const [rollenStand, setRollenStand] = useState(0);

  async function ladeDetail(clubId: string) {
    setDetail(await api.get<ClubDetail>(`/api/admin/clubs/${clubId}`));
  }

  /**
   * Aktion ausführen, Erfolg melden, Detailansicht nachladen - und im
   * Fehlerfall die Meldung des Servers zeigen.
   *
   * Dieser Ablauf stand sechsmal wortgleich im Modul (Trainer zuweisen und
   * entfernen, Mitglied hinzufügen und entfernen, befördern, aufklappen).
   * Sechs Kopien heißt: Wer den Ablauf ändert, ändert ihn an fünf Stellen
   * nicht.
   */
  async function mitDetailAktualisierung(
    aktion: () => Promise<void>,
    erfolg: string,
    fehler: string,
    clubId: string,
    auchListe = false,
  ) {
    try {
      await aktion();
      toast.success(erfolg);
      await ladeDetail(clubId);
      setRollenStand((n) => n + 1);
      if (auchListe) await loadClubs();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : fehler);
    }
  }

  async function ladePakete() {
    try {
      setPakete(await api.get<Vereinspaket[]>("/api/admin/clubs/pakete"));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Vereinspakete konnten nicht geladen werden."));
    }
  }

  function rechnungslisteSpeichern() {
    const datei = new Blob([rechnungslisteAlsCsv(t, pakete, sprache)], { type: "text/csv;charset=utf-8" });
    const adresse = URL.createObjectURL(datei);
    const link = document.createElement("a");
    link.href = adresse;
    link.download = RECHNUNGSLISTE_DATEI;
    // Safari lädt nur herunter, wenn das Element im Dokument hängt.
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(adresse);
  }

  async function loadClubs() {
    try {
      const data = await api.get<Club[]>("/api/admin/clubs");
      setClubs(data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Vereine konnten nicht geladen werden."));
    }
  }

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    loadClubs();
  }, []);

  useEffect(() => {
    // Das Vereinspaket gibt es nur hinter dem Schalter Vereinsleben (sonst antwortet der Server mit 404).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (vereinsleben) ladePakete();
    // t bewusst nicht in der Liste: nur für die Fehlermeldung.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vereinsleben]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await api.post("/api/admin/clubs", { name, description: description || null });
      toast.success(t("Verein angelegt."));
      setName("");
      setDescription("");
      await loadClubs();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Verein konnte nicht angelegt werden."));
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleClub(clubId: string) {
    if (expandedClubId === clubId) {
      setExpandedClubId(null);
      setDetail(null);
      return;
    }
    setExpandedClubId(clubId);
    try {
      await ladeDetail(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Verein konnte nicht geladen werden."));
    }
  }

  async function handleAddMember(clubId: string, e: React.FormEvent) {
    e.preventDefault();
    if (!memberEmail.trim()) return;
    await mitDetailAktualisierung(
      async () => {
        await api.post(`/api/admin/clubs/${clubId}/members`, { email: memberEmail });
        setMemberEmail("");
      },
      t("Mitglied hinzugefügt."),
      "Zuweisung fehlgeschlagen.",
      clubId,
    );
  }

  async function handleRemoveMember(clubId: string, userId: string) {
    await mitDetailAktualisierung(
      () => api.delete(`/api/admin/clubs/${clubId}/members/${userId}`),
      t("Mitglied entfernt."),
      t("Entfernen fehlgeschlagen."),
      clubId,
    );
  }

  async function handlePromoteMember(clubId: string, userEmail: string) {
    // Beförderung zum Trainer: wir nutzen den bestehenden Trainer-Assign-
    // Endpoint, der eine E-Mail entgegennimmt.
    await mitDetailAktualisierung(
      () => api.post(`/api/admin/clubs/${clubId}/trainers`, { email: userEmail }),
      t("Mitglied zur Trainer:in befördert."),
      t("Beförderung fehlgeschlagen."),
      clubId,
      true,
    );
  }

  return (
    // Ohne eigene Titelzeile: Die Seite /admin/vereine trägt den Titel schon.
    // Die Liste steht oben - angelegt wird selten (meist über einen Antrag),
    // nachgesehen oft.
    <div className="flex flex-col gap-6">
      {clubs === null ? (
        <p className="text-sm text-muted-foreground">{t("Lädt…")}</p>
      ) : clubs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Noch keine Vereine angelegt.")}</p>
      ) : (
        <>
        {vereinsleben && pakete.length > 0 && (
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm [overflow-wrap:anywhere]">{paketZusammenfassung(t, paketZahlen(pakete))}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Chip kompakt gewaehlt={nurBald} haken onClick={() => setNurBald((v) => !v)}>
                {t("Läuft bald aus")}
              </Chip>
              <Button type="button" size="sm" variant="ghost" onClick={rechnungslisteSpeichern}>
                <Download className="size-4" />
                {t("Rechnungsliste (CSV)")}
              </Button>
            </div>
          </div>
        )}
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl bg-card text-sm ring-1 ring-foreground/10">
          {clubs.filter((c) => !nurBald || laeuftBald(pakete.find((p) => p.clubId === c.id) ?? { status: 0, giltBis: null })).map((club) => {
            const isOpen = expandedClubId === club.id;
            const paket = pakete.find((p) => p.clubId === club.id);
            return (
              <li key={club.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
                  onClick={() => toggleClub(club.id)}
                >
                  {/* Name und Beschreibung über die ganze Breite, die Zahlen
                      darunter: Nebeneinander drückten die Abzeichen den Namen
                      bei 375 px auf eine Wortbreite zusammen. */}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium [overflow-wrap:anywhere]">{club.name}</span>
                    {club.description && (
                      <span className="block text-muted-foreground [overflow-wrap:anywhere]">{club.description}</span>
                    )}
                    <span className="mt-1 flex flex-wrap gap-1">
                      <Badge variant="secondary">
                        {club.trainerCount === 1 ? t("1 Trainer:in") : t("{n} Trainer:innen", { n: club.trainerCount })}
                      </Badge>
                      <Badge variant="secondary">
                        {club.groupCount === 1 ? t("1 Gruppe") : t("{n} Gruppen", { n: club.groupCount })}
                      </Badge>
                    </span>
                    {vereinsleben && paket && (
                      <span className={`mt-1 block font-medium [overflow-wrap:anywhere] ${paketFarbe(paket.status)}`}>
                        {t("Paket: {stand}", { stand: paketText(t, paket, sprache) })}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`size-5 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {isOpen && detail && (
                  <div className="flex flex-col gap-4 border-t px-4 py-3">
                    {vereinsleben && paket && (
                      <Button type="button" variant="ghost" className="self-start" onClick={() => setPaketOffen(paket)}>
                        <Package className="size-4" />
                        {t("Vereinspaket bearbeiten")}
                      </Button>
                    )}
                    {/* Rollen vergeben und entziehen wie die Verwaltung des Vereins - der Admin darf zusätzlich
                        Personen ohne Mitgliedschaft berufen (der erste Eintrag eines neuen Vereins). Die Karte
                        lädt sich neu, sobald sich unten etwas ändert (key). */}
                    <ClubRolesSection
                      key={`rollen-${club.id}-${rollenStand}`}
                      clubId={club.id}
                      istAdmin
                      onGeaendert={() => Promise.all([ladeDetail(club.id), loadClubs()]).then(() => undefined)}
                    />

                    <div className="flex flex-col gap-2 border-t pt-3">
                      <p className="font-medium">{t("Mitglieder")}</p>
                      {detail.members.length === 0 ? (
                        <p className="text-muted-foreground">{t("Noch keine Mitglieder.")}</p>
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {detail.members.map((m) => (
                            // gap-2 + min-w-0 + flex-wrap: Eine lange
                            // E-Mail-Adresse schob die Knöpfe sonst aus der
                            // Zeile - Flex-Kinder haben von Haus aus
                            // min-width:auto und schrumpfen nicht.
                            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                              <span className="min-w-[10rem] flex-1 [overflow-wrap:anywhere]">
                                {m.firstName} {m.lastName} <span className="text-muted-foreground">({m.email})</span>
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                {/* Wer schon Trainer:in ist, braucht die
                                    Beförderung nicht angeboten zu bekommen; wer
                                    eine andere Rolle hat, ändert sie über die
                                    Rollenkarte des Vereins - "Zur Trainer:in" ginge
                                    daran vorbei. */}
                                {m.isTrainer ? (
                                  <Badge variant="secondary">{t("Trainer")}</Badge>
                                ) : m.hatRolle ? null : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handlePromoteMember(club.id, m.email)}
                                    title={t("Zur Trainer:in befördern")}
                                  >
                                    {t("Zur Trainer:in")}
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleRemoveMember(club.id, m.userId)}
                                  title={t("Aus Verein entfernen")}
                                  aria-label={t("Aus Verein entfernen")}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                      <form onSubmit={(e) => handleAddMember(club.id, e)} className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          type="email"
                          placeholder="mitglied@example.com"
                          aria-label={t("E-Mail des Mitglieds")}
                          className="h-11 sm:flex-1"
                          value={memberEmail}
                          onChange={(e) => setMemberEmail(e.target.value)}
                          required
                        />
                        <Button type="submit" variant="outline" className="h-11">
                          <UserPlus className="size-4" />
                          {t("Mitglied hinzufügen")}
                        </Button>
                      </form>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}

      <VereinspaketSheet
        paket={paketOffen}
        onOpenChange={(offen) => !offen && setPaketOffen(null)}
        onGespeichert={() => {
          setPaketOffen(null);
          ladePakete();
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-5 shrink-0" />
            {t("Verein anlegen")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex flex-col gap-2 sm:flex-1">
              <Label htmlFor="club-name">{t("Name")}</Label>
              <Input id="club-name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2 sm:flex-1">
              <Label htmlFor="club-description">{t("Beschreibung (optional)")}</Label>
              <Input
                id="club-description"
                className="h-11"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Button type="submit" className="h-11" disabled={submitting}>
              <Plus className="size-4" />
              {t("Anlegen")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
