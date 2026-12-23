"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError, istVoruebergehendUnerreichbar } from "@/lib/api";
import type { TrainingSession } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { BlockLabel } from "@/components/ui/block-label";
import { AktionenMenue } from "@/components/ui/aktionen-menue";
import { Input } from "@/components/ui/input";
import { Check, ListChecks, MessageSquarePlus, Pencil, Plus, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GpsTrackSection } from "@/components/tracking/gps-track-section";
import { SessionContextEditor } from "@/components/dogs/session-context-editor";
import { TrainerFeedback } from "@/components/dogs/trainer-feedback";
import { ExerciseNotes } from "@/components/dogs/exercise-notes";
import { ExerciseRating } from "@/components/dogs/exercise-rating";
import { ExerciseTrainerRating } from "@/components/dogs/exercise-trainer-rating";

import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { uebungName } from "@/lib/katalog-name";
import { ortsformat } from "@/lib/ortsformat";
import { istNeuesFeedback } from "@/lib/feedback-gesehen";
import { darfBearbeiten, einheitFuerTagesaenderung, ganzerTagBearbeitbar } from "@/lib/tagebuch";
import { TEXTLAENGE } from "@/lib/textlaengen";
import { cn } from "@/lib/utils";
import { tagAlsDatum } from "@/lib/kalendertag";
import { DAUER_MAX, istGueltigeDauer } from "@/lib/eintragen";

/**
 * Ob eine Einheit Angaben zu Ort, Zeit, Wetter oder Verfassung trägt.
 *
 * Ein Trainingstag zeigt diese Angaben EINMAL. Liegen an einem Tag mehrere
 * Einheiten (Fährtenaufnahmen älterer Stände bekamen je eine eigene), steht
 * dort die, in der tatsächlich etwas eingetragen ist - sonst die erste.
 */
function hatKontext(s: TrainingSession): boolean {
  return !!s.startTime || !!s.locationName || s.latitude != null || s.condition != null || s.temperatureC != null;
}

/**
 * Tages-Kommentar: zeigt die Notizen aller Trainingseinheiten des Tages als
 * EINEN Text und speichert Änderungen als Tages-Kommentar (auf der ersten
 * Einheit; Notizen weiterer Alt-Einheiten desselben Tages werden dabei
 * konsolidiert, damit es künftig nur noch einen Text pro Tag gibt).
 *
 * `darfBearbeiten`: die Änderung schreibt in mehrere Einheiten, deshalb nur,
 * wenn alle des Tages bearbeitbar sind - sonst wird der Text nur angezeigt.
 */
