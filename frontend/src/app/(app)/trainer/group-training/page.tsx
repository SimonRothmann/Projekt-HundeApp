"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { GROUP_EXAM, type Club, type GroupTrainingCategory, type GroupTrainingExercise, type GroupTrainingLibrary } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AktionenMenue } from "@/components/ui/aktionen-menue";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown, ChevronRight, ChevronUp, Clock, Copy, Download, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
import { Ladefehler } from "@/components/ui/ladefehler";
const CATS: GroupTrainingCategory[] = [0, 1, 2];
const categoryLabel: Record<GroupTrainingCategory, string> = { 0: uebersetzbar("Welpen"), 1: uebersetzbar("Junghunde"), 2: uebersetzbar("Basis") };
const categoryVariant: Record<GroupTrainingCategory, "default" | "secondary" | "outline"> = { 0: "default", 1: "secondary", 2: "outline" };

const EXAM_FLAGS: { bit: number; label: string }[] = Object.entries(GROUP_EXAM).map(([label, bit]) => ({ bit, label }));
const examLabels = (mask: number) => EXAM_FLAGS.filter((f) => (mask & f.bit) !== 0).map((f) => f.label);

const textareaClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

type ExerciseForm = {
  id: string | null;
  category: GroupTrainingCategory;
  title: string;
  focus: string;
  durationMinutes: string;
  description: string;
  examTargets: number;
};

const emptyExerciseForm = (): ExerciseForm => ({ id: null, category: 0, title: "", focus: "", durationMinutes: "", description: "", examTargets: 0 });

type UnitForm = {
  id: string | null;
  category: GroupTrainingCategory;
  title: string;
  description: string;
  exerciseIds: string[];
};

const emptyUnitForm = (): UnitForm => ({ id: null, category: 0, title: "", description: "", exerciseIds: [] });

