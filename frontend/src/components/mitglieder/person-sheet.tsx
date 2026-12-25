"use client";

import { useState, type FormEvent } from "react";
import { Trash2, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { datumMitJahr, gleichePerson, hauptmitgliedKandidaten, mitgliedZeile } from "@/lib/mitgliederliste";
import { TEXTLAENGE } from "@/lib/textlaengen";
import type { VereinsMitglied } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useEingabeSchutz } from "@/components/ui/eingabe-schutz";

/**
 * Eine Person der Vereinsliste: ansehen (Vorstand), ändern (Mitgliederverwaltung, Verwaltung) oder - ohne `person` -
 * eine Person ohne Konto anlegen. Der Name ist nur bei Personen ohne Konto änderbar; bei einem Konto kommt er aus
 * dem Konto. Personen ohne Konto lassen sich einem Konto zuordnen ("Nutzt jetzt Dogity") oder löschen.
 */
export function PersonSheet({
  clubId,
  person,
  alle,
  canWrite,
  open,
  onOpenChange,
  onGeaendert,
}: {
  clubId: string;
  person: VereinsMitglied | null;
  alle: readonly VereinsMitglied[];
  canWrite: boolean;
  open: boolean;
  onOpenChange: (offen: boolean) => void;
  /** Etwas hat sich geändert (angelegt, gespeichert, zugeordnet, gelöscht): Die Seite lädt die Liste neu. */
  onGeaendert: () => Promise<void>;
}) {
  const t = useT();
  const schutz = useEingabeSchutz(open, onOpenChange);
  return (
    <Sheet open={open} onOpenChange={schutz.onOpenChange}>
      <BottomSheetContent onChange={schutz.onEingabe}>
        <SheetHeader>
          <SheetTitle>{person ? person.displayName : t("Person ohne Konto hinzufügen")}</SheetTitle>
          <SheetDescription>
            {person
              ? person.hasAccount
                ? t("Hat ein Dogity-Konto. Der Name kommt aus dem Konto.")
                : t("Hat kein Dogity-Konto.")
              : t("Für Mitglieder, die Dogity nicht nutzen. Nutzt die Person später Dogity, kannst du sie einem Konto zuordnen.")}
          </SheetDescription>
        </SheetHeader>
        {/* Erst beim Öffnen aufgebaut: So startet das Formular jedes Mal mit den aktuellen Werten. */}
        {open && (
          <Inhalt
            key={person?.recordId ?? person?.userId ?? "neu"}
            clubId={clubId}
            person={person}
            alle={alle}
            canWrite={canWrite}
            onFertig={async () => {
              await onGeaendert();
              onOpenChange(false);
            }}
          />
        )}
      </BottomSheetContent>
    </Sheet>
  );
}