function DayNotes({
  sessions,
  onChanged,
  darfBearbeiten,
}: {
  sessions: TrainingSession[];
  onChanged: () => Promise<void>;
  darfBearbeiten: boolean;
}) {
  const t = useT();
  // Gleiche Notizen nur einmal: Jede Fährtenaufnahme älterer Stände legte
  // eine eigene Einheit mit der Notiz "Fährtenaufnahme" an - zwei Fährten an
  // einem Tag ergaben "Fährtenaufnahme / Fährtenaufnahme".
  const joined = [
    ...new Set(sessions.map((s) => s.notes?.trim()).filter((n): n is string => !!n)),
  ].join("\n");
  // Nur die ANZEIGE übersetzen: die Notiz "Fährtenaufnahme" hat der alte App-
  // Stand selbst geschrieben, sie ist kein Nutzertext. Gespeichert und im
  // Editor gezeigt wird weiter der Rohtext, damit ein Speichern nichts
  // umschreibt.
  const anzeige = joined
    .split("\n")
    .map((zeile) => (zeile === "Fährtenaufnahme" ? t("Fährtenaufnahme") : zeile))
    .join("\n");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(joined);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Textarea mit dem Inhalt mitwachsen lassen - langer Tages-Kommentar bricht um
  // statt einzeilig gequetscht zu werden (Mobile-App-first, kein H-Scroll).
  function autoGrow() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }
  useEffect(() => {
    if (editing) autoGrow();
  }, [editing]);

  async function save() {
    setSaving(true);
    try {
      // Kompletter Tagestext auf die erste Einheit, Notizen der übrigen
      // Einheiten leeren - konsolidiert Alt-Daten mit mehreren Einheiten/Tag.
      await api.put(`/api/trainings/${sessions[0].id}/notes`, { notes: value.trim() || null });
      for (const s of sessions.slice(1)) {
        if (s.notes) await api.put(`/api/trainings/${s.id}/notes`, { notes: null });
      }
      setEditing(false);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Kommentar konnte nicht gespeichert werden."));
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-1.5">
        <textarea
          ref={textareaRef}
          className="max-h-[200px] min-h-16 w-full min-w-0 resize-none rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          placeholder={t("Kommentar zum Trainingstag")}
          value={value}
          maxLength={TEXTLAENGE.trainingsNotiz}
          onChange={(e) => {
            setValue(e.target.value);
            autoGrow();
          }}
          rows={2}
          autoFocus
        />
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setValue(joined);
              setEditing(false);
            }}
          >
{t("Abbrechen")}
          </Button>
          <Button size="sm" onClick={save} disabled={saving}>
            <Check className="size-3.5" />
{t("Speichern")}
          </Button>
        </div>
      </div>
    );
  }

  if (!joined) {
    if (!darfBearbeiten) return null;
    return (
      <Button
        size="sm"
        variant="ghost"
        className="h-7 self-start px-2 text-xs text-muted-foreground"
        onClick={() => {
          setValue("");
          setEditing(true);
        }}
      >
        <MessageSquarePlus className="size-3.5" />
        {t("Tages-Kommentar")}
      </Button>
    );
  }

  // Abgesetzt als Zitatblock: der Tages-Kommentar ist ein eigener Gedanke und
  // stand bisher als grauer Fließtext zwischen Kopfdaten und Übungsliste,
  // ohne erkennbar zu einem der beiden zu gehören oder eben nicht.
  return (
    <div className="flex items-start gap-1 border-l-2 border-l-primary/70 px-2.5 py-1">
      <p className="min-w-0 flex-1 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{anzeige}</p>
      {darfBearbeiten && (
        <Button
          size="icon"
          variant="ghost"
          className="size-6 shrink-0"
          onClick={() => {
            setValue(joined);
            setEditing(true);
          }}
          title={t("Tages-Kommentar bearbeiten")}
          aria-label={t("Tages-Kommentar bearbeiten")}
        >
          <Pencil className="size-3" />
        </Button>
      )}
    </div>
  );
}

/**
 * Datum eines Trainingstags korrigieren.
 *
 * Trainings werden oft erst abends oder Tage später nachgetragen und landen
 * dann auf dem Tag, an dem man sie eingetippt hat.
 *
 * Verschoben wird der GANZE Trainingstag - eine Karte kann mehrere Einheiten
 * enthalten (eine Fährtenaufnahme bekommt eine eigene). Darum kümmert sich der
 * Server in einem Rutsch, der zieht auch das Wetter neu: der gespeicherte Wert
 * gehörte zum alten Tag (siehe TrainingService.MoveTrainingDayAsync).
 *
 * Das Eingabefeld erscheint oben in der aufgeklappten Tageskarte, wenn im
 * ⋯-Menü "Datum ändern" gewählt wird: das Datum selbst steht schon in der
 * Zeile darüber. Gemountet wird es nur, solange es offen ist - der Wert
 * kommt so bei jedem Öffnen frisch aus dem Tag.
 */
