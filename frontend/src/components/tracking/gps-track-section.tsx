"use client";

import { Zuklappbar } from "@/components/ui/zuklappbar";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { GpsPoint, GpsTrack, GpsTrackAngaben, GpsWalkPoint, GpsWalkRun } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SchalterZeile } from "@/components/ui/switch";
import { BlockLabel } from "@/components/ui/block-label";
import { FaehrtenKarte } from "@/components/tracking/faehrten-karte";
import { WalkRunRecorder } from "@/components/tracking/walk-run-recorder";
import { ablaufBeginn, kannNochAblaufen } from "@/lib/faehrte";
import { automatischePunkte } from "@/lib/geo";
import { markerListe } from "@/lib/gegenstaende";
import { MARKER_LABELS } from "@/lib/karte/spur-daten";
import { usePreferences } from "@/lib/preferences-context";
import { MODULE } from "@/lib/types";
import { WalkRunComment } from "@/components/tracking/walk-run-comment";
import { WalkRunEvaluation } from "@/components/tracking/walk-run-evaluation";
import { FaehrteTeilen } from "@/components/tracking/faehrte-teilen";
import { FaehrteSollIst } from "@/components/tracking/faehrte-soll-ist";
import { AblaufAusGpx, GpxSpeichern } from "@/components/tracking/gpx-aktionen";
import { TrailAngabenZeile, TrailErgebnisZeile } from "@/components/tracking/trail-angaben";
import { AblaufErgebnisSheet } from "@/components/tracking/ablauf-ergebnis-sheet";
import { AblaufGegenstaende, GegenstandsMaterial } from "@/components/tracking/gegenstaende";
import { istMantrailing } from "@/lib/mantrailing";
import { spurArt } from "@/lib/spurart";
import { VERFAHREN_FAEHRTENSCHUH } from "@/lib/schweiss";
import { SchweissAngabenZeile, SchweissStueckZeile } from "@/components/tracking/schweiss-angaben";
import { ChevronDown, CloudSun, Pencil, Route, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useWetterNachladen } from "@/lib/use-wetter-nachladen";
import { faehrteWetterOffen, stehzeitWetterOffen } from "@/lib/wetter-nachladen";
import { formatDelta, formatTemperature, stehzeitWetterText, weatherIcon, weatherLabel } from "@/lib/weather";
import { WindRichtung } from "@/components/tracking/wind-richtung";
import { zeigtWindrichtung } from "@/lib/wind";
import { useSchritte } from "@/lib/use-schritte";
import { cn } from "@/lib/utils";

import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
// Für Zeitangaben in der Fährten-Übersicht: nur automatische Trackpunkte,
// nicht die manuell gesetzten Marker (die tragen ggf. einen späteren
// Zeitstempel und würden die Legezeit verzerren).
function trackTimes(points: GpsPoint[]): { start: Date; end: Date; durationMs: number } | null {
  const auto = automatischePunkte(points);
  if (auto.length < 2) return null;
  const start = new Date(auto[0].timestamp);
  const end = new Date(auto[auto.length - 1].timestamp);
  return { start, end, durationMs: end.getTime() - start.getTime() };
}

function walkRunDurationMs(run: { points: { timestamp: string }[] }): number | null {
  if (run.points.length < 2) return null;
  return new Date(run.points[run.points.length - 1].timestamp).getTime() - new Date(run.points[0].timestamp).getTime();
}

function formatTime(d: Date, ort: string): string {
  return d.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" });
}