function Inhalt({
  clubId,
  person,
  alle,
  canWrite,
  onFertig,
}: {
  clubId: string;
  person: VereinsMitglied | null;
  alle: readonly VereinsMitglied[];
  canWrite: boolean;
  onFertig: () => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const rueckfrage = useRueckfrage();
  const basis = `/api/clubs/${clubId}/member-list`;
  const ohneKonto = person ? !person.hasAccount : true;
  const [vorname, setVorname] = useState(person?.firstName ?? "");
  const [nachname, setNachname] = useState(person?.lastName ?? "");
  const [nummer, setNummer] = useState(person?.memberNumber ?? "");
  const [ein, setEin] = useState(person?.joinedOn ?? "");
  const [aus, setAus] = useState(person?.leftOn ?? "");
  const [kopf, setKopf] = useState<string | null>(person?.familyHeadId ?? null);
  const [notiz, setNotiz] = useState(person?.note ?? "");
  const [kopfSuche, setKopfSuche] = useState("");
  const [zuordnen, setZuordnen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);

  // Lesende (Vorstand) sehen die Angaben nur.
  if (!canWrite && person) {
    return (
      <div className="flex min-w-0 flex-col gap-3 p-4 pt-0">
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {mitgliedZeile(t, person, sprache).join(" · ") || t("Noch keine Angaben.")}
        </p>
        <dl className="flex flex-col gap-2 text-sm">
          <Zeile label={t("Mitgliedsnummer")} wert={person.memberNumber} />
          <Zeile label={t("Eintritt")} wert={person.joinedOn ? datumMitJahr(person.joinedOn, sprache) : null} />
          <Zeile label={t("Austritt")} wert={person.leftOn ? datumMitJahr(person.leftOn, sprache) : null} />
          <Zeile label={t("Familie")} wert={person.familyHeadName ?? (person.familySize > 0 ? t("Hauptmitglied") : null)} />
          <Zeile label={t("Notiz")} wert={person.note} />
        </dl>
      </div>
    );
  }

  const reihenfolgeFalsch = ein !== "" && aus !== "" && aus < ein;
  const gibtEsSchon = !person && vorname.trim() && nachname.trim() ? gleichePerson(alle, vorname, nachname) : undefined;
  const kopfPerson = kopf ? alle.find((m) => m.recordId === kopf) : undefined;
  const kandidaten = kopfSuche.trim() ? hauptmitgliedKandidaten(alle, person, kopfSuche).slice(0, 8) : [];
  const kannAnhaengen = !person || person.familySize === 0;
  const gueltig = !reihenfolgeFalsch && (!ohneKonto || (vorname.trim() !== "" && nachname.trim() !== ""));

  async function speichern(e: FormEvent) {
    e.preventDefault();
    if (!gueltig) return;
    setLaeuft(true);
    try {
      const body = {
        firstName: vorname.trim(),
        lastName: nachname.trim(),
        memberNumber: nummer.trim() || null,
        joinedOn: ein || null,
        leftOn: aus || null,
        familyHeadId: kopf,
        note: notiz.trim() || null,
      };
      if (!person) await api.post(basis, body);
      else if (person.recordId) await api.put(`${basis}/records/${person.recordId}`, body);
      else await api.put(`${basis}/accounts/${person.userId}`, body);
      toast.success(t("Gespeichert."));
      await onFertig();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Angaben konnten nicht gespeichert werden."));
      setLaeuft(false);
    }
  }

  async function loeschen() {
    if (!person?.recordId) return;
    if (!(await rueckfrage({ titel: t("{name} endgültig aus der Liste löschen?", { name: person.displayName }), text: t("Die Angaben zu dieser Person gehen unwiderruflich verloren."), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    setLaeuft(true);
    try {
      await api.delete(`${basis}/records/${person.recordId}`);
      toast.success(t("Person gelöscht."));
      await onFertig();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Person konnte nicht gelöscht werden."));
      setLaeuft(false);
    }
  }

  async function zuordnenZu(konto: VereinsMitglied) {
    if (!person?.recordId || !konto.userId) return;
    if (!(await rueckfrage({ titel: t("{name} dem Konto von {konto} zuordnen?", { name: person.displayName, konto: konto.displayName }), text: t("Die Angaben bleiben erhalten, der hier eingetragene Name entfällt."), bestaetigen: t("Zuordnen") }))) return;
    setLaeuft(true);
    try {
      await api.post(`${basis}/records/${person.recordId}/link`, { userId: konto.userId });
      toast.success(t("Zugeordnet."));
      await onFertig();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Person konnte nicht zugeordnet werden."));
      setLaeuft(false);
    }
  }

  if (zuordnen) {
    // Auch ein Datensatz ohne jede Angabe lässt sich ersetzen (der Server prüft dasselbe).
    const konten = alle.filter((m) => m.hasAccount && !m.memberNumber && !m.joinedOn && !m.leftOn && !m.note && !m.familyHeadId && m.familySize === 0);
    return (
      <div className="flex min-w-0 flex-col gap-3 p-4 pt-0">
        <p className="text-sm">{t("Welches Konto gehört zu {name}? Es muss noch ohne Angaben sein.", { name: person?.displayName ?? "" })}</p>
        {konten.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Alle Konto-Mitglieder haben schon Angaben.")}</p>
        ) : (
          <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
            {konten.map((k) => (
              <li key={k.userId}>
                <Chip className="w-full rounded-lg" disabled={laeuft} onClick={() => void zuordnenZu(k)}>
                  {k.displayName}
                </Chip>
              </li>
            ))}
          </ul>
        )}
        <Button variant="ghost" disabled={laeuft} onClick={() => setZuordnen(false)} className="self-start coarse:min-h-11">
          {t("Abbrechen")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={speichern} className="flex min-w-0 flex-col gap-4 p-4 pt-0">
      {ohneKonto && (
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="person-vorname">{t("Vorname")}</Label>
            <Input id="person-vorname" required value={vorname} maxLength={TEXTLAENGE.mitgliedsName} onChange={(e) => setVorname(e.target.value)} />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="person-nachname">{t("Nachname")}</Label>
            <Input id="person-nachname" required value={nachname} maxLength={TEXTLAENGE.mitgliedsName} onChange={(e) => setNachname(e.target.value)} />
          </div>
        </div>
      )}
      {gibtEsSchon && (
        <p className="text-sm text-warnung-text [overflow-wrap:anywhere]">
          {t("Eine Person mit diesem Namen gibt es schon in der Liste. Du kannst sie trotzdem anlegen.")}
        </p>
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="person-nummer">{t("Mitgliedsnummer")}</Label>
        <Input id="person-nummer" value={nummer} maxLength={TEXTLAENGE.mitgliedsnummer} placeholder={t("(optional)")} onChange={(e) => setNummer(e.target.value)} />
      </div>
      {/* Eintritt und Austritt untereinander am Telefon: Nebeneinander können die Datumsfelder in Safari über den Rand laufen. */}
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="person-ein">{t("Eintritt")}</Label>
          <Input id="person-ein" type="date" value={ein} onChange={(e) => setEin(e.target.value)} className="min-w-0" />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="person-aus">{t("Austritt")}</Label>
          <Input id="person-aus" type="date" value={aus} min={ein || undefined} onChange={(e) => setAus(e.target.value)} className="min-w-0" />
        </div>
      </div>
      {reihenfolgeFalsch && <p className="text-sm text-destructive">{t("Der Austritt darf nicht vor dem Eintritt liegen.")}</p>}

      {kannAnhaengen && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="person-familie">{t("Familie (Hauptmitglied)")}</Label>
          {kopf && (
            <div className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{kopfPerson?.displayName ?? person?.familyHeadName ?? ""}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setKopf(null)} className="coarse:min-h-11">
                <X className="size-4" aria-hidden />
                {t("Entfernen")}
              </Button>
            </div>
          )}
          {!kopf && (
            <>
              <Input id="person-familie" type="search" value={kopfSuche} placeholder={t("Hauptmitglied suchen")} onChange={(e) => setKopfSuche(e.target.value)} />
              {kandidaten.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {kandidaten.map((k) => (
                    <li key={k.recordId}>
                      <Chip
                        className="w-full rounded-lg"
                        onClick={() => {
                          setKopf(k.recordId);
                          setKopfSuche("");
                        }}
                      >
                        {k.displayName}
                      </Chip>
                    </li>
                  ))}
                </ul>
              )}
              {kopfSuche.trim() !== "" && kandidaten.length === 0 && (
                <p className="text-xs text-muted-foreground">{t("Niemand gefunden. Ein Hauptmitglied braucht schon Angaben in der Liste.")}</p>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="person-notiz">{t("Notiz")}</Label>
        <textarea
          id="person-notiz"
          value={notiz}
          maxLength={TEXTLAENGE.mitgliedsNotiz}
          placeholder={t("(optional)")}
          onChange={(e) => setNotiz(e.target.value)}
          className="min-h-20 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base md:text-sm"
        />
        <p className="text-xs text-muted-foreground">{t("Die Notiz sehen nur Mitgliederverwaltung, Verwaltung und Vorstand.")}</p>
      </div>

      <Button type="submit" disabled={laeuft || !gueltig} className="coarse:min-h-11">
        {laeuft ? t("Speichert…") : t("Speichern")}
      </Button>
      {person?.recordId && ohneKonto && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" disabled={laeuft} onClick={() => setZuordnen(true)} className="coarse:min-h-11">
            <UserCheck className="size-4" aria-hidden />
            {t("Nutzt jetzt Dogity → Konto zuordnen")}
          </Button>
          <Button type="button" variant="ghost" disabled={laeuft} onClick={() => void loeschen()} className="text-destructive coarse:min-h-11">
            <Trash2 className="size-4" aria-hidden />
            {t("Löschen")}
          </Button>
        </div>
      )}
    </form>
  );
}

function Zeile({ label, wert }: { label: string; wert: string | null }) {
  return (
    <div className="flex min-w-0 justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{wert ?? "–"}</dd>
    </div>
  );
}