function DayDate({ sessions, onChanged, onClose }: { sessions: TrainingSession[]; onChanged: () => Promise<void>; onClose: () => void }) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const date = sessions[0].date;
  const [value, setValue] = useState(date);
  const [saving, setSaving] = useState(false);
  const feld = useRef<HTMLInputElement>(null);

  // iOS-Safari schiebt das fokussierte Feld erst beim ersten Tastendruck über
  // die Tastatur; deshalb nach dem Öffnen selbst in den Blick holen.
  useEffect(() => {
    feld.current?.scrollIntoView({ block: "center" });
  }, []);

  async function save() {
    // Datum weggewischt oder unverändert: einfach zumachen, statt für einen
    // abgebrochenen Versuch eine Fehlermeldung zu zeigen.
    if (!value || value === date) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      // Ein Request für den ganzen Tag: der Server nimmt alle Einheiten dieses
      // Tages mit (siehe MoveTrainingDayAsync). Selbst zu schleifen hieße, den
      // Tag bei einem Fehler auf halbem Weg zerrissen zu hinterlassen.
      await api.put(`/api/trainings/${sessions[0].id}/date`, { date: value });
      // Neues Datum nennen: die Hundeseite lädt nur die letzten drei Monate,
      // ein weiter zurück verschobenes Training verschwindet sonst wortlos aus
      // der Liste und sieht wie gelöscht aus.
      toast.success(t("Training auf den {datum} verschoben.", { datum: tagAlsDatum(value).toLocaleDateString(ort) }));
      onClose();
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Datum konnte nicht geändert werden."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Input
        ref={feld}
        type="date"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        // Auf dem Handy eine eigene Zeile: neben den beiden Knöpfen bleiben
        // sonst gut 80px übrig und das Feld zeigt nur noch "19.0".
        className="w-full sm:w-44"
        aria-label={t("Datum des Trainingstags")}
        autoFocus
      />
      <Button size="sm" onClick={save} disabled={saving}>
        <Check className="size-3.5" />
        {saving ? t("Speichert…") : t("Speichern")}
      </Button>
      <Button size="sm" variant="ghost" onClick={onClose}>
{t("Abbrechen")}
      </Button>
    </div>
  );
}

/**
 * Dauer eines Trainingstags korrigieren - wer sich beim Eintragen vertippt
 * hat, musste den Tag sonst löschen und neu anlegen.
 *
 * Gezeigt und geändert wird die SUMME des Tages, so wie die Zeile darüber sie
 * nennt. Wie sie auf mehrere Einheiten verteilt wird, entscheidet der Server
 * (siehe TrainingService.SetDayDurationAsync).
 *
 * Gleiches Muster wie DayDate: Das Eingabefeld erscheint, wenn im ⋯-Menü
 * "Dauer ändern" gewählt wird.
 */
