"use client";

import { useState } from "react";
import { ArrowRightLeft, CheckCircle2, CircleDashed, FileUp, Pencil, Phone, Plus, QrCode as QrIcon, Send, Trash2, TrendingUp, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { telefonLink } from "@/lib/anmeldung";
import { api, ApiError } from "@/lib/api";
import { formatDogAge } from "@/lib/dog-age";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
import { useVorschauVereinsleben } from "@/lib/system-features";
import type { GroupRegistration } from "@/lib/types";
import { Chip } from "@/components/ui/chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AktionenMenue } from "@/components/ui/aktionen-menue";

type Filter = "alle" | "offen" | "waechst";

/**
 * Die Anmeldungen einer Gruppe als Liste: neueste oben, "bezahlt" als Umschalter,
 * Bearbeiten und Löschen im Menü.
 *
 * Die Angemeldeten haben kein Dogity-Konto - das steht auch im Hinweis, damit
 * niemand nach ihnen in der Mitgliederliste sucht.
 */
export function RegistrationList({
  groupId,
  registrierungen,
  onGeaendert,
  onNeu,
  onBearbeiten,
  onUebernehmen,
  onImport,
  onLink,
  onEinladen,
}: {
  groupId: string;
  registrierungen: GroupRegistration[];
  /** Eine Anmeldung wurde ersetzt (bezahlt umgeschaltet) bzw. entfernt (null). */
  onGeaendert: (id: string, neu: GroupRegistration | null) => void;
  onNeu: () => void;
  onBearbeiten: (r: GroupRegistration) => void;
  /** Öffnet die Auswahl der Gruppe, in die die Anmeldung wechselt. */
  onUebernehmen: (r: GroupRegistration) => void;
  onImport: () => void;
  /** Öffnet Anmeldelink und QR-Code. */
  onLink: () => void;
  /** Öffnet den persönlichen Link zur App (nur bei eingeschalteter Vorschau "Vereinsleben"). */
  onEinladen: (r: GroupRegistration) => void;
}) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const vereinsleben = useVorschauVereinsleben();
  const rueckfrage = useRueckfrage();
  const [filter, setFilter] = useState<Filter>("alle");
  const [beschaeftigt, setBeschaeftigt] = useState<string | null>(null);

  const offene = registrierungen.filter((r) => r.paidAt === null).length;
  const herauswachsend = registrierungen.filter((r) => r.growsOut).length;
  const sichtbar =
    filter === "offen"
      ? registrierungen.filter((r) => r.paidAt === null)
      : filter === "waechst"
        ? registrierungen.filter((r) => r.growsOut)
        : registrierungen;

  async function bezahltUmschalten(r: GroupRegistration) {
    const bezahlt = r.paidAt === null;
    // Die Rücknahme ist die gefährliche Richtung: Wer sich vertippt, würde
    // sonst eine Zahlung "vergessen". Das Setzen braucht keine Rückfrage.
    if (!bezahlt && !(await rueckfrage({ titel: t("„Bezahlt“ für {name} zurücknehmen?", { name: r.dogName }), bestaetigen: t("Zurücknehmen") }))) return;
    setBeschaeftigt(r.id);
    try {
      const neu = await api.put<GroupRegistration>(`/api/groups/${groupId}/registrations/${r.id}/paid`, { paid: bezahlt });
      onGeaendert(r.id, neu);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Das hat nicht geklappt."));
    } finally {
      setBeschaeftigt(null);
    }
  }

  async function loeschen(r: GroupRegistration) {
    if (
      !(await rueckfrage({
        titel: t("Anmeldung von {name} wirklich löschen?", { name: r.dogName }),
        text: t("Die Angaben und die Anwesenheit werden endgültig entfernt."),
        bestaetigen: t("Löschen"),
        gefaehrlich: true,
      }))
    )
      return;
    setBeschaeftigt(r.id);
    try {
      await api.delete(`/api/groups/${groupId}/registrations/${r.id}`);
      onGeaendert(r.id, null);
      toast.success(t("Anmeldung gelöscht."));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Anmeldung konnte nicht gelöscht werden."));
    } finally {
      setBeschaeftigt(null);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-base">{t("Anmeldungen ({n})", { n: registrierungen.length })}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("Über das Anmeldeformular - ohne Dogity-Konto")}</p>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" className="text-primary-text" onClick={onLink}>
            <QrIcon className="size-4" />
            {t("Anmeldelink & QR-Code")}
          </Button>
          <Button onClick={onNeu}>
            <Plus className="size-4" />
            {t("Anmeldung hinzufügen")}
          </Button>
          <Button variant="ghost" className="text-primary-text" onClick={onImport}>
            <FileUp className="size-4" />
            {t("Aus Google-Formular importieren")}
          </Button>
        </div>

        {registrierungen.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Anmeldungen filtern")}>
            {(
              [
                ["alle", t("Alle ({n})", { n: registrierungen.length })],
                ["offen", t("Unbezahlt ({n})", { n: offene })],
                // Nur, wenn die Gruppe ein Höchstalter hat und jemand herauswächst.
                ...(herauswachsend > 0 || filter === "waechst" ? ([["waechst", t("Wächst heraus ({n})", { n: herauswachsend })]] as const) : []),
              ] as const
            ).map(([wert, label]) => (
              <Chip key={wert} kompakt gewaehlt={filter === wert} onClick={() => setFilter(wert)}>
                {label}
              </Chip>
            ))}
          </div>
        )}

        {registrierungen.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("Noch keine Anmeldungen.")}</p>
        ) : sichtbar.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {filter === "waechst" ? t("Niemand wächst gerade heraus.") : t("Keine unbezahlten Anmeldungen.")}
          </p>
        ) : (
          <ul className="flex min-w-0 flex-col divide-y">
            {sichtbar.map((r) => {
              const alter = formatDogAge(r.dogBirthDate, new Date(), t);
              const bezahlt = r.paidAt !== null;
              return (
                <li key={r.id} className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium [overflow-wrap:anywhere]">{r.dogName}</p>
                      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        {[r.dogBreed, alter].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-sm [overflow-wrap:anywhere]">{`${r.firstName} ${r.lastName}`}</p>
                      <a
                        href={telefonLink(r.phone)}
                        className="inline-flex min-h-9 items-center gap-1.5 text-sm text-primary-text underline-offset-4 hover:underline coarse:min-h-11"
                      >
                        <Phone className="size-3.5 shrink-0" />
                        <span className="[overflow-wrap:anywhere]">{r.phone}</span>
                      </a>
                      {r.notes && <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{r.notes}</p>}
                    </div>
                    <AktionenMenue
                      label={t("Menü für {name}", { name: r.dogName })}
                      aktionen={[
                        { label: t("Bearbeiten"), icon: Pencil, onSelect: () => onBearbeiten(r) },
                        ...(vereinsleben && !r.hasAccount ? [{ label: t("Zur App einladen"), icon: Send, onSelect: () => onEinladen(r) }] : []),
                        { label: t("In andere Gruppe übernehmen"), icon: ArrowRightLeft, onSelect: () => onUebernehmen(r) },
                        { label: t("Löschen"), icon: Trash2, onSelect: () => void loeschen(r), destruktiv: true },
                      ]}
                      className="coarse:size-11"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <button
                      type="button"
                      onClick={() => void bezahltUmschalten(r)}
                      disabled={beschaeftigt === r.id}
                      aria-pressed={bezahlt}
                      aria-label={bezahlt ? t("Bezahlt - zum Zurücknehmen tippen") : t("Nicht bezahlt - als bezahlt markieren")}
                      className="inline-flex min-h-9 items-center coarse:min-h-11 disabled:opacity-50"
                    >
                      <Badge variant={bezahlt ? "default" : "secondary"} className="h-6 gap-1 px-2.5 text-xs">
                        {bezahlt ? <CheckCircle2 /> : <CircleDashed />}
                        {bezahlt ? t("bezahlt") : t("nicht bezahlt")}
                      </Badge>
                    </button>
                    <span className="text-sm text-muted-foreground">{t("{n}× da", { n: r.attendanceCount })}</span>
                    {r.hasAccount && (
                      <Badge variant="outline" className="h-6 gap-1 border-erfolg/40 bg-erfolg/10 px-2.5 text-xs text-erfolg-text">
                        <UserCheck />
                        {t("hat ein Konto")}
                      </Badge>
                    )}
                    {r.inviteExpiresAt && !r.hasAccount && (
                      <span className="text-xs text-muted-foreground">
                        {t("Einladung offen bis {datum}", { datum: new Date(r.inviteExpiresAt).toLocaleDateString(ort, { day: "2-digit", month: "2-digit" }) })}
                      </span>
                    )}
                    {r.growsOut && (
                      <Badge variant="outline" className="h-6 gap-1 border-warnung/40 bg-warnung/10 px-2.5 text-xs text-warnung-text">
                        <TrendingUp />
                        {t("wächst heraus")}
                      </Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