export default function GroupTrainingPage() {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [clubsFehler, setClubsFehler] = useState(false);
  const [bibliothekFehler, setBibliothekFehler] = useState(false);
  const [clubId, setClubId] = useState("");
  const [library, setLibrary] = useState<GroupTrainingLibrary | null>(null);

  const [exForm, setExForm] = useState<ExerciseForm | null>(null);
  const [unitForm, setUnitForm] = useState<UnitForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [addExerciseId, setAddExerciseId] = useState("");
  // Aktive Kategorie-Registerkarte: zeigt jeweils nur EINE Alterklasse
  // (Welpen/Junghunde/Basis) statt aller drei gleichzeitig - klare Trennung
  // und deutlich weniger Scrollen, besonders auf dem Handy.
  const [activeCat, setActiveCat] = useState<GroupTrainingCategory>(0);

  async function importStarter() {
    if (!(await rueckfrage({ titel: t("Best-Practice-Bausteine und Einheiten in diesen Verein übernehmen?"), text: t("Du kannst danach alles frei anpassen oder löschen."), bestaetigen: t("Übernehmen") }))) return;
    setImporting(true);
    try {
      const data = await api.post<GroupTrainingLibrary>(`/api/group-training/clubs/${clubId}/import-starter`);
      setLibrary(data);
      toast.success(t("Starter-Katalog übernommen."));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Katalog konnte nicht übernommen werden."));
    } finally {
      setImporting(false);
    }
  }

  const loadLibrary = useCallback(async (id: string) => {
    try {
      const data = await api.get<GroupTrainingLibrary>(`/api/group-training/clubs/${id}/library`);
      setLibrary(data);
      setBibliothekFehler(false);
    } catch (err) {
      setBibliothekFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Bibliothek konnte nicht geladen werden."));
    }
  // t bewusst nicht in der Liste - siehe die Effekte oben: Der
  // Uebersetzer wird nur im Fehlerfall gebraucht.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Eigene Vereine (nur die, in denen man Trainer:in ist) laden.
    api
      .get<Club[]>("/api/groups/my-clubs")
      .then((data) => {
        setClubs(data);
        if (data.length > 0) setClubId((prev) => prev || data[0].id);
      })
      .catch(() => setClubsFehler(true));
  }, []);

  useEffect(() => {
    // Bibliothek des gewählten Vereins laden (externe Quelle: REST API).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (clubId) loadLibrary(clubId);
  }, [clubId, loadLibrary]);

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // ---- Bausteine ----
  async function saveExercise() {
    if (!exForm) return;
    if (!exForm.title.trim()) {
      toast.error(t("Titel eingeben."));
      return;
    }
    const body = {
      category: exForm.category,
      title: exForm.title.trim(),
      focus: exForm.focus.trim() || null,
      durationMinutes: exForm.durationMinutes ? Number(exForm.durationMinutes) : null,
      description: exForm.description.trim() || null,
      examTargets: exForm.examTargets,
    };
    setSaving(true);
    try {
      if (exForm.id) await api.put(`/api/group-training/exercises/${exForm.id}`, body);
      else await api.post(`/api/group-training/clubs/${clubId}/exercises`, body);
      toast.success(exForm.id ? t("Baustein aktualisiert.") : t("Baustein angelegt."));
      setExForm(null);
      await loadLibrary(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Baustein konnte nicht gespeichert werden."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteExercise(ex: GroupTrainingExercise) {
    if (!(await rueckfrage({ titel: t("Baustein „{title}“ löschen?", { title: ex.title }), text: t("Er wird auch aus allen Einheiten entfernt."), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/group-training/exercises/${ex.id}`);
      toast.success(t("Baustein gelöscht."));
      await loadLibrary(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Baustein konnte nicht gelöscht werden."));
    }
  }

  function editExercise(ex: GroupTrainingExercise) {
    setActiveCat(ex.category);
    setExForm({
      id: ex.id,
      category: ex.category,
      title: ex.title,
      focus: ex.focus ?? "",
      durationMinutes: ex.durationMinutes != null ? String(ex.durationMinutes) : "",
      description: ex.description ?? "",
      examTargets: ex.examTargets,
    });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- Einheiten ----
  async function saveUnit() {
    if (!unitForm) return;
    if (!unitForm.title.trim()) {
      toast.error(t("Titel eingeben."));
      return;
    }
    if (unitForm.exerciseIds.length === 0) {
      toast.error(t("Mindestens einen Baustein wählen."));
      return;
    }
    const body = {
      category: unitForm.category,
      title: unitForm.title.trim(),
      description: unitForm.description.trim() || null,
      exerciseIds: unitForm.exerciseIds,
    };
    setSaving(true);
    try {
      if (unitForm.id) await api.put(`/api/group-training/units/${unitForm.id}`, body);
      else await api.post(`/api/group-training/clubs/${clubId}/units`, body);
      toast.success(unitForm.id ? t("Einheit aktualisiert.") : t("Einheit angelegt."));
      setUnitForm(null);
      await loadLibrary(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Einheit konnte nicht gespeichert werden."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteUnit(id: string, title: string) {
    if (!(await rueckfrage({ titel: t("Einheit „{title}“ löschen?", { title }), bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/group-training/units/${id}`);
      toast.success(t("Einheit gelöscht."));
      await loadLibrary(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Einheit konnte nicht gelöscht werden."));
    }
  }

  async function duplicateUnit(id: string) {
    try {
      await api.post(`/api/group-training/units/${id}/duplicate`);
      toast.success(t("Einheit als Kopie angelegt."));
      await loadLibrary(clubId);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Einheit konnte nicht kopiert werden."));
    }
  }

  function moveItem(index: number, dir: -1 | 1) {
    setUnitForm((f) => {
      if (!f) return f;
      const ids = [...f.exerciseIds];
      const target = index + dir;
      if (target < 0 || target >= ids.length) return f;
      [ids[index], ids[target]] = [ids[target], ids[index]];
      return { ...f, exerciseIds: ids };
    });
  }

  const exerciseById = (id: string) => library?.exercises.find((e) => e.id === id);

  function exerciseCard(ex: GroupTrainingExercise) {
    return (
      <li key={ex.id} className="flex items-start justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{ex.title}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            {ex.focus && <Badge variant="secondary">{ex.focus}</Badge>}
            {ex.durationMinutes != null && <span className="text-xs text-muted-foreground">{t("{n} Min.", { n: ex.durationMinutes })}</span>}
            {examLabels(ex.examTargets).map((l) => (
              <Badge key={l} variant="outline">{l}</Badge>
            ))}
          </div>
          {ex.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{ex.description}</p>}
        </div>
        <AktionenMenue
          label={t("Aktionen für {name}", { name: ex.title })}
          className="coarse:size-11"
          aktionen={[
            { label: t("Bearbeiten"), icon: Pencil, onSelect: () => editExercise(ex) },
            { label: t("Löschen"), icon: Trash2, onSelect: () => deleteExercise(ex), destruktiv: true },
          ]}
        />
      </li>
    );
  }

  // Nur die Inhalte der aktiven Kategorie-Registerkarte anzeigen.
  const catExercises = library ? library.exercises.filter((e) => e.category === activeCat) : [];
  const catUnits = library ? library.units.filter((u) => u.category === activeCat) : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Gruppentraining")}</h1>
        <p className="text-sm text-muted-foreground">
{t("Die gemeinsame Trainingsbibliothek deines Vereins – wähle eine Altersklasse.")}
        </p>
      </div>

      {clubs === null && clubsFehler ? (
        <Ladefehler text={t("Vereine konnten nicht geladen werden.")} />
      ) : clubs === null ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : clubs.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
{t("Die Vereins-Trainingsbibliothek ist für Vereinstrainer:innen. Du bist aktuell für keinen Verein als Trainer:in eingetragen.")}
          </CardContent>
        </Card>
      ) : (
        <>
          {clubs.length > 1 && (
            <div className="flex flex-col gap-2">
              <Label>{t("Verein")}</Label>
              <Select value={clubId} onValueChange={(v) => setClubId(v ?? "")}>
                <SelectTrigger aria-label={t("Verein")} className="w-full sm:w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {clubs.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {library === null && bibliothekFehler ? (
            <Ladefehler text={t("Bibliothek konnte nicht geladen werden.")} onNochmal={() => void loadLibrary(clubId)} />
          ) : library === null ? (
            <div className="flex flex-col gap-4" aria-busy="true">
              <span className="sr-only">{t("Lädt…")}</span>
              <div className="h-36 rounded-xl bg-card motion-safe:animate-pulse" />
            </div>
          ) : (
            <>
              {library.exercises.length === 0 && library.units.length === 0 && (
                <Card className="border-primary/40 bg-primary/5">
                  <CardContent className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Sparkles className="mt-0.5 size-6 shrink-0 text-primary-text" />
                      <div>
                        <p className="font-medium">{t("Mit einem fertigen Katalog starten?")}</p>
                        <p className="text-sm text-muted-foreground">
{t("Übernimm einen Best-Practice-Satz an Bausteinen und Einheiten (Welpen, Junghunde, Basis) – danach alles frei anpassbar.")}
                        </p>
                      </div>
                    </div>
                    <Button className="shrink-0" disabled={importing} onClick={importStarter}>
                      <Download className="size-4" />
                      {importing ? t("Übernehme…") : t("Starter-Katalog übernehmen")}
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Kategorie-Umschalter (Segmented Control): zeigt jeweils nur
                  EINE Altersklasse - klare Trennung, wenig Scrollen. Klebt beim
                  Scrollen unter dem Header, damit ein Wechsel jederzeit geht. */}
              <div className="sticky top-14 z-20 -mx-4 border-b border-border/60 bg-background/85 px-4 py-2 backdrop-blur md:top-0 md:-mx-8 md:px-8">
                <div className="flex gap-1 rounded-xl bg-muted p-1">
                  {CATS.map((cat) => {
                    const count = library.exercises.filter((e) => e.category === cat).length + library.units.filter((u) => u.category === cat).length;
                    const active = activeCat === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCat(cat)}
                        aria-pressed={active}
                        className={cn(
                          "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors",
                          active ? "bg-background text-foreground shadow-[var(--shadow-sm)]" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(categoryLabel[cat])}
                        {count > 0 && (
                          <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-primary/10 text-primary-text" : "bg-foreground/10 text-foreground")}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ===================== Bausteine ===================== */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    {t("Bausteine")} <span className="font-normal text-muted-foreground">· {catExercises.length}</span>
                  </h2>
                  {!exForm && (
                    <Button size="sm" onClick={() => setExForm({ ...emptyExerciseForm(), category: activeCat })}>
                      <Plus className="size-4" />
                      {t("Neu")}
                    </Button>
                  )}
                </div>

                {exForm && (
                  <Card>
                    <CardHeader className="p-3">
                      <CardTitle className="text-base">{exForm.id ? t("Baustein bearbeiten") : t("Neuer Baustein")}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 p-3 pt-0">
                      <div className="flex flex-wrap gap-3">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">{t("Kategorie")}</Label>
                          <Select value={String(exForm.category)} onValueChange={(v) => setExForm({ ...exForm, category: Number(v ?? "0") as GroupTrainingCategory })}>
                            <SelectTrigger aria-label={t("Kategorie")} className="w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {CATS.map((c) => (
                                <SelectItem key={c} value={String(c)}>{t(categoryLabel[c])}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">{t("Dauer (Min)")}</Label>
                          <Input aria-label={t("Dauer (Min)")} type="number" min={1} max={180} className="w-24" value={exForm.durationMinutes} onChange={(e) => setExForm({ ...exForm, durationMinutes: e.target.value })} />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Label className="text-xs">{t("Titel")}</Label>
                        <Input aria-label={t("Titel")} value={exForm.title} onChange={(e) => setExForm({ ...exForm, title: e.target.value })} maxLength={200} />
                      </div>
                      <div className="flex flex-col gap-1">
                        <Label className="text-xs">{t("Fokus (z.B. Leinenführigkeit)")}</Label>
                        <Input aria-label={t("Fokus (z.B. Leinenführigkeit)")} value={exForm.focus} onChange={(e) => setExForm({ ...exForm, focus: e.target.value })} maxLength={80} />
                      </div>
                      <div className="flex flex-col gap-1">
                        <Label className="text-xs">{t("Ablauf / Beschreibung")}</Label>
                        <textarea aria-label={t("Ablauf / Beschreibung")} className={textareaClass} rows={2} value={exForm.description} onChange={(e) => setExForm({ ...exForm, description: e.target.value })} maxLength={2000} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs">{t("Bereitet auf Prüfung vor (optional)")}</Label>
                        <div className="flex flex-wrap gap-3">
                          {EXAM_FLAGS.map((f) => (
                            <label key={f.bit} className="flex items-center gap-1.5 text-sm">
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={(exForm.examTargets & f.bit) !== 0}
                                onChange={(e) => setExForm({ ...exForm, examTargets: e.target.checked ? exForm.examTargets | f.bit : exForm.examTargets & ~f.bit })}
                              />
                              {f.label}
                            </label>
                          ))}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button type="button" disabled={saving} onClick={saveExercise}>
                          {saving ? t("Speichert…") : exForm.id ? t("Speichern") : t("Anlegen")}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setExForm(null)}>{t("Abbrechen")}</Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {catExercises.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    {t("Noch keine Bausteine für {stufe}.", { stufe: t(categoryLabel[activeCat]) })}
                  </p>
                ) : (
                  <Card className="gap-0 py-0">
                    <ul className="divide-y">{catExercises.map(exerciseCard)}</ul>
                  </Card>
                )}
              </section>

              {/* ===================== Einheiten ===================== */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    {t("Einheiten")} <span className="font-normal text-muted-foreground">· {catUnits.length}</span>
                  </h2>
                  {!unitForm && (
                    <Button
                      size="sm"
                      disabled={library.exercises.length === 0}
                      title={library.exercises.length === 0 ? t("Zuerst Bausteine anlegen") : undefined}
                      onClick={() => setUnitForm({ ...emptyUnitForm(), category: activeCat })}
                    >
                      <Plus className="size-4" />
                      {t("Neu")}
                    </Button>
                  )}
                </div>

                {unitForm && (
                  <Card>
                    <CardHeader className="p-3">
                      <CardTitle className="text-base">{unitForm.id ? t("Einheit bearbeiten") : t("Neue Einheit")}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 p-3 pt-0">
                      <div className="flex flex-wrap gap-3">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">{t("Kategorie")}</Label>
                          <Select value={String(unitForm.category)} onValueChange={(v) => setUnitForm({ ...unitForm, category: Number(v ?? "0") as GroupTrainingCategory })}>
                            <SelectTrigger aria-label={t("Kategorie")} className="w-40"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {CATS.map((c) => (
                                <SelectItem key={c} value={String(c)}>{t(categoryLabel[c])}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex flex-1 flex-col gap-1">
                          <Label className="text-xs">{t("Titel")}</Label>
                          <Input aria-label={t("Titel")} value={unitForm.title} onChange={(e) => setUnitForm({ ...unitForm, title: e.target.value })} maxLength={200} />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Label className="text-xs">{t("Beschreibung (optional)")}</Label>
                        <textarea aria-label={t("Beschreibung (optional)")} className={textareaClass} rows={2} value={unitForm.description} onChange={(e) => setUnitForm({ ...unitForm, description: e.target.value })} maxLength={2000} />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs">{t("Übungen (Reihenfolge)")}</Label>
                        {unitForm.exerciseIds.length === 0 ? (
                          <p className="text-xs text-muted-foreground">{t("Noch keine Bausteine gewählt.")}</p>
                        ) : (
                          <ol className="flex flex-col divide-y">
                            {unitForm.exerciseIds.map((id, index) => {
                              const ex = exerciseById(id);
                              return (
                                <li key={`${id}-${index}`} className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0">
                                  <span className="text-xs text-muted-foreground">{index + 1}.</span>
                                  <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                                    {ex ? ex.title : t("(unbekannt)")}
                                    {ex?.focus && <span className="text-muted-foreground"> · {ex.focus}</span>}
                                  </span>
                                  <div className="flex shrink-0 gap-0.5">
                                    <Button type="button" size="icon" variant="ghost" className="size-7 coarse:size-11" disabled={index === 0} onClick={() => moveItem(index, -1)} aria-label={t("Nach oben")}>
                                      <ChevronUp className="size-4" />
                                    </Button>
                                    <Button type="button" size="icon" variant="ghost" className="size-7 coarse:size-11" disabled={index === unitForm.exerciseIds.length - 1} onClick={() => moveItem(index, 1)} aria-label={t("Nach unten")}>
                                      <ChevronDown className="size-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="size-7 coarse:size-11"
                                      onClick={() => setUnitForm({ ...unitForm, exerciseIds: unitForm.exerciseIds.filter((_, i) => i !== index) })}
                                      aria-label={t("Entfernen")}
                                    >
                                      <X className="size-4 text-muted-foreground" />
                                    </Button>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        )}
                        <div className="flex gap-2">
                          <Select
                            value={addExerciseId}
                            onValueChange={(v) => {
                              if (v) setUnitForm({ ...unitForm, exerciseIds: [...unitForm.exerciseIds, v] });
                              setAddExerciseId("");
                            }}
                          >
                            <SelectTrigger aria-label={t("Baustein hinzufügen…")} className="flex-1">
                              <SelectValue placeholder={t("Baustein hinzufügen…")} />
                            </SelectTrigger>
                            <SelectContent className="max-h-[60vh] touch-pan-y overscroll-contain">
                              {library.exercises.map((ex) => (
                                <SelectItem key={ex.id} value={ex.id}>
                                  {t(categoryLabel[ex.category])} · {ex.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button type="button" disabled={saving} onClick={saveUnit}>
                          {saving ? t("Speichert…") : unitForm.id ? t("Speichern") : t("Anlegen")}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setUnitForm(null)}>{t("Abbrechen")}</Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {catUnits.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    {t("Noch keine Einheiten für {stufe}.", { stufe: t(categoryLabel[activeCat]) })}
                  </p>
                ) : (
                  <Card className="gap-0 py-0">
                    <ul className="divide-y">
                      {catUnits.map((unit) => {
                        const isOpen = expanded.has(unit.id);
                        return (
                          <li key={unit.id} className="min-w-0">
                            <div className="flex items-start gap-1 pr-2">
                              <button type="button" onClick={() => toggleExpand(unit.id)} aria-expanded={isOpen} className="flex min-h-11 min-w-0 flex-1 flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted">
                                <span className="flex w-full items-start justify-between gap-2">
                                  <span className="flex min-w-0 items-start gap-1.5">
                                    {isOpen ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0" />}
                                    <span className="text-sm font-medium break-words [overflow-wrap:anywhere]">{unit.title}</span>
                                  </span>
                                  <Badge variant={categoryVariant[unit.category]} className="shrink-0">{t(categoryLabel[unit.category])}</Badge>
                                </span>
                                <span className="flex items-center gap-1 pl-5.5 text-xs text-muted-foreground">
                                  <Clock className="size-3" />
                                  {unit.items.length === 1 ? t("1 Übung · {minuten} Min.", { minuten: unit.totalMinutes }) : t("{anzahl} Übungen · {minuten} Min.", { anzahl: unit.items.length, minuten: unit.totalMinutes })}
                                </span>
                              </button>
                              <AktionenMenue
                                label={t("Aktionen für {name}", { name: unit.title })}
                                className="mt-1 coarse:size-11"
                                aktionen={[
                                  {
                                    label: t("Bearbeiten"),
                                    icon: Pencil,
                                    onSelect: () => { setActiveCat(unit.category); setUnitForm({ id: unit.id, category: unit.category, title: unit.title, description: unit.description ?? "", exerciseIds: unit.items.map((i) => i.exerciseId) }); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); },
                                  },
                                  { label: t("Duplizieren"), icon: Copy, onSelect: () => duplicateUnit(unit.id) },
                                  { label: t("Löschen"), icon: Trash2, onSelect: () => deleteUnit(unit.id, unit.title), destruktiv: true },
                                ]}
                              />
                            </div>
                            {isOpen && (
                              <div className="flex flex-col gap-3 px-4 pb-4">
                                {unit.description && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{unit.description}</p>}
                                <ol className="flex flex-col divide-y">
                                  {unit.items.map((item, idx) => (
                                    <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                                        <span className="text-sm font-medium [overflow-wrap:anywhere]">{idx + 1}. {item.exercise.title}</span>
                                        <span className="flex items-center gap-1.5">
                                          {item.exercise.focus && <Badge variant="secondary">{item.exercise.focus}</Badge>}
                                          {item.exercise.durationMinutes != null && <span className="text-xs text-muted-foreground">{t("{n} Min.", { n: item.exercise.durationMinutes })}</span>}
                                        </span>
                                      </div>
                                      {item.exercise.description && <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.exercise.description}</p>}
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </section>

              {/* Best-Practice-Katalog nachträglich ergänzen (dezent, am Ende). */}
              {(library.exercises.length > 0 || library.units.length > 0) && (
                <div>
                  <Button variant="ghost" size="sm" className="w-full text-primary-text sm:w-auto coarse:min-h-11" disabled={importing} onClick={importStarter} title={t("Fehlende Best-Practice-Inhalte ergänzen")}>
                    <Download className="size-4" />
                    {importing ? t("Übernehme…") : t("Best-Practice-Katalog ergänzen")}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
