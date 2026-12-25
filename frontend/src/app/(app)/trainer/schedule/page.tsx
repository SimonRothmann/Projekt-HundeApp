"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type {
  Club,
  Group,
  GroupTrainingCategory,
  GroupTrainingExercise,
  GroupTrainingLibrary,
  GroupTrainingSession,
  SessionTrainer,
} from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AktionenMenue } from "@/components/ui/aktionen-menue";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Ban, ChevronDown, ChevronUp, Clock, MapPin, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { SessionCounts } from "@/components/schedule/session-counts";
import { Zuklappbar } from "@/components/ui/zuklappbar";
import { AnwesenheitSheet } from "@/components/schedule/anwesenheit-sheet";
import { SerieAbsagenSheet, SerienUmfang, type SerienUmfangWert } from "@/components/schedule/serien-umfang";
import Link from "next/link";

import { einladbareGruppen } from "@/lib/beitrittsfreigabe";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { ortsformat } from "@/lib/ortsformat";
import { heuteIso, plusTage } from "@/lib/kalendertag";
import { useVorschauVereinsleben } from "@/lib/system-features";
import { serieStandardEnde, serienAenderung, vereinszeitUhr, wochentagVon } from "@/lib/termin-serie";
import { Ladefehler } from "@/components/ui/ladefehler";
const CATS: GroupTrainingCategory[] = [0, 1, 2];
const categoryLabel: Record<GroupTrainingCategory, string> = { 0: uebersetzbar("Welpen"), 1: uebersetzbar("Junghunde"), 2: uebersetzbar("Basis") };
const categoryVariant: Record<GroupTrainingCategory, "default" | "secondary" | "outline"> = { 0: "default", 1: "secondary", 2: "outline" };

const textareaClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

type ContentDraft = { key: string; exerciseId: string | null; freeText: string | null };
let draftSeq = 0;
const exDraft = (id: string): ContentDraft => ({ key: `k${draftSeq++}`, exerciseId: id, freeText: null });
const textDraft = (text: string): ContentDraft => ({ key: `k${draftSeq++}`, exerciseId: null, freeText: text });

type Mode = "single" | "series";
type Form = {
  editingId: string | null;
  mode: Mode;
  groupId: string;
  category: GroupTrainingCategory;
  date: string; // single
  time: string;
  weekday: number; // series
  fromDate: string;
  toDate: string;
  durationMinutes: string;
  location: string;
  notes: string;
  content: ContentDraft[];
  trainerIds: string[];
  autoContent: boolean; // Serie: pro Termin einen frischen Mix generieren
  // Beim Bearbeiten eines Serientermins (Vorschau Vereinsleben): Id, wie viele folgen, die Werte beim Öffnen und
  // wofür eine Änderung von Uhrzeit, Dauer oder Ort gilt.
  serie: { id: string; folgende: number; zeit: string; dauer: number; ort: string } | null;
  umfang: SerienUmfangWert;
};

const emptyForm = (): Form => ({
  editingId: null,
  mode: "series", // Vereinstrainings laufen meist wöchentlich – Serie als Default
  groupId: "",
  category: 0,
  date: heuteIso(),
  time: "18:00",
  // Serie vorbelegt: Beginn heute, Wochentag des Beginns, Ende nach zwölf Wochen -
  // sonst stünde dort "heute bis heute" und ergäbe meist null Termine.
  weekday: wochentagVon(heuteIso()) ?? 2,
  fromDate: heuteIso(),
  toDate: serieStandardEnde(heuteIso()),
  durationMinutes: "60",
  location: "",
  notes: "",
  content: [],
  trainerIds: [],
  autoContent: false,
  serie: null,
  umfang: "einzeln",
});