function formatDate(d: Date, ort: string): string {
  return d.toLocaleDateString(ort, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")} min`;
}

/**
 * Zeigt die Fährten eines Trainings (Karte, Metadaten, Ablauf-Versuche).
 * Das AUFNEHMEN neuer Fährten passiert bewusst NICHT mehr hier, sondern
 * ausschließlich über den "Fährte legen"-Recorder oberhalb des
 * Tagebuchs (FahrteRecorder) - die aufgenommene Fährte erscheint dann als
 * Bestandteil des jeweiligen Trainingstags (siehe SessionHistory).
 *
 * Das Ablaufen hängt an der Fährte, nicht am Kalendertag: Es gibt es
 * bis 24 Stunden nach dem Ende des Legens (siehe kannNochAblaufen) - abends
 * gelegt und nach Mitternacht gesucht ist der Normalfall. Danach ergibt ein
 * Ablauf kein vergleichbares Fährtenalter mehr. Und nur einmal: Nach dem
 * ersten Ablauf ist die Spur überlaufen (der Server lehnt einen zweiten ab). Kommentare zu Ablauf-Versuchen
 * bleiben immer bearbeitbar (nachträgliche Notiz, keine Aufzeichnung).
 */
export function GpsTrackSection({
  trainingSessionIds,
  darfLoeschen = true,
  hundeName,
  onChanged,
}: {
  /**
   * Alle Einheiten des Trainingstags mit Fährte. Seit 2026-09-10 hängt jede
   * Aufnahme an die Einheit des Tages - ältere Tage können aber noch je
   * Fährte eine eigene Einheit haben. Die Fährten eines Tages stehen trotzdem
   * in EINEM Block: Mehrere Fährten pro Übungsstunde sind der Normalfall.
   */
  trainingSessionIds: string[];
  /** Löschen nur für Besitzer:innen - der Server prüft das ohnehin. Ohne Angabe wie bisher erlaubt. */
  darfLoeschen?: boolean;
  /** Für das Bild zum Teilen - ohne Namen gibt es keinen Schalter "Hundename zeigen". */
  hundeName?: string;
  /**
   * Nach einem neu gespeicherten Ablauf: Die Seite kennt Auswertungen, die
   * sich dadurch ändern (Fährten-Trend am Hund) und lädt sie neu.
   */
  onChanged?: () => Promise<void>;
}) {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const ort = ortsformat(useSprache());
  const schritte = useSchritte();
  const [tracks, setTracks] = useState<GpsTrack[] | null>(null);
  // Das Ergebnis eines Trail-Laufs nachtragen oder ändern (z. B. nach einer Suche ohne Netz):
  // dasselbe Fenster wie direkt nach dem Suchen.
  const [ergebnisFuer, setErgebnisFuer] = useState<{ track: GpsTrack; run: GpsWalkRun } | null>(null);
  const { moduleEnabled } = usePreferences();
  // Live-Punkte des gerade laufenden Ablauf-Versuchs, pro Track-Id. Die
  // Karte des jeweiligen Tracks zeigt diese Punkte zusätzlich zur Legung -
  // so entsteht die neue Linie in der SELBEN Karte, statt in einer zweiten.
  const [liveWalkPoints, setLiveWalkPoints] = useState<Record<string, GpsWalkPoint[]>>({});
  // Die Fährte, deren Ablauf gerade läuft: Ihr Recorder bleibt stehen, auch wenn die Ablauffrist unterwegs
  // endet - sonst bräche die Aufzeichnung mitten in der Suche ab. Der Server misst die Frist am Beginn.
  const [ablaufLaeuft, setAblaufLaeuft] = useState<string | null>(null);

  // EINE stabile Funktion für alle Tracks (trackId als Parameter statt
  // curried) - eine curried Variante `handleLivePoints(track.id)` erzeugte pro
  // Render eine neue Funktion, wodurch der onLivePointsChange-Effect im
  // WalkRunRecorder bei jedem Render feuerte und einen Endlos-Update-Loop
  // ("Maximum update depth exceeded") auslöste, der den Router blockierte.
  // Der Gleichheits-Guard verhindert zusätzlich einen State-Update, wenn sich
  // die Referenz nicht geändert hat (Idle-Fall meldet die stabile Leerliste).
  const handleLivePoints = useCallback((trackId: string, points: GpsWalkPoint[]) => {
    setLiveWalkPoints((prev) => (prev[trackId] === points ? prev : { ...prev, [trackId]: points }));
  }, []);

  const einheitenSchluessel = trainingSessionIds.join(",");

  async function loadTracks() {
    try {
      const listen = await Promise.all(
        einheitenSchluessel
          .split(",")
          .filter(Boolean)
          .map((id) => api.get<GpsTrack[]>(`/api/gps-tracks?trainingSessionId=${id}`)),
      );
      // In Legereihenfolge: "Fährte 1" ist die zuerst gelegte, auch wenn die
      // Fährten eines Tages aus verschiedenen Einheiten stammen.
      const gelegtUm = (track: GpsTrack) => track.points[0]?.timestamp ?? "";
      setTracks(listen.flat().sort((a, b) => gelegtUm(a).localeCompare(gelegtUm(b))));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Fährten konnten nicht geladen werden."));
    }
  }

  // Der Server antwortet nach einem Schalter nur mit den geänderten Angaben (ohne Punkte und Abläufe):
  // Sie kommen über die geladene Fährte, statt alle Spuren des Trainings neu zu holen.
  function angabenUebernehmen(angaben: GpsTrackAngaben) {
    setTracks((alt) => alt?.map((track) => (track.id === angaben.id ? { ...track, ...angaben } : track)) ?? alt);
  }

  // Eine Übungsfährte aus der Entwicklung des Hundes nehmen oder wieder hineinnehmen. Die Seite kennt
  // Auswertungen, die sich dadurch ändern (Fährten-Trend), und lädt sie neu.
  async function entwicklungUmschalten(trackId: string, ausDerEntwicklung: boolean) {
    try {
      angabenUebernehmen(await api.put<GpsTrackAngaben>(`/api/gps-tracks/${trackId}/stats`, { excludeFromStats: ausDerEntwicklung }));
      await onChanged?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Einstellung konnte nicht gespeichert werden."));
    }
  }

  // "Verdeckt absuchen" einer Fährte ein- oder ausschalten (der Server erlaubt es nur, solange sie noch nicht
  // abgelaufen wurde).
  async function verdecktUmschalten(trackId: string, verdeckt: boolean) {
    try {
      angabenUebernehmen(await api.put<GpsTrackAngaben>(`/api/gps-tracks/${trackId}/verdeckt`, { verdeckt }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Einstellung konnte nicht gespeichert werden."));
    }
  }

  // Prüfungsstufe der Fährte setzen oder entfernen (Soll/Ist, Paket F5).
  async function stufeSetzen(trackId: string, pruefungsstufe: string | null) {
    try {
      angabenUebernehmen(await api.put<GpsTrackAngaben>(`/api/gps-tracks/${trackId}/pruefungsstufe`, { pruefungsstufe }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Die Einstellung konnte nicht gespeichert werden."));
    }
  }

  useEffect(() => {
    // Initialer Datenabruf bei Mount (externe Quelle: REST API).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadTracks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [einheitenSchluessel]);

  // Frisch gespeichert und das Wetter fehlt noch: einmal nachladen, der Server
  // trägt es nach dem Speichern im Hintergrund nach. Im Schlüssel steht auch,
  // WELCHES Wetter fehlt: Kommt erst das vom Legen und dann das vom Suchen, ist
  // das ein neuer Anlass.
  useWetterNachladen(
    tracks
      ?.filter((track) => faehrteWetterOffen(track) || stehzeitWetterOffen(track))
      .map((track) => `${track.id}:${track.laidTemperatureC == null ? "legen" : "suchen"}`)
      .join(",") || null,
    loadTracks,
  );

  // Ohne Fährte nichts anzeigen: aufgenommen wird hier nicht mehr (siehe
  // Klassenkommentar), ein leerer Block hätte also keinen Zweck.
  if (tracks === null || tracks.length === 0) {
    return null;
  }

  // Löschen fragt nach; der Server prüft das Recht ohnehin.
  async function trackLoeschen(track: GpsTrack) {
    const art = spurArt(track);
    const frage = art === "trail" ? t("Trail wirklich löschen?") : art === "schweiss" ? t("Schweißfährte wirklich löschen?") : t("Fährte wirklich löschen?");
    if (!(await rueckfrage({ titel: frage, bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/gps-tracks/${track.id}`);
      toast.success(art === "trail" ? t("Trail gelöscht.") : art === "schweiss" ? t("Schweißfährte gelöscht.") : t("Fährte gelöscht."));
      await loadTracks();
      await onChanged?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Löschen fehlgeschlagen."));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <BlockLabel icon={Route}>
        {tracks.every((track) => spurArt(track) === "trail")
          ? t("Trail")
          : tracks.every((track) => spurArt(track) === "schweiss")
            ? t("Schweißfährte")
            : t("Fährte")}
      </BlockLabel>

      {/* Mehrere Fährten: durch eine Linie getrennt und nummeriert, damit
          Karte, Wetter und Abläufe erkennbar zur jeweils eigenen Fährte
          gehören. */}
      <div className="flex flex-col gap-4 [&>*+*]:border-t [&>*+*]:border-surface-border [&>*+*]:pt-4">
        {tracks.map((track, index) => {
          const times = trackTimes(track.points);
          // Verdeckt absuchen: nur einstellbar, solange noch kein Ablauf existiert (der Server prüft es
          // ebenso); danach bleibt es als Angabe stehen.
          const verdecktEinstellbar = darfLoeschen && track.walkRuns.length === 0;
          const art = spurArt(track);
          return (
            <div key={track.id} className="flex flex-col gap-2">
              {tracks.length > 1 && (
                <h5 className="text-sm font-semibold">
                  {art === "trail"
                    ? t("Trail {nummer}", { nummer: index + 1 })
                    : art === "schweiss"
                      ? t("Schweißfährte {nummer}", { nummer: index + 1 })
                      : t("Fährte {nummer}", { nummer: index + 1 })}
                </h5>
              )}
              {/* Die Karte zuerst: Sie ist, wofür man den Block aufschlägt. Der
                  Recorder meldet seine Live-Punkte über handleLivePoints an sie -
                  die Reihenfolge im Block spielt dafür keine Rolle. */}
              <FaehrtenKarte track={track} liveWalkRunPoints={liveWalkPoints[track.id]} />
              <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                {times && (
                  // Auch die Endzeit zeigen, nicht nur den Beginn: Fürs
                  // Fährtenalter zählt, wann das Legen ENDET - ab da altert
                  // der letzte Abschnitt. Bei einer Legezeit von zwanzig
                  // Minuten ist der Unterschied erheblich, und das Alter ist
                  // die wichtigste Größe für die Schwierigkeit.
                  <span title={`${formatDate(times.start, ort)} ${formatTime(times.start, ort)}–${formatTime(times.end, ort)}`}>
                    <span className="font-medium text-foreground">
                      {t("Gelegt {von}–{bis}", { von: formatTime(times.start, ort), bis: formatTime(times.end, ort) })}
                    </span>{" "}
                    · {t("Dauer {dauer}", { dauer: formatDuration(times.durationMs) })}
                  </span>
                )}
                {track.lengthMeters && (
                  // Bei der Fährte dahinter die Länge in Schritten - Trail und Schweißfährte rechnen in Metern.
                  <span>
                    {Math.round(track.lengthMeters)} m
                    {art === "faehrte" && schritte(track.lengthMeters) ? ` ${schritte(track.lengthMeters)}` : ""}
                  </span>
                )}
                {/* Gespeichert ist der deutsche Begriff, angezeigt wird er in
                    der eingestellten Sprache. Frei getippte Untergründe älterer
                    Fährten kennt die Übersetzung nicht - die bleiben, wie sie sind. */}
                {track.surface && <span>{track.surface.split(", ").map((teil) => t(teil)).join(", ")}</span>}
                {track.groundCondition && <span>{track.groundCondition.split(", ").map((teil) => t(teil)).join(", ")}</span>}
                {track.comment && <span>{track.comment}</span>}
                {track.excludeFromStats && <Badge variant="outline">{t("nicht in der Entwicklung")}</Badge>}
                {/* Nur Fährte. Auch solange es noch einstellbar ist: Der Schalter steht
                    zugeklappt unter "Einstellungen", man sähe sonst nicht, dass es an ist. */}
                {art === "faehrte" && track.doubleBlind === true && (
                  <Badge variant="outline">{t("Verdeckt absuchen")}</Badge>
                )}
                {art === "schweiss" && track.doubleBlind === true && <Badge variant="outline">{t("Wie auf der Prüfung")}</Badge>}
              </div>
              {art === "trail" && <TrailAngabenZeile track={track} />}
              {art === "schweiss" && <SchweissAngabenZeile track={track} />}
              <TrackWeather track={track} onLoaded={loadTracks} />
              {art === "faehrte" && (
                <FaehrteSollIst track={track} darfAendern={darfLoeschen} onStufe={(id) => void stufeSetzen(track.id, id)} />
              )}
              <div className="flex flex-wrap items-center gap-2">
                {/* Der Einstieg ins Aufzeichnen hängt am Modul, die Anzeige
                    der Fährte selbst nicht: Wer die Aufzeichnung abschaltet,
                    soll seine bereits gelaufenen Fährten weiter ansehen,
                    auswerten und löschen können. */}
                {moduleEnabled(MODULE.faehrte) && track.walkRuns.length === 0 && (kannNochAblaufen(track) || ablaufLaeuft === track.id) && (
                  <WalkRunRecorder
                    trackId={track.id}
                    onSaved={async () => {
                      await loadTracks();
                      await onChanged?.();
                    }}
                    onLivePointsChange={handleLivePoints}
                    onAufzeichnung={(laeuft) => setAblaufLaeuft((id) => (laeuft ? track.id : id === track.id ? null : id))}
                    laidTrackPoints={track.points}
                    track={track}
                  />
                )}
                {moduleEnabled(MODULE.faehrte) && (
                  <AblaufAusGpx
                    track={track}
                    onSaved={async () => {
                      await loadTracks();
                      await onChanged?.();
                    }}
                  />
                )}
                <FaehrteTeilen track={track} hundeName={hundeName} />
                <GpxSpeichern track={track} />
              </div>
              {track.walkRuns.length > 0 && (
                <ul className="flex flex-col divide-y divide-surface-border text-xs text-muted-foreground">
                  {track.walkRuns.map((run, i) => {
                    const durMs = walkRunDurationMs(run);
                    const started = ablaufBeginn(run);
                    return (
                      <li key={run.id} className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                        <span>
                          <span className="font-medium text-foreground">{t("Ablauf {nummer}", { nummer: i + 1 })}</span>:{" "}
                          {t("gestartet {zeit}", { zeit: formatTime(started, ort) })}
                          {durMs !== null && ` · ${t("abgelaufen in {dauer}", { dauer: formatDuration(durMs) })}`}
                          {run.lengthMeters !== null && ` · ${Math.round(run.lengthMeters)} m`}
                        </span>
                        <WalkRunEvaluation run={run} art={track} />
                        {/* Ohne darfAendern: Die Ergebnisse je Gegenstand folgen dem Ablauf-Kommentar
                            (Server: HasSessionAccess), nicht dem Löschrecht. */}
                        {(art === "faehrte" || art === "schweiss") && (
                          <AblaufGegenstaende
                            trackId={track.id}
                            punkte={track.points}
                            run={run}
                            schweiss={art === "schweiss"}
                            tropfbett={track.verfahren === VERFAHREN_FAEHRTENSCHUH}
                            onSaved={async () => {
                              await loadTracks();
                              await onChanged?.();
                            }}
                          />
                        )}
                        {(art === "trail" || art === "schweiss") && (
                          <span className="flex flex-wrap items-center gap-1.5">
                            {art === "trail" ? <TrailErgebnisZeile negativ={track.negativeTrail === true} run={run} /> : <SchweissStueckZeile run={run} />}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-xs coarse:min-h-11"
                              onClick={() => setErgebnisFuer({ track, run })}
                            >
                              <Pencil className="size-3" />
                              {run.personFound == null ? t("Ergebnis eintragen") : t("Ergebnis ändern")}
                            </Button>
                          </span>
                        )}
                        <WalkRunComment trackId={track.id} run={run} onSaved={loadTracks} />
                      </li>
                    );
                  })}
                </ul>
              )}
              {/* Nur Fährte: Gegenstände und die Entwicklung gibt es beim Mantrailing nicht. Ändern darf, wer
                  auch löschen darf (beides: die Fährte bearbeiten, siehe darfLoeschen). */}
              {art === "faehrte" && (
                <GegenstandsMaterial trackId={track.id} punkte={track.points} darfAendern={darfLoeschen} onGeaendert={loadTracks} />
              )}
              {darfLoeschen && (
                <FaehrteEinstellungen
                  track={track}
                  verdecktEinstellbar={verdecktEinstellbar}
                  onVerdeckt={(an) => void verdecktUmschalten(track.id, an)}
                  onEntwicklung={(an) => void entwicklungUmschalten(track.id, an)}
                  onLoeschen={() => void trackLoeschen(track)}
                  onMarkerGeloescht={async () => {
                    await loadTracks();
                    await onChanged?.();
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      {ergebnisFuer && (
        <AblaufErgebnisSheet
          key={ergebnisFuer.run.id}
          trackId={ergebnisFuer.track.id}
          run={ergebnisFuer.run}
          laidTrackPoints={ergebnisFuer.track.points}
          track={ergebnisFuer.track}
          onClose={() => {
            setErgebnisFuer(null);
            void loadTracks();
          }}
        />
      )}
    </div>
  );
}

/**
 * Die seltenen Handgriffe an einer Fährte, hinter einem Knopf zugeklappt:
 * Schalter und Löschen sollen nicht neben Karte und Auswertung stehen.
 * Der Aufrufer zeigt den Bereich nur, wenn er etwas enthält (darfLoeschen).
 */
function FaehrteEinstellungen({
  track,
  verdecktEinstellbar,
  onVerdeckt,
  onEntwicklung,
  onLoeschen,
  onMarkerGeloescht,
}: {
  track: GpsTrack;
  verdecktEinstellbar: boolean;
  onVerdeckt: (an: boolean) => void;
  onEntwicklung: (an: boolean) => void;
  onLoeschen: () => void;
  onMarkerGeloescht: () => Promise<void>;
}) {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const ort = ortsformat(useSprache());
  const [offen, setOffen] = useState(false);
  const trail = istMantrailing(track);
  const art = spurArt(track);
  const marker = markerListe(track.points);

  function markerName(m: (typeof marker)[number]): string {
    // Beim Fährtenschuh heißt der Verweiserpunkt Tropfbett (wie beim Legen).
    const art = m.art === 5 && track.verfahren === VERFAHREN_FAEHRTENSCHUH ? t("Tropfbett") : t(MARKER_LABELS[m.art]);
    const name = m.art === 0
      ? t("Gegenstand {nr}", { nr: m.nummer ?? 0 })
      : m.nummer == null ? art : `${art} ${m.nummer}`;
    return m.label ? `${name} · ${m.label}` : name;
  }

  async function markerLoeschen(m: (typeof marker)[number]) {
    const name = markerName(m);
    const text = [
      trail
        ? t("{name} wird aus dem Trail entfernt.", { name })
        : art === "schweiss"
          ? t("{name} wird aus der Schweißfährte entfernt.", { name })
          : t("{name} wird aus der Fährte entfernt.", { name }),
      track.walkRuns.length > 0 ? t("Der Ablauf wird neu ausgewertet.") : null,
    ].filter(Boolean).join(" ");
    if (!(await rueckfrage({ titel: t("Marker löschen?"), text, bestaetigen: t("Löschen"), gefaehrlich: true }))) return;
    try {
      await api.delete(`/api/gps-tracks/${track.id}/markers/${m.id}`);
      toast.success(t("Marker gelöscht."));
      await onMarkerGeloescht();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Löschen fehlgeschlagen."));
    }
  }

  return (
    <div className="flex flex-col">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="self-start text-muted-foreground"
        aria-expanded={offen}
        onClick={() => setOffen((o) => !o)}
      >
        {trail ? t("Einstellungen des Trails") : art === "schweiss" ? t("Einstellungen der Schweißfährte") : t("Einstellungen der Fährte")}
        <ChevronDown className={cn("size-3.5 transition-transform", offen && "rotate-180")} />
      </Button>
      <Zuklappbar offen={offen} className="flex flex-col gap-2">
          {(art === "faehrte" || (art === "schweiss" && verdecktEinstellbar)) && (
            <div className="divide-y divide-surface-border overflow-hidden rounded-md bg-surface">
              {verdecktEinstellbar && (
                <SchalterZeile
                  an={track.doubleBlind === true}
                  titel={art === "schweiss" ? t("Wie auf der Prüfung") : t("Verdeckt absuchen")}
                  beschreibung={
                    art === "schweiss"
                      ? t("Verlauf ausgeblendet; den Anschuss suchst du selbst in einer Fläche von 30 × 30 m.")
                      : t("Verlauf ausgeblendet, kein Vibrieren – für Prüfungssimulationen.")
                  }
                  onChange={onVerdeckt}
                />
              )}
              {art === "faehrte" && (
                <SchalterZeile
                  an={track.excludeFromStats === true}
                  titel={t("Nicht in die Entwicklung zählen")}
                  beschreibung={t("Für bewusst schwere Übungsfährten – die Fährte bleibt erhalten.")}
                  onChange={onEntwicklung}
                />
              )}
            </div>
          )}
          {marker.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t("Marker")}</span>
              <ul className="flex flex-col">
                {marker.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-sm">
                      {markerName(m)}
                      <span className="text-muted-foreground"> · {formatTime(new Date(m.zeit), ort)}</span>
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-destructive hover:text-destructive coarse:size-11"
                      aria-label={t("{name} löschen", { name: markerName(m) })}
                      onClick={() => void markerLoeschen(m)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="self-start text-destructive hover:text-destructive"
            onClick={onLoeschen}
          >
            <Trash2 className="size-4" />
            {trail ? t("Trail löschen") : art === "schweiss" ? t("Schweißfährte löschen") : t("Fährte löschen")}
          </Button>
      </Zuklappbar>
    </div>
  );
}

/**
 * Wetter zur Fährte: Temperatur beim LEGEN und beim SUCHEN plus die Änderung
 * dazwischen - fachlich der entscheidende Wert, weil er maßgeblich bestimmt,
 * wie sich die Geruchsspur hält.
 *
 * Für Fährten, die vor der Wetter-Anbindung aufgezeichnet wurden, lässt sich
 * das Wetter nachträglich holen: Ort und beide Zeitpunkte stecken bereits in
 * den Punkten, es muss also nichts eingetippt werden.
 */
function TrackWeather({ track, onLoaded }: { track: GpsTrack; onLoaded: () => Promise<void> }) {
  const t = useT();
  const sprache = useSprache();
  const [loading, setLoading] = useState(false);

  async function fetchWeather() {
    setLoading(true);
    try {
      await api.post(`/api/gps-tracks/${track.id}/weather`);
      await onLoaded();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Wetter konnte nicht geladen werden."));
    } finally {
      setLoading(false);
    }
  }

  const wetter = weatherLabel(track.laidWeatherCode);
  const stehzeit = stehzeitWetterText(t, sprache, istMantrailing(track), track.standRegenMm, track.standTempMinC, track.standTempMaxC, !track.kind);

  // Lose Prüfung (== null): ältere Backend-Stände/Cache kennen die Felder nicht.
  if (track.laidTemperatureC == null) {
    return (
      <Button size="sm" variant="ghost" className="h-6 self-start px-2 text-xs" disabled={loading} onClick={fetchWeather}>
        <CloudSun className="size-3" />
        {loading ? t("Lädt Wetter…") : t("Wetter laden")}
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">
        {weatherIcon(track.laidWeatherCode)} {t("Legen {temperatur}", { temperatur: formatTemperature(track.laidTemperatureC, sprache) ?? "" })}
      </span>
      {track.searchTemperatureC != null && (
        <span>{t("Suchen {temperatur}", { temperatur: formatTemperature(track.searchTemperatureC, sprache) ?? "" })}</span>
      )}
      {track.temperatureDeltaC != null && (
        <span className="font-medium text-primary-text">{formatDelta(track.temperatureDeltaC, sprache)}</span>
      )}
      {wetter && <span>{t(wetter)}</span>}
      {track.laidRelativeHumidity != null && <span>{t("{n} % rF", { n: track.laidRelativeHumidity })}</span>}
      {track.laidWindSpeedKmh != null && <span>{t("{n} km/h Wind", { n: Math.round(track.laidWindSpeedKmh) })}</span>}
      {/* Die Richtung nur mit Wind (auf km/h gerundet über 0) und nur, wo sie bekannt ist - ältere Fährten haben keine. */}
      {zeigtWindrichtung(track.laidWindDirectionDeg, track.laidWindSpeedKmh) && <WindRichtung grad={track.laidWindDirectionDeg} />}
      {zeigtWindrichtung(track.searchWindDirectionDeg, track.searchWindSpeedKmh) && (
        <WindRichtung grad={track.searchWindDirectionDeg} beimSuchen />
      )}
      {stehzeit ? (
        <span className="basis-full">{stehzeit}</span>
      ) : (
        stehzeitWetterOffen(track) && (
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" disabled={loading} onClick={fetchWeather}>
            <CloudSun className="size-3" />
            {loading ? t("Lädt Wetter…") : t("Wetter laden")}
          </Button>
        )
      )}
    </div>
  );
}
