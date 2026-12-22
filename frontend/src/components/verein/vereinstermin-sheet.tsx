"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { MAX_MINUTEN, MIN_MINUTEN, minutenAusEingabe, pruefeMinuten } from "@/lib/arbeitseinsaetze";
import { uhrzeitInVereinszeit, vereinszeitZuIso } from "@/lib/kalender-eintraege";
import { vereinszeitTag } from "@/lib/kalendertag";
import { useT } from "@/lib/i18n";
import { TEXTLAENGE } from "@/lib/textlaengen";
import type { KalenderEintrag } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useEingabeSchutz } from "@/components/ui/eingabe-schutz";

/** Vorgabe im Formular: Abendtermin von zwei Stunden (wie die Vorgabe des Servers). */
const STANDARD_UHR = "19:00";
const STANDARD_MINUTEN = 120;

/**
 * Vereinstermin anlegen oder ändern (Verwaltung): Titel, Tag, Uhrzeit, Dauer, Ort, Notiz. Tag und Uhrzeit
 * gelten in Deutschland (Vereinszeit), egal welche Zeitzone das Gerät hat.
 */
export function VereinsterminSheet({
  clubId,
  eintrag,
  open,
  onOpenChange,
  onGespeichert,
}: {
  clubId: string;
  /** Gesetzt: ändern; sonst neu anlegen. */
  eintrag?: KalenderEintrag;
  open: boolean;
  onOpenChange: (offen: boolean) => void;
  onGespeichert: () => void;
}) {
  const t = useT();
  const schutz = useEingabeSchutz(open, onOpenChange);
  return (
    <Sheet open={open} onOpenChange={schutz.onOpenChange}>
      <BottomSheetContent onChange={schutz.onEingabe}>
        <SheetHeader>
          <SheetTitle>{eintrag ? t("Vereinstermin ändern") : t("Vereinstermin anlegen")}</SheetTitle>
          <SheetDescription>{t("Mitgliederversammlung, Fest … Alle Mitglieder sehen ihn im Kalender und können zu- oder absagen.")}</SheetDescription>
        </SheetHeader>
        {/* Erst beim Öffnen aufgebaut: So startet das Formular jedes Mal mit den aktuellen Werten. */}
        {open && <Formular clubId={clubId} eintrag={eintrag} onGespeichert={onGespeichert} />}
      </BottomSheetContent>
    </Sheet>
  );
}

function Formular({ clubId, eintrag, onGespeichert }: { clubId: string; eintrag?: KalenderEintrag; onGespeichert: () => void }) {
  const t = useT();
  const heute = vereinszeitTag();
  const [titel, setTitel] = useState(eintrag?.titel ?? "");
  const [tag, setTag] = useState(eintrag?.date ?? heute);
  const [uhr, setUhr] = useState(eintrag?.startsAt ? uhrzeitInVereinszeit(eintrag.startsAt) : STANDARD_UHR);
  const [minuten, setMinuten] = useState(String(eintrag?.durationMinutes ?? STANDARD_MINUTEN));
  const [ort, setOrt] = useState(eintrag?.ort ?? "");
  const [notiz, setNotiz] = useState(eintrag?.notiz ?? "");
  const [speichert, setSpeichert] = useState(false);

  // Ein schon früher liegender Termin bleibt änderbar, solange sein Tag nicht verschoben wird.
  const fehler =
    !titel.trim() || !tag || !uhr
      ? t("Bitte Titel, Tag und Uhrzeit angeben.")
      : tag < heute && tag !== eintrag?.date
        ? t("Der Termin darf nicht in der Vergangenheit liegen.")
        : pruefeMinuten(t, minutenAusEingabe(minuten));

  async function speichern(e: FormEvent) {
    e.preventDefault();
    if (fehler) return;
    setSpeichert(true);
    try {
      const body = {
        title: titel.trim(),
        startsAt: vereinszeitZuIso(tag, uhr),
        durationMinutes: minutenAusEingabe(minuten),
        location: ort.trim() || null,
        notes: notiz.trim() || null,
      };
      if (eintrag) await api.put(`/api/clubs/${clubId}/vereinstermine/${eintrag.id}`, body);
      else await api.post(`/api/clubs/${clubId}/vereinstermine`, body);
      toast.success(eintrag ? t("Termin gespeichert.") : t("Termin angelegt."));
      onGespeichert();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Termin konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <form onSubmit={speichern} className="flex min-w-0 flex-col gap-4 p-4 pt-0">
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vt-titel">{t("Titel")}</Label>
        <Input
          id="vt-titel"
          required
          value={titel}
          maxLength={TEXTLAENGE.vereinsterminTitel}
          placeholder={t("z. B. Mitgliederversammlung")}
          onChange={(e) => setTitel(e.target.value)}
        />
      </div>
      {/* Untereinander am Telefon: Nebeneinander können Datumsfelder in Safari über den Rand laufen. */}
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="vt-tag">{t("Tag")}</Label>
          <Input id="vt-tag" type="date" required value={tag} onChange={(e) => setTag(e.target.value)} className="min-w-0" />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="vt-uhr">{t("Uhrzeit")}</Label>
          <Input id="vt-uhr" type="time" required value={uhr} onChange={(e) => setUhr(e.target.value)} className="min-w-0" />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vt-dauer">{t("Dauer in Minuten")}</Label>
        <Input
          id="vt-dauer"
          inputMode="numeric"
          required
          value={minuten}
          maxLength={3}
          onChange={(e) => setMinuten(e.target.value)}
          className="min-w-0"
        />
        <p className="text-xs text-muted-foreground">{t("{min} bis {max} Minuten. Die Uhrzeit gilt in Deutschland.", { min: MIN_MINUTEN, max: MAX_MINUTEN })}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vt-ort">{t("Ort")}</Label>
        <Input id="vt-ort" value={ort} maxLength={TEXTLAENGE.vereinsterminOrt} placeholder={t("(optional)")} onChange={(e) => setOrt(e.target.value)} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vt-notiz">{t("Notiz")}</Label>
        <Input id="vt-notiz" value={notiz} maxLength={TEXTLAENGE.vereinsterminNotiz} placeholder={t("(optional)")} onChange={(e) => setNotiz(e.target.value)} />
      </div>
      <Button type="submit" disabled={speichert || fehler !== null} className="coarse:min-h-11">
        {speichert ? t("Speichert…") : t("Speichern")}
      </Button>
    </form>
  );
}