export default function SchedulePage() {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const ort = ortsformat(useSprache());
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(ort, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" });
  // 4.10.2026 ist ein Sonntag - so folgt der Wochentag (0 = Sonntag) der Sprache.
  const wochentagName = (tag: number) => new Date(2026, 9, 4 + tag).toLocaleDateString(ort, { weekday: "long" });
  const { user } = useAuth();
  const vorschau = useVorschauVereinsleben();
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [clubsFehler, setClubsFehler] = useState(false);
  const [termineFehler, setTermineFehler] = useState(false);
  const [clubId, setClubId] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  // Für welchen Verein die Gruppen geladen sind ("" = noch nicht oder gescheitert): Eine leere Liste heißt nur dann "keine Gruppe", wenn sie auch da ist.
  const [gruppenVon, setGruppenVon] = useState("");
  const [library, setLibrary] = useState<GroupTrainingLibrary | null>(null);
  const [clubTrainers, setClubTrainers] = useState<SessionTrainer[]>([]);
  const [sessions, setSessions] = useState<GroupTrainingSession[] | null>(null);

  const [filterGroup, setFilterGroup] = useState("");
  const [mineOnly, setMineOnly] = useState(false);

  const [form, setForm] = useState<Form | null>(null);
  // Von "Vorbereiten" auf der Karte "Nächster Termin" (?termin=): dieser Termin öffnet nach dem ersten Laden zum Bearbeiten - einmal.
  const oeffneTerminRef = useRef<string | null>(null);
  const [addBausteinId, setAddBausteinId] = useState("");
  const [addFreeText, setAddFreeText] = useState("");
  const [saving, setSaving] = useState(false);
  // Anwesenheit (Vereinsleben): der Termin, dessen Liste offen ist.
  const [anwesenheitTermin, setAnwesenheitTermin] = useState<GroupTrainingSession | null>(null);
  const [anwesenheitOffen, setAnwesenheitOffen] = useState(false);
  const [generating, setGenerating] = useState(false);
  // Serientermin, den die Trainer:in absagen will (Wahl: nur dieser / dieser und alle folgenden).
  const [serieAbsagen, setSerieAbsagen] = useState<GroupTrainingSession | null>(null);

  const exercisesById = useMemo(() => {
    const m = new Map<string, GroupTrainingExercise>();
    library?.exercises.forEach((e) => m.set(e.id, e));
    return m;
  }, [library]);

  const loadSchedule = useCallback(async () => {
    if (!clubId) return;
    // Mit der Vorschau Vereinsleben reicht die Liste 30 Tage zurück: So lange lässt sich die Anwesenheit noch setzen.
    const params = new URLSearchParams({ from: vorschau ? plusTage(heuteIso(), -30) : heuteIso() });
    if (filterGroup) params.set("groupId", filterGroup);
    if (mineOnly) params.set("mineOnly", "true");
    try {
      const liste = await api.get<GroupTrainingSession[]>(`/api/group-training/schedule/clubs/${clubId}?${params}`);
      // Vergangene Termine bleiben nur, wenn die Anwesenheit noch geht.
      const tagesbeginn = new Date(`${heuteIso()}T00:00:00`).getTime();
      setTermineFehler(false);
      setSessions(liste.filter((x) => x.presentCount != null || new Date(x.startsAt).getTime() >= tagesbeginn));
      const gesucht = oeffneTerminRef.current;
      if (gesucht) {
        oeffneTerminRef.current = null;
        // Nicht gefunden oder nicht verwaltbar: es bleibt bei der Liste.
        const s = liste.find((x) => x.id === gesucht);
        if (s?.kannVerwalten) openEdit(s);
      }
    } catch (err) {
      setTermineFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Termine konnten nicht geladen werden."));
    }
  // t bewusst nicht in der Liste - siehe die Effekte oben: Der
  // Uebersetzer wird nur im Fehlerfall gebraucht.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, filterGroup, mineOnly, vorschau]);

  useEffect(() => {
    api.get<Club[]>("/api/groups/my-clubs").then((data) => {
      setClubs(data);
      // Von der Karte "Nächster Termin" kommt der Verein des Termins mit
      // (?verein=). Nur ein Verein aus der eigenen Liste gilt - alles andere
      // fällt auf den ersten zurück.
      let gewuenscht: string | null = null;
      try {
        const adresse = new URLSearchParams(window.location.search);
        gewuenscht = adresse.get("verein");
        oeffneTerminRef.current = adresse.get("termin");
      } catch {
        // Ohne lesbare Adresse bleibt es beim ersten Verein.
      }
      const start = data.find((c) => c.id === gewuenscht)?.id ?? data[0]?.id;
      if (start) setClubId((prev) => prev || start);
    }).catch(() => setClubsFehler(true));
  }, []);

  useEffect(() => {
    if (!clubId) return;
    // Nur die Gruppen, die man verwaltet (myRelation 3 = Trainer:in): Mit der Rolle Training
    // sind das die eigenen, als Ausbildungswart:in/Verwaltung alle - für fremde gäbe es keine Termine.
    api
      .get<Group[]>(`/api/clubs/${clubId}/groups`)
      .then((liste) => {
        setGroups(einladbareGruppen(liste));
        setGruppenVon(clubId);
      })
      .catch(() => {
        setGroups([]);
        setGruppenVon("");
      });
    api.get<GroupTrainingLibrary>(`/api/group-training/clubs/${clubId}/library`).then(setLibrary).catch(() => setLibrary(null));
    api.get<SessionTrainer[]>(`/api/group-training/schedule/clubs/${clubId}/trainers`).then(setClubTrainers).catch((err) => {
      // Die Auswahl bleibt leer, aber die Ursache wird gemeldet.
      setClubTrainers([]);
      toast.error(err instanceof ApiError ? err.message : t("Trainer:innen konnten nicht geladen werden."));
    });
    // t bewusst nicht in den Abhängigkeiten: ein Sprachwechsel lädt nichts neu.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSchedule();
  }, [loadSchedule]);

  // Wer im Verein nur Training hat und keine Gruppe leitet oder betreut, kann keinen Termin planen - "Neuer Termin" liefe ins Leere.
  const ohneGruppe = gruppenVon === clubId && groups.length === 0;

  function openCreate() {
    const f = emptyForm();
    if (groups.length > 0) f.groupId = groups[0].id;
    if (user) f.trainerIds = [user.userId];
    setForm(f);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEdit(s: GroupTrainingSession) {
    const d = new Date(s.startsAt);
    setForm({
      editingId: s.id,
      mode: "single",
      groupId: s.groupId,
      category: s.category,
      date: heuteIso(d.getTime()),
      time: d.toTimeString().slice(0, 5),
      weekday: d.getDay(),
      fromDate: heuteIso(),
      toDate: heuteIso(),
      durationMinutes: String(s.durationMinutes),
      location: s.location ?? "",
      notes: s.notes ?? "",
      content: s.items.map((i) => (i.exerciseId ? exDraft(i.exerciseId) : textDraft(i.freeText ?? ""))),
      trainerIds: s.trainers.map((trainer) => trainer.userId),
      autoContent: false,
      serie: vorschau && s.seriesId && (s.seriesFollowingCount ?? 0) > 0
        ? { id: s.seriesId, folgende: s.seriesFollowingCount ?? 0, zeit: d.toTimeString().slice(0, 5), dauer: s.durationMinutes, ort: s.location ?? "" }
        : null,
      umfang: "einzeln",
    });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleTrainer(userId: string, on: boolean) {
    setForm((f) => {
      if (!f) return f;
      const set = new Set(f.trainerIds);
      if (on) set.add(userId);
      else set.delete(userId);
      return { ...f, trainerIds: [...set] };
    });
  }

  function patch(p: Partial<Form>) {
    setForm((f) => (f ? { ...f, ...p } : f));
  }
  // Ändert sich der Beginn der Serie, ziehen Ende und Wochentag mit - aber nur, solange sie
  // noch die Vorbelegung zum alten Beginn sind. Was jemand von Hand gewählt hat, bleibt.
  function aendereBeginn(neu: string) {
    setForm((f) => {
      if (!f) return f;
      const neuerTag = wochentagVon(neu);
      return {
        ...f,
        fromDate: neu,
        toDate: f.toDate === serieStandardEnde(f.fromDate) ? serieStandardEnde(neu) : f.toDate,
        weekday: neuerTag !== null && f.weekday === wochentagVon(f.fromDate) ? neuerTag : f.weekday,
      };
    });
  }
  function moveContent(index: number, dir: -1 | 1) {
    setForm((f) => {
      if (!f) return f;
      const c = [...f.content];
      const t = index + dir;
      if (t < 0 || t >= c.length) return f;
      [c[index], c[t]] = [c[t], c[index]];
      return { ...f, content: c };
    });
  }

  async function generateContent() {
    if (!form) return;
    setGenerating(true);
    try {
      const picked = await api.get<GroupTrainingExercise[]>(`/api/group-training/schedule/clubs/${clubId}/generate-content?${new URLSearchParams({ category: String(form.category), ...(form.groupId ? { groupId: form.groupId, startsAt: startsAtFuerVorschlag(form) } : {}) })}`);
      if (picked.length === 0) {
        toast.info(t("Keine passenden Bausteine in der Bibliothek – lege welche an oder übernimm den Starter-Katalog."));
      }
      patch({ content: picked.map((e) => exDraft(e.id)) });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Vorschlag konnte nicht erzeugt werden."));
    } finally {
      setGenerating(false);
    }
  }

  function applyUnit(unitId: string) {
    const unit = library?.units.find((u) => u.id === unitId);
    if (!unit) return;
    patch({ content: unit.items.map((i) => exDraft(i.exerciseId)) });
  }

  function contentPayload(content: ContentDraft[]) {
    return content
      .filter((c) => c.exerciseId || c.freeText?.trim())
      .map((c) => ({ exerciseId: c.exerciseId, freeText: c.exerciseId ? null : c.freeText?.trim() || null }));
  }

  async function submit() {
    if (!form) return;
    if (!form.groupId) return toast.error(t("Gruppe wählen."));
    const items = contentPayload(form.content);
    const duration = Number(form.durationMinutes) || 60;
    const trainerUserIds = form.trainerIds;
    setSaving(true);
    try {
      if (form.mode === "single") {
        const startsAt = new Date(`${form.date}T${form.time}`).toISOString();
        // "Dieser und alle folgenden": Die Serie ändert Uhrzeit, Dauer und Ort samt EINEM Hinweis - danach speichert der
        // Termin sich selbst mit denselben Werten, damit er keinen zweiten Hinweis auslöst.
        const aenderung = form.editingId && form.serie && form.umfang === "folgende"
          ? serienAenderung({ time: form.serie.zeit, durationMinutes: form.serie.dauer, location: form.serie.ort }, { time: form.time, durationMinutes: duration, location: form.location })
          : null;
        if (aenderung && form.serie && form.editingId) {
          await api.put(`/api/group-training/schedule/series/${form.serie.id}`, {
            fromSessionId: form.editingId,
            startTime: aenderung.startTime ? vereinszeitUhr(form.date, aenderung.startTime) : null,
            durationMinutes: aenderung.durationMinutes ?? null,
            location: aenderung.location ?? null,
          });
        }
        const body = { groupId: form.groupId, category: form.category, startsAt, durationMinutes: duration, location: form.location.trim() || null, notes: form.notes.trim() || null, trainerUserIds, items };
        if (form.editingId) await api.put(`/api/group-training/schedule/sessions/${form.editingId}`, body);
        else await api.post(`/api/group-training/schedule/clubs/${clubId}/sessions`, body);
        toast.success(form.editingId ? t("Termin aktualisiert.") : t("Termin angelegt."));
      } else {
        const starts = seriesDates(form);
        if (starts.length === 0) return toast.error(t("Kein Termin im Zeitraum am gewählten Wochentag."));
        const body = {
          groupId: form.groupId,
          category: form.category,
          starts,
          durationMinutes: duration,
          location: form.location.trim() || null,
          trainerUserIds,
          items: form.autoContent ? [] : items,
          autoGenerateContent: form.autoContent,
        };
        const created = await api.post<GroupTrainingSession[]>(`/api/group-training/schedule/clubs/${clubId}/series`, body);
        toast.success(created.length === 1 ? t("1 Termin angelegt.") : t("{n} Termine angelegt.", { n: created.length }));
      }
      setForm(null);
      await loadSchedule();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Speichern fehlgeschlagen."));
    } finally {
      setSaving(false);
    }
  }

  async function cancelSerie(s: GroupTrainingSession, umfang: SerienUmfangWert) {
    try {
      if (umfang === "folgende" && s.seriesId) await api.post(`/api/group-training/schedule/series/${s.seriesId}/cancel`, { fromSessionId: s.id });
      else await api.post(`/api/group-training/schedule/sessions/${s.id}/cancel`);
      toast.success(umfang === "folgende" ? t("Termine abgesagt.") : t("Termin abgesagt."));
      await loadSchedule();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Absagen fehlgeschlagen."));
    }
  }

  async function cancelSession(s: GroupTrainingSession) {
    // Serientermin mit Folgeterminen (Vorschau): erst die Wahl, ob nur dieser oder auch die folgenden.
    if (vorschau && s.seriesId && (s.seriesFollowingCount ?? 0) > 0) {
      setSerieAbsagen(s);
      return;
    }
    if (!(await rueckfrage({ titel: t("Termin am {datum} absagen?", { datum: fmtDate(s.startsAt) }), text: t("Mitglieder sehen die Absage."), bestaetigen: t("Absagen") }))) return;
    try {
      await api.post(`/api/group-training/schedule/sessions/${s.id}/cancel`);
      toast.success(t("Termin abgesagt."));
      await loadSchedule();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Absagen fehlgeschlagen."));
    }
  }
  async function deleteSession(s: GroupTrainingSession) {
    if (!(await rueckfrage({ titel: t("Termin am {datum} endgültig löschen?", { datum: fmtDate(s.startsAt) }), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/group-training/schedule/sessions/${s.id}`);
      toast.success(t("Termin gelöscht."));
      await loadSchedule();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Löschen fehlgeschlagen."));
    }
  }

  // Eine Serie ohne einen einzigen Termin lässt sich nicht anlegen - der Hinweis darunter sagt warum.
  const serieTermine = form ? seriesDates(form).length : 0;

  // Minuten stehen nur da, wo Bausteine sie liefern - bei reinem Freitext wäre "0 Min." irreführend.
  const uebungenText = (s: GroupTrainingSession) =>
    s.plannedMinutes === 0
      ? s.items.length === 1 ? t("1 Übung") : t("{anzahl} Übungen", { anzahl: s.items.length })
      : s.items.length === 1
        ? t("1 Übung · {minuten} Min.", { minuten: s.plannedMinutes })
        : t("{anzahl} Übungen · {minuten} Min.", { anzahl: s.items.length, minuten: s.plannedMinutes });

  const contentLabel = (c: ContentDraft) => (c.exerciseId ? exercisesById.get(c.exerciseId)?.title ?? t("(Baustein)") : c.freeText ?? "");


  // Kommende Termine wie vor VL5; vergangene nur mit Anwesenheit (Vorschau Vereinsleben), neueste zuerst.
  const tagesbeginn = new Date(`${heuteIso()}T00:00:00`).getTime();
  const kommende = (sessions ?? []).filter((x) => new Date(x.startsAt).getTime() >= tagesbeginn);
  const vergangene = (sessions ?? [])
    .filter((x) => new Date(x.startsAt).getTime() < tagesbeginn && x.presentCount != null)
    .sort((x, y) => y.startsAt.localeCompare(x.startsAt));
  const [vergangeneOffen, setVergangeneOffen] = useState(false);

  // Eine Terminzeile; vergangene (nur mit Anwesenheit) stehen im eingeklappten Abschnitt unter der Liste.
  const terminZeile = (s: GroupTrainingSession, vergangen = false) => (
        <li key={s.id} className="flex flex-col gap-2 px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium", s.status === 1 && "text-muted-foreground line-through")}>{fmtDate(s.startsAt)} · {fmtTime(s.startsAt)} <span className="text-muted-foreground">({t("{n} Min.", { n: s.durationMinutes })})</span></p>
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{s.groupName}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
              <Badge variant={categoryVariant[s.category]}>{t(categoryLabel[s.category])}</Badge>
              {s.status === 1 && <Badge variant="destructive">{t("Abgesagt")}</Badge>}
              {/* Termine fremder Gruppen (als Termin-Trainer:in eingetragen) bleiben ohne Menü: der Server ließe sie nicht zu. */}
              {s.kannVerwalten && (
                <AktionenMenue
                  label={t("Aktionen für {name}", { name: `${fmtDate(s.startsAt)} ${fmtTime(s.startsAt)}` })}
                  className="coarse:size-11"
                  aktionen={[
                    { label: t("Bearbeiten"), icon: Pencil, onSelect: () => openEdit(s) },
                    ...(s.status === 0 ? [{ label: t("Absagen"), icon: Ban, onSelect: () => cancelSession(s), destruktiv: true }] : []),
                    { label: t("Löschen"), icon: Trash2, onSelect: () => deleteSession(s), destruktiv: true },
                  ]}
                />
              )}
            </div>
          </div>
          {s.seriesId && s.status === 0 && (
            <p className="text-xs text-muted-foreground">{s.seriesFollowingCount === 1 ? t("Serie · 1 weiterer Termin") : (s.seriesFollowingCount ?? 0) > 0 ? t("Serie · {n} weitere", { n: s.seriesFollowingCount ?? 0 }) : t("Serie · letzter Termin")}</p>
          )}
          {s.location && <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{s.location}</p>}
          {s.status === 0 && <SessionCounts termin={s} />}
          {s.presentCount != null && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Button type="button" size="sm" variant="secondary" className="coarse:min-h-11" onClick={() => { setAnwesenheitTermin(s); setAnwesenheitOffen(true); }}>{t("Anwesenheit")}</Button>
              {s.presentCount > 0 ? <span className="text-xs text-muted-foreground">{t("{n} anwesend", { n: s.presentCount })}</span> : vergangen && <span className="text-xs text-muted-foreground">{t("noch offen")}</span>}
            </div>
          )}
          {s.trainers.length > 0 && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t("Trainer:")} {s.trainers.map((trainer) => `${trainer.firstName} ${trainer.lastName}`.trim() || "?").join(", ")}</p>}
          {s.items.length > 0 && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" />{uebungenText(s)}</p>
          )}
          {s.items.length > 0 && (
            <ol className={cn("flex flex-col gap-0.5 pl-1 text-sm", s.status === 1 && "text-muted-foreground")}>
              {s.items.map((i, idx) => (
                <li key={i.id} className="[overflow-wrap:anywhere]">{idx + 1}. {i.exercise ? i.exercise.title : i.freeText}{i.exercise?.focus && <span className="text-muted-foreground"> · {i.exercise.focus}</span>}</li>
              ))}
            </ol>
          )}
        </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight">{t("Terminplanung")}</h1>
        {clubs !== null && clubs.length > 0 && !form && !ohneGruppe && (
          <Button className="shrink-0" onClick={openCreate}><Plus className="size-4" />{t("Neuer Termin")}</Button>
        )}
      </div>

      {clubs === null && clubsFehler ? (
        <Ladefehler text={t("Vereine konnten nicht geladen werden.")} />
      ) : clubs === null ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : clubs.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">{t("Die Terminplanung ist für Vereinstrainer:innen. Du bist für keinen Verein als Trainer:in eingetragen.")}</CardContent></Card>
      ) : (
        <>
          {clubs.length > 1 && (
            <div className="flex flex-col gap-1">
              <Label>{t("Verein")}</Label>
              <Select
                value={clubId}
                onValueChange={(v) => {
                  setClubId(v ?? "");
                  // Gruppe und "Nur meine" gehören zum alten Verein - und ohne Filterzeile (eine Gruppe) ließen sie sich nicht mehr lösen.
                  setFilterGroup("");
                  setMineOnly(false);
                }}
              >
                <SelectTrigger aria-label={t("Verein")} className="w-56 max-w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{clubs.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}

          {form && (
            // overflow-visible: Die Karte schneidet sonst ab, und die Leiste unten bliebe nicht am Bildschirmrand haften.
            <Card className="overflow-visible">
              <CardHeader className="p-3">
                <CardTitle className="text-base">{form.editingId ? t("Termin bearbeiten") : t("Neuer Termin")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-3 pt-0">
                {!form.editingId && (
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant={form.mode === "single" ? "default" : "outline"} onClick={() => patch({ mode: "single" })}>{t("Einzeltermin")}</Button>
                    <Button type="button" size="sm" variant={form.mode === "series" ? "default" : "outline"} onClick={() => patch({ mode: "series" })}>{t("Wöchentliche Serie")}</Button>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t("Gruppe")}</Label>
                    <Select value={form.groupId} onValueChange={(v) => patch({ groupId: v ?? "" })}>
                      <SelectTrigger aria-label={t("Gruppe")} className="w-52 max-w-full"><SelectValue placeholder={t("Gruppe…")} /></SelectTrigger>
                      <SelectContent>{groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t("Stufe")}</Label>
                    <Select value={String(form.category)} onValueChange={(v) => patch({ category: Number(v ?? "0") as GroupTrainingCategory })}>
                      <SelectTrigger aria-label={t("Stufe")} className="w-36"><SelectValue /></SelectTrigger>
                      <SelectContent>{CATS.map((c) => <SelectItem key={c} value={String(c)}>{t(categoryLabel[c])}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>

                {clubTrainers.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t("Zuständige Trainer:innen")}</Label>
                    <div className="flex flex-wrap gap-x-3">
                      {clubTrainers.map((trainer) => (
                        <label key={trainer.userId} className="flex min-h-9 items-center gap-2 text-sm coarse:min-h-11">
                          <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={form.trainerIds.includes(trainer.userId)} onChange={(e) => toggleTrainer(trainer.userId, e.target.checked)} />
                          {trainer.firstName} {trainer.lastName}{user?.userId === trainer.userId ? t(" (du)") : ""}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {form.mode === "single" ? (
                  <div className="flex flex-wrap gap-3">
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Datum")}</Label><Input aria-label={t("Datum")} type="date" className="w-40" value={form.date} onChange={(e) => patch({ date: e.target.value })} /></div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Uhrzeit")}</Label><Input aria-label={t("Uhrzeit")} type="time" className="w-28" value={form.time} onChange={(e) => patch({ time: e.target.value })} /></div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Dauer (Min)")}</Label><Input aria-label={t("Dauer (Min)")} type="number" min={15} max={240} className="w-24" value={form.durationMinutes} onChange={(e) => patch({ durationMinutes: e.target.value })} /></div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <div className="flex flex-col gap-1">
                      <Label className="text-xs">{t("Wochentag")}</Label>
                      <Select value={String(form.weekday)} onValueChange={(v) => patch({ weekday: Number(v ?? "2") })}>
                        <SelectTrigger aria-label={t("Wochentag")} className="w-36"><SelectValue /></SelectTrigger>
                        <SelectContent>{[1, 2, 3, 4, 5, 6, 0].map((d) => <SelectItem key={d} value={String(d)}>{wochentagName(d)}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Uhrzeit")}</Label><Input aria-label={t("Uhrzeit")} type="time" className="w-28" value={form.time} onChange={(e) => patch({ time: e.target.value })} /></div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Von")}</Label><Input aria-label={t("Von")} type="date" className="w-40" value={form.fromDate} onChange={(e) => aendereBeginn(e.target.value)} /></div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Bis")}</Label><Input aria-label={t("Bis")} type="date" className="w-40" value={form.toDate} onChange={(e) => patch({ toDate: e.target.value })} /></div>
                    <div className="flex flex-col gap-1"><Label className="text-xs">{t("Dauer (Min)")}</Label><Input aria-label={t("Dauer (Min)")} type="number" min={15} max={240} className="w-24" value={form.durationMinutes} onChange={(e) => patch({ durationMinutes: e.target.value })} /></div>
                  </div>
                )}
                {form.mode === "series" && (serieTermine === 0
                  ? <p className="text-xs text-destructive" role="status">{t("Kein Termin im Zeitraum am gewählten Wochentag.")}</p>
                  : <p className="text-xs text-muted-foreground">{serieTermine === 1 ? t("Erzeugt 1 Einzeltermin – danach frei einzeln anpass-/absagbar.") : t("Erzeugt {n} Einzeltermine – danach frei einzeln anpass-/absagbar.", { n: serieTermine })}</p>)}

                <div className="flex flex-col gap-1">
                  <Label className="text-xs">{t("Ort (optional, z.B. Wald / Parkplatz)")}</Label>
                  <Input aria-label={t("Ort (optional, z.B. Wald / Parkplatz)")} value={form.location} onChange={(e) => patch({ location: e.target.value })} maxLength={200} placeholder={t("Üblicher Platz, wenn leer")} />
                </div>
                {form.mode === "single" && (
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t("Notiz (optional)")}</Label>
                    <textarea aria-label={t("Notiz (optional)")} className={textareaClass} rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} maxLength={2000} />
                  </div>
                )}

                {form.mode === "series" && (
                  <label className="flex min-h-9 items-center gap-2 text-sm coarse:min-h-11">
                    <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={form.autoContent} onChange={(e) => patch({ autoContent: e.target.checked })} />
{t("Inhalt je Termin automatisch generieren (abwechslungsreicher Mix)")}
                  </label>
                )}

                {/* Inhalt */}
                {!(form.mode === "series" && form.autoContent) && (
                <div className="flex flex-col gap-2 border-t pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs">{t("Inhalt (Übungen in Reihenfolge)")}</Label>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="ghost" disabled={generating} onClick={generateContent}>
                        <Sparkles className="size-3.5" />
                        {generating ? t("Generiere…") : t("Vorschlag generieren")}
                      </Button>
                      {library && library.units.filter((u) => u.category === form.category).length > 0 && (
                        <Select value="" onValueChange={(v) => v && applyUnit(v)}>
                          <SelectTrigger aria-label={t("Einheit übernehmen…")} className="w-44 max-w-full"><SelectValue placeholder={t("Einheit übernehmen…")} /></SelectTrigger>
                          <SelectContent>{library.units.filter((u) => u.category === form.category).map((u) => <SelectItem key={u.id} value={u.id}>{u.title}</SelectItem>)}</SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>

                  {form.content.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t("Noch kein Inhalt – generieren, aus der Bibliothek übernehmen oder unten hinzufügen.")}</p>
                  ) : (
                    <ol className="flex flex-col divide-y">
                      {form.content.map((c, index) => (
                        <li key={c.key} className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0">
                          <span className="text-xs text-muted-foreground">{index + 1}.</span>
                          <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                            {contentLabel(c)}
                            {c.freeText && <Badge variant="outline" className="ml-1">{t("Freitext")}</Badge>}
                          </span>
                          <div className="flex shrink-0 gap-0.5">
                            <Button type="button" size="icon" variant="ghost" className="size-7 coarse:size-11" disabled={index === 0} onClick={() => moveContent(index, -1)} aria-label={t("Hoch")}><ChevronUp className="size-4" /></Button>
                            <Button type="button" size="icon" variant="ghost" className="size-7 coarse:size-11" disabled={index === form.content.length - 1} onClick={() => moveContent(index, 1)} aria-label={t("Runter")}><ChevronDown className="size-4" /></Button>
                            <Button type="button" size="icon" variant="ghost" className="size-7 coarse:size-11" onClick={() => patch({ content: form.content.filter((_, i) => i !== index) })} aria-label={t("Entfernen")}><X className="size-4 text-muted-foreground" /></Button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Select value={addBausteinId} onValueChange={(v) => { if (v) { patch({ content: [...form.content, exDraft(v)] }); } setAddBausteinId(""); }}>
                      <SelectTrigger aria-label={t("Baustein hinzufügen…")} className="min-w-40 flex-1"><SelectValue placeholder={t("Baustein hinzufügen…")} /></SelectTrigger>
                      <SelectContent className="max-h-[60vh] touch-pan-y overscroll-contain">
                        {(library?.exercises ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{t(categoryLabel[e.category])} · {e.title}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <div className="flex flex-1 gap-2">
                      <Input className="flex-1" placeholder={t("Freitext-Übung")} value={addFreeText} onChange={(e) => setAddFreeText(e.target.value)} maxLength={500} />
                      <Button type="button" size="sm" variant="secondary" disabled={!addFreeText.trim()} onClick={() => { patch({ content: [...form.content, textDraft(addFreeText.trim())] }); setAddFreeText(""); }}>+</Button>
                    </div>
                  </div>
                </div>
                )}

                {form.editingId && form.serie && serienAenderung({ time: form.serie.zeit, durationMinutes: form.serie.dauer, location: form.serie.ort }, { time: form.time, durationMinutes: Number(form.durationMinutes) || 60, location: form.location }) && (
                  <div className="border-t pt-3">
                    <SerienUmfang wert={form.umfang} onChange={(umfang) => patch({ umfang })} name="serie-aendern" />
                  </div>
                )}

                {/* Feste Leiste unten: Speichern bleibt im Daumenbereich, auch wenn das Formular lang wird. Auf dem Handy über der unteren Navigation (~4,5 rem hoch plus Safe-Area), am Desktop am Rand. */}
                <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 -mx-3 -mb-3 flex gap-2 rounded-b-xl border-t bg-card px-3 py-2 md:bottom-0">
                  <Button type="button" disabled={saving || (form.mode === "series" && !form.editingId && serieTermine === 0)} onClick={submit}>{saving ? t("Speichert…") : form.editingId ? t("Speichern") : form.mode === "series" ? t("Serie anlegen") : t("Anlegen")}</Button>
                  <Button type="button" variant="ghost" onClick={() => setForm(null)}>{t("Abbrechen")}</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {ohneGruppe && (
            <Card><CardContent className="py-4 text-sm text-muted-foreground">{t("Termine planst du für Gruppen, die du leitest oder betreust. In diesem Verein hast du noch keine - lege auf der Trainer-Übersicht eine an.")}</CardContent></Card>
          )}

          {/* Filter: erst ab zwei Gruppen - mit einer gäbe es nichts auszuwählen. */}
          {groups.length > 1 && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <Label className="text-xs">{t("Gruppe")}</Label>
                <Select value={filterGroup} onValueChange={(v) => setFilterGroup(v ?? "")}>
                  <SelectTrigger aria-label={t("Gruppe")} className="h-8 w-44 max-w-full"><SelectValue placeholder={t("Alle Gruppen")} /></SelectTrigger>
                  <SelectContent><SelectItem value="">{t("Alle Gruppen")}</SelectItem>{groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-1.5 pb-1.5 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />{t("Nur meine")}</label>
            </div>
          )}

          {vorschau && filterGroup && (
            <Link href={`/trainer/${filterGroup}/plan`} className="min-h-9 self-start py-1 text-sm text-primary-text underline-offset-4 hover:underline coarse:min-h-11">{t("Gruppenplan ansehen")}</Link>
          )}

          {/* Agenda */}
          {sessions === null && termineFehler ? (
            <Ladefehler text={t("Termine konnten nicht geladen werden.")} onNochmal={() => void loadSchedule()} />
          ) : sessions === null ? (
            <div aria-busy="true">
              <span className="sr-only">{t("Lädt…")}</span>
              <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
            </div>
          ) : (
            <>
              {kommende.length === 0 ? (
                <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t("Keine kommenden Termine.")}</CardContent></Card>
              ) : (
                // EINE Karte, je Termin eine Zeile mit Trennlinie; Bearbeiten, Absagen und Löschen im ⋯-Menü.
                <Card className="gap-0 py-0">
                  <ul className="divide-y">{kommende.map((s) => terminZeile(s))}</ul>
                </Card>
              )}
              {vergangene.length > 0 && (
                <div>
                  <button
                    type="button"
                    aria-expanded={vergangeneOffen}
                    onClick={() => setVergangeneOffen((o) => !o)}
                    className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-1 text-left text-sm text-muted-foreground coarse:min-h-11"
                  >
                    <span className="min-w-0">{t("Vergangene Termine – Anwesenheit")}</span>
                    <ChevronDown className={cn("size-4 shrink-0 transition-transform", vergangeneOffen && "rotate-180")} aria-hidden />
                  </button>
                  <Zuklappbar offen={vergangeneOffen} className="pt-2">
                    <Card className="gap-0 py-0">
                      <ul className="divide-y">{vergangene.map((s) => terminZeile(s, true))}</ul>
                    </Card>
                  </Zuklappbar>
                </div>
              )}
            </>
          )}
        </>
      )}
      {serieAbsagen && (
        <SerieAbsagenSheet
          key={serieAbsagen.id}
          termin={serieAbsagen}
          datum={fmtDate(serieAbsagen.startsAt)}
          open
          onOpenChange={(o) => { if (!o) setSerieAbsagen(null); }}
          onBestaetigt={(umfang) => cancelSerie(serieAbsagen, umfang)}
        />
      )}
      {anwesenheitTermin && (
        <AnwesenheitSheet
          termin={anwesenheitTermin}
          open={anwesenheitOffen}
          onOpenChange={setAnwesenheitOffen}
          onSaved={(n) => setSessions((alt) => alt && alt.map((x) => (x.id === anwesenheitTermin.id ? { ...x, presentCount: n } : x)))}
        />
      )}
    </div>
  );
}

// Konkrete Termin-Zeitpunkte einer wöchentlichen Serie (zeitzonen-korrekt im Browser).
function seriesDates(form: Form): string[] {
  const out: string[] = [];
  const from = new Date(`${form.fromDate}T${form.time}`);
  const to = new Date(`${form.toDate}T23:59:59`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return out;
  const d = new Date(from);
  // auf den ersten passenden Wochentag ab "from" vorrücken
  while (d.getDay() !== form.weekday && d <= to) d.setDate(d.getDate() + 1);
  while (d <= to) {
    out.push(d.toISOString());
    d.setDate(d.getDate() + 7);
  }
  return out;
}

// Beginn für den Vorschlag-Generator: Einzeltermin = Datum + Uhrzeit, Serie = ihr erster Tag.
function startsAtFuerVorschlag(form: Form): string {
  const d = new Date(`${form.mode === "single" ? form.date : form.fromDate}T${form.time}`);
  return (Number.isNaN(d.getTime()) ? new Date() : d).toISOString();
}