function DayDuration({ sessions, onChanged, onClose }: { sessions: TrainingSession[]; onChanged: () => Promise<void>; onClose: () => void }) {
  const t = useT();
  const summe = sessions.reduce((n, s) => n + s.durationMinutes, 0);
  const [value, setValue] = useState(String(summe));
  const [saving, setSaving] = useState(false);
  const feld = useRef<HTMLInputElement>(null);
  const minuten = Number(value);
  // Leer ist erlaubt (dann einfach zumachen), alles andere muss eine gültige Dauer sein.
  const ungueltig = value.trim() !== "" && !istGueltigeDauer(minuten);

  // Wie bei DayDate: iOS-Safari lässt das Feld sonst unter der Tastatur.
  useEffect(() => {
    feld.current?.scrollIntoView({ block: "center" });
  }, []);

  async function save() {
    // Leer oder unverändert: einfach zumachen, wie bei DayDate.
    if (value.trim() === "" || minuten === summe) {
      onClose();
      return;
    }
    if (ungueltig) return;
    setSaving(true);
    try {
      await api.put(`/api/trainings/${einheitFuerTagesaenderung(sessions).id}/duration`, { durationMinutes: minuten });
      toast.success(t("Dauer gespeichert."));
      onClose();
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Dauer konnte nicht geändert werden."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
      <Input
        ref={feld}
        type="number"
        inputMode="numeric"
        min={1}
        max={DAUER_MAX}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-24"
        aria-label={t("Dauer des Trainingstags in Minuten")}
        aria-invalid={ungueltig || undefined}
        autoFocus
      />
      <span className="text-sm text-muted-foreground">{t("Min.")}</span>
      <Button size="sm" onClick={save} disabled={saving || ungueltig}>
        <Check className="size-3.5" />
        {saving ? t("Speichert…") : t("Speichern")}
      </Button>
      <Button size="sm" variant="ghost" onClick={onClose}>
        {t("Abbrechen")}
      </Button>
    </div>
  );
}

/**
 * Die volle Karte eines aufgeklappten Trainingstags: alles, was zum Tag gehört -
 * Datum und Dauer ändern und Tag löschen (im ⋯-Menü), Ort/Zeit/Verfassung, Kommentar, Übungen mit
 * Bewertung, Fährten mit Karte und Auswertung, Trainer-Feedback.
 *
 * Wird erst gemountet, wenn der Tag aufgeklappt ist (siehe SessionHistory):
 * Die Karte der Fährte und der Abruf der GPS-Daten gehören damit nicht mehr zum
 * Öffnen der Seite, sondern zum Aufschlagen eines Tages. Datum und Dauer stehen
 * schon in der Zeile darüber (SessionDayRow).
 */
export function SessionDayCard({
  tag,
  isOwner,
  dogName,
  fokusId,
  gesehenBeiStart,
  onChanged,
  onUebungHinzufuegen,
}: {
  /** Alle Einheiten dieses Trainingstags. */
  tag: TrainingSession[];
  isOwner: boolean;
  /** Für das Fährtenbild zum Teilen (Schalter "Hundename zeigen"). */
  dogName?: string;
  /** Der Eintrag, auf den ein Link zeigt: bekommt eine kurze Hervorhebung. */
  fokusId: string | null;
  /** Welches Feedback beim Öffnen der Seite schon gesehen war (für "Neu"). */
  gesehenBeiStart: ReadonlySet<string>;
  onChanged: () => Promise<void>;
  /** Öffnet das Eintragen-Fenster auf diesem Tag; der Server führt es mit dem bestehenden Tag zusammen. Ohne: kein Knopf. */
  onUebungHinzufuegen?: () => void;
}) {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const sprache = useSprache();
  // Jede Übung mit dem Recht ihrer Einheit: an einem Tag können Einheiten der
  // Familie und der Trainer:in liegen.
  const exercises = tag.flatMap((s) => s.exercises.map((ex) => ({ ex, bearbeitbar: darfBearbeiten(s, isOwner) })));
  const tagBearbeitbar = ganzerTagBearbeitbar(tag, isOwner);
  const gpsSessions = tag.filter((s) => s.hasGpsTrack);
  const feedbackSessions = tag.filter((s) => s.trainerFeedback);
  const kontextEinheit = tag.find(hatKontext) ?? tag[0];
  // Welches Eingabefeld das ⋯-Menü gerade oben in der Karte geöffnet hat.
  const [aendern, setAendern] = useState<"datum" | "dauer" | null>(null);

  async function deleteDay() {
    if (!(await rueckfrage({ titel: t("Trainingstag wirklich löschen?"), text: t("Alle Übungen und Fährten dieses Tages werden entfernt."), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      for (const s of tag) {
        await api.delete(`/api/trainings/${s.id}`);
      }
      toast.success(t("Trainingstag gelöscht."));
      await onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Löschen fehlgeschlagen."));
    }
  }

  // Nur diese eine Übung: der Rest des Trainingstags (Dauer, Kommentar,
  // Fährten, Feedback) bleibt, auch wenn es die letzte Übung war. Löschen
  // wird nicht in die Offline-Warteschlange gelegt - sie kennt nur Neues.
  async function deleteExercise(id: string, name: string) {
    if (!(await rueckfrage({ titel: t("Übung „{name}“ aus diesem Training löschen?", { name }), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/trainings/exercises/${id}`);
      toast.success(t("Übung gelöscht."));
      await onChanged();
    } catch (err) {
      toast.error(
        istVoruebergehendUnerreichbar(err)
          ? t("Keine Verbindung zum Server. Löschen geht nur online - versuche es gleich noch einmal.")
          : err instanceof ApiError
            ? err.message
            : t("Löschen fehlgeschlagen."),
      );
      // 404: Die Übung ist schon weg (anderes Gerät, oder die Antwort eines erfolgreichen
      // Löschens ging verloren) - neu laden, sonst bliebe die veraltete Zeile stehen.
      if (err instanceof ApiError && err.status === 404) await onChanged();
    }
  }

  const ohneBelohnung = Math.max(0, ...tag.map((s) => s.rewardFreeExercises ?? 0));
  return (
    <div className="flex flex-col gap-3 p-3">
      {/* Datum und Dauer ändern und löschen gibt es nur im aufgeklappten Tag, im
          ⋯-Menü: in der Zeile wären es winzige Knöpfe neben einer Fläche, die man
          zum Aufklappen antippt. */}
      {/* Nur, wenn alle Einheiten des Tages bearbeitbar sind: Datum und
          Löschen wirken auf den ganzen Tag. Trainer:innen eines betreuten
          Hundes dürfen nur ihre eigenen Einträge ändern (TrainingsRechte),
          bei Einträgen der Familie bekämen sie nur eine Fehlermeldung. */}
      {tagBearbeitbar && aendern === "datum" && <DayDate sessions={tag} onChanged={onChanged} onClose={() => setAendern(null)} />}
      {tagBearbeitbar && aendern === "dauer" && <DayDuration sessions={tag} onChanged={onChanged} onClose={() => setAendern(null)} />}
      {/* Ort, Zeit, Wetter, Verfassung sind Angaben ZUM Tag - deshalb ganz oben
          und nicht zwischen den inhaltlichen Blöcken. Das ⋯-Menü teilt sich
          die Zeile mit ihnen. */}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <SessionContextEditor
            key={`ctx-${kontextEinheit.id}`}
            session={kontextEinheit}
            onSaved={onChanged}
            darfBearbeiten={darfBearbeiten(kontextEinheit, isOwner)}
          />
        </div>
        {tagBearbeitbar && (
          <AktionenMenue
            label={t("Aktionen für diesen Trainingstag")}
            className="ml-auto"
            aktionen={[
              { label: t("Datum ändern"), icon: Pencil, onSelect: () => setAendern("datum") },
              { label: t("Dauer ändern"), icon: Timer, onSelect: () => setAendern("dauer") },
              { label: t("Trainingstag löschen"), icon: Trash2, onSelect: deleteDay, destruktiv: true },
            ]}
          />
        )}
      </div>
      <DayNotes sessions={tag} onChanged={onChanged} darfBearbeiten={tagBearbeitbar} />
      {ohneBelohnung > 0 && (
        <p className="text-sm text-muted-foreground">
          {ohneBelohnung === 1 ? t("1 Übung ohne Belohnung") : t("{n} Übungen hintereinander ohne Belohnung", { n: ohneBelohnung })}
        </p>
      )}
      {exercises.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <BlockLabel icon={ListChecks}>{t("Übungen")}</BlockLabel>
          <ul className="flex flex-col divide-y divide-surface-border">
            {exercises.map(({ ex, bearbeitbar }) => (
              <li key={ex.id} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
                  <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{uebungName(ex, sprache)}</span>
                  <ExerciseRating
                    exerciseId={ex.id}
                    rating={ex.rating}
                    success={ex.success}
                    notes={ex.notes}
                    onSaved={onChanged}
                    onDelete={() => deleteExercise(ex.id, uebungName(ex, sprache))}
                    darfBearbeiten={bearbeitbar}
                  />
                </div>
                <ExerciseNotes exerciseId={ex.id} notes={ex.notes} onSaved={onChanged} darfBearbeiten={bearbeitbar} />
                <ExerciseTrainerRating
                  exerciseId={ex.id}
                  rating={ex.trainerRating}
                  note={ex.trainerNote}
                  canEdit={!isOwner}
                  onSaved={onChanged}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {tagBearbeitbar && onUebungHinzufuegen && (
        <Button size="sm" variant="ghost" className="self-start" onClick={onUebungHinzufuegen}>
          <Plus className="size-4" />
          {t("Übung hinzufügen")}
        </Button>
      )}
      {/* Bereits aufgezeichnete Fährten bleiben sichtbar, auch wenn das Modul
          aus ist: Sie gehören zum Tagebuch, und wer die Aufzeichnung
          abschaltet, will seine Aufzeichnungen nicht verlieren. Ausgeblendet
          wird nur der Einstieg ins NEUE Aufnehmen - siehe GpsTrackSection. */}
      {gpsSessions.length > 0 && (
        <GpsTrackSection
          trainingSessionIds={gpsSessions.map((s) => s.id)}
          hundeName={dogName}
          onChanged={onChanged}
          darfLoeschen={ganzerTagBearbeitbar(gpsSessions, isOwner)}
        />
      )}
      {(feedbackSessions.length > 0 ? feedbackSessions : [tag[0]]).map((s) => (
        // Die Kennung, auf die ?eintrag= zeigt. Hervorgehoben wird nur der
        // Eintrag, auf den der Link zeigt.
        <div key={s.id} id={`eintrag-${s.id}`} className={cn("scroll-mt-20 rounded-lg", s.id === fokusId && "eintrag-hervorgehoben")}>
          <TrainerFeedback
            session={s}
            isOwner={isOwner}
            onUpdated={onChanged}
            neu={isOwner && istNeuesFeedback(s, gesehenBeiStart)}
          />
        </div>
      ))}
    </div>
  );
}
