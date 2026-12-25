"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { kurzeHaptik } from "@/lib/haptik";
import { meldeGespeichert } from "@/lib/installations-moment";
import type { Goal, GpsMarkerType, GpsPoint, GpsTrack } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Bed, Check, Cookie, Droplet, MapPin, MapPinned, MapPinPlus, Package, Undo2, Waypoints, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { usePreferences } from "@/lib/preferences-context";
import {
  FAEHRTE_LEITFAEDEN,
  leitfadenFortschritt,
  leitfadenGemerkt,
  leitfadenMerken,
  leitfadenNachId,
  leitfadenZeile,
  vorgabeLeitfaden,
} from "@/lib/faehrte-leitfaden";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  faehrtenSchluessel,
  sicherungAnzeigen,
  sicherungLesen,
  sicherungLoeschen,
  sicherungSchreiben,
  sicherungSpeichern,
  markerEntfernen,
  type FaehrtenSicherung,
} from "@/lib/aufzeichnung-sicherung";
import { BODENZUSTAENDE, SCHWEISS_UNTERGRUENDE, TRAIL_UNTERGRUENDE, UNTERGRUENDE, untergrundUmschalten } from "@/lib/untergrund";
import { automatischePunkte, estimateLengthMeters, markerPunkte, PUNKT_AUTOMATISCH, PUNKT_MARKER } from "@/lib/geo";
import { EINSTIEG, type FaehrtenVorlage } from "@/lib/faehrten-form";
import { wirksameSchrittlaenge } from "@/lib/schritte";
import { ABLAUF_FRIST_STUNDEN_SCHWEISS, ABLAUF_FRIST_STUNDEN_TRAIL } from "@/lib/faehrte";
import type { SpurArtName } from "@/lib/spurart";
import {
  LEERE_SCHWEISS_ANGABEN,
  schweissFortschritt,
  schweissLeitfadenGemerkt,
  schweissLeitfadenMerken,
  schweissLeitfadenNachId,
  schweissMlAusText,
  VERFAHREN_FAEHRTENSCHUH,
  vorgabeSchweissLeitfaden,
  type SchweissAngabenVorLegen,
} from "@/lib/schweiss";
import { SchweissLegenFormular } from "@/components/tracking/schweiss-angaben";
import { LEERE_TRAIL_ANGABEN, type TrailAngabenVorLegen } from "@/lib/mantrailing";
import { TrailLegenFormular } from "@/components/tracking/trail-angaben";
import { cn } from "@/lib/utils";
import { useGpsRecorder } from "@/lib/use-gps-recorder";
import { medienMarkerAn, setzeMedienMarker, useMedienMarker } from "@/lib/use-medien-marker";
import { GENAUIGKEIT_KLASSE } from "@/components/tracking/genauigkeit-klasse";
import { genauigkeitsStufe, GPS_PROFIL_LEGEN } from "@/lib/gps-profil";
import { FaehrtenformKarte, FaehrtenformPlatzieren } from "@/components/tracking/faehrtenform";
import { TrackMap } from "@/components/tracking/track-map";
import { AufzeichnungVollbild } from "@/components/tracking/aufzeichnung-vollbild";
import { WalkRunRecorder } from "@/components/tracking/walk-run-recorder";
import { GegenstandsMaterial } from "@/components/tracking/gegenstaende";
import { speicherErgebnisMelden, UnterbrocheneAufzeichnungKarte } from "@/components/tracking/unterbrochene-aufzeichnung";

import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useT } from "@/lib/i18n";
import { uebersetzbar } from "@/lib/i18n/sprachen";
function toAutomaticPoint(position: GeolocationPosition): GpsPoint {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    timestamp: new Date(position.timestamp).toISOString(),
    accuracy: position.coords.accuracy,
    pointType: PUNKT_AUTOMATISCH,
    label: null,
    markerType: 0,
  };
}

// Auswahl beim Markieren: entscheidet, wie ein Halt an dieser Stelle später
// gewertet wird (Gegenstand = Verweisen erwünscht, Leckerlipot/Verleitung =
// erklärt und neutral) - siehe GpsTrackEvaluator im Backend.
type MarkerWahl = { value: GpsMarkerType; label: string; icon: LucideIcon };

const MARKER_TYPES: readonly MarkerWahl[] = [
  { value: 0, label: uebersetzbar("Gegenstand"), icon: Package },
  { value: 1, label: uebersetzbar("Leckerlipot"), icon: Cookie },
  { value: 2, label: uebersetzbar("Verleitung"), icon: Waypoints },
  { value: 3, label: uebersetzbar("Sonstiges"), icon: MapPinPlus },
];

// Beim Mantrailing gibt es keine Gegenstände, Leckerlipots und Verleitungen: Es bleibt ein
// allgemeiner Marker (z. B. für einen Richtungswechsel). Er zählt wie "Sonstiges" und wirkt
// weder auf Gegenstände noch auf erklärte Halte.
const TRAIL_MARKER: readonly MarkerWahl[] = [{ value: 3, label: uebersetzbar("Marker"), icon: MapPinPlus }];

// Schweißfährte: Wundbett und Verweiserpunkt (beim Fährtenschuh "Tropfbett") - ein Halt dort wertet der
// Server als Verweisen. Gegenstände gibt es nicht.
const SCHWEISS_MARKER: readonly MarkerWahl[] = [
  { value: 4, label: uebersetzbar("Wundbett"), icon: Bed },
  { value: 5, label: uebersetzbar("Verweiserpunkt"), icon: Droplet },
  { value: 3, label: uebersetzbar("Sonstiges"), icon: MapPinPlus },
];
const TROPFBETT_MARKER: MarkerWahl = { value: 5, label: uebersetzbar("Tropfbett"), icon: Droplet };

// So lange nach dem Setzen eines Markers bietet die Aufzeichnung "Zurücknehmen" an. Länger wäre der
// Knopf im Weg, kürzer erwischte er den Fehlgriff nicht: Zwischen Tippen und Merken liegen ein paar Sekunden.
const ZURUECKNEHMEN_MS = 10_000;

const KEIN_LEITFADEN = "keiner";

/**
 * Direkter Einstiegspunkt für die GPS-Fährtenaufzeichnung, ohne vorher ein
 * vollständiges Trainingstagebuch-Training mit bewerteten Übungen anlegen
 * zu müssen. Gespeichert wird mit EINER Anfrage (Hund, Datum, Fährte); der
 * Server hängt die Fährte an die Einheit des Tages - siehe stopRecording.
 */
export function FahrteRecorder({
  dogId,
  onSaved,
  onAufzeichnung,
  art = "faehrte",
}: {
  dogId: string;
  onSaved: () => Promise<void>;
  /**
   * Die Art der Spur: ein Trail (Mantrailing) oder eine Schweißfährte (Jagd) statt einer Fährte - andere
   * Begriffe und Angaben vor dem Legen, keine Gegenstände. Gilt für die Lebensdauer des Recorders - wer
   * wechselt, hängt ihn mit einem anderen key neu ein (siehe DogFaehrteSheet).
   */
  art?: SpurArtName;
  /**
   * Meldet, ob gerade aufgezeichnet wird. Der Recorder steht in einem Fenster
   * der Hundeseite, das sich währenddessen nicht schließen darf: Mit dem Fenster
   * ginge die laufende Aufzeichnung verloren.
   */
  onAufzeichnung?: (laeuft: boolean) => void;
}) {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const { isRecording, points, setPoints, currentAccuracy, start, stop, markPoint } = useGpsRecorder(
    toAutomaticPoint,
    // Die Fährte braucht höhere Präzision als ein Spaziergang (Begründung im Profil).
    GPS_PROFIL_LEGEN,
  );
  // Auch der Ablauf der eben gelegten Fährte (Karte "Fährte gespeichert") ist
  // eine Aufzeichnung, die das Fenster nicht überleben würde.
  const [ablaufLaeuft, setAblaufLaeuft] = useState(false);
  // Eine Form zum Nachlegen: erst auf der Karte platziert (Vollbild), dann liegt sie beim Legen unter der Spur.
  const [platziert, setPlatziert] = useState(false);
  const [vorlage, setVorlage] = useState<FaehrtenVorlage | null>(null);
  useEffect(() => {
    onAufzeichnung?.(isRecording || ablaufLaeuft || platziert);
  }, [isRecording, ablaufLaeuft, platziert, onAufzeichnung]);
  const [untergrund, setUntergrund] = useState<string[]>([]);
  const [bodenzustand, setBodenzustand] = useState<string[]>([]);
  // Der zuletzt gesetzte Marker, solange er sich zurücknehmen lässt (siehe ZURUECKNEHMEN_MS) - als Objekt,
  // damit genau er entfernt wird und nicht ein anderer Marker an derselben Stelle.
  const [zuruecknehmbar, setZuruecknehmbar] = useState<GpsPoint | null>(null);
  // Ob dies ein Trail ist: zunächst die Wahl des Aufrufers, beim Fortsetzen einer unterbrochenen
  // Aufzeichnung aber das, was sie war.
  const [trailModus, setTrailModus] = useState(art === "trail");
  const [schweissModus, setSchweissModus] = useState(art === "schweiss");
  const [trailAngaben, setTrailAngaben] = useState<TrailAngabenVorLegen>(LEERE_TRAIL_ANGABEN);
  // Schweißfährte: Verfahren, Wildart und Menge vor dem Legen (alles freiwillig).
  const [verfahrenWahl, setVerfahrenWahl] = useState<string | null>(null);
  const [wildart, setWildart] = useState<string | null>(null);
  const [mlText, setMlText] = useState("");
  // Leitfaden (Paket FL1): "undefined" = nicht gewählt, dann gilt die Vorgabe (aktives Ziel, sonst die
  // zuletzt gewählte Stufe dieses Hundes auf diesem Gerät); null = ausdrücklich keiner.
  const [leitfadenWahl, setLeitfadenWahl] = useState<string | null | undefined>(undefined);
  const [ziele, setZiele] = useState<Pick<Goal, "status" | "regulationName" | "targetDate">[]>([]);
  const [gemerkt, setGemerkt] = useState<string | null>(null);
  const { preferences } = usePreferences();
  useEffect(() => {
    if (art === "trail") return;
    // Gemerkte Stufe aus dem localStorage (externe Quelle), nur beim Mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGemerkt(art === "schweiss" ? schweissLeitfadenGemerkt(dogId) : leitfadenGemerkt(dogId));
    // Ohne Ziele fehlt nur die Vorbelegung.
    api.get<Goal[]>(`/api/goals?dogId=${dogId}`).then(setZiele, () => {});
  }, [dogId, art]);
  const leitfaden =
    trailModus || schweissModus
      ? null
      : leitfadenWahl !== undefined
        ? leitfadenNachId(leitfadenWahl)
        : vorgabeLeitfaden(ziele, gemerkt);
  const schweissLeitfaden = !schweissModus
    ? null
    : leitfadenWahl !== undefined
      ? schweissLeitfadenNachId(leitfadenWahl)
      : vorgabeSchweissLeitfaden(ziele, gemerkt);
  // Der Fährtenschuh-Leitfaden belegt das Verfahren vor, solange nichts anderes gewählt ist.
  const verfahren = verfahrenWahl ?? (schweissLeitfaden?.verfahren.length === 1 ? schweissLeitfaden.verfahren[0] : null);
  const mlWert = schweissMlAusText(mlText);
  const schweissAngaben = useMemo<SchweissAngabenVorLegen>(
    () => ({
      verfahren,
      wildart,
      schweissMl: mlWert ?? null,
      stehzeitStunden: schweissLeitfaden?.stehzeitStunden ?? null,
      leitfadenId: schweissLeitfaden?.id ?? null,
    }),
    [verfahren, wildart, mlWert, schweissLeitfaden],
  );
  const markerArten = trailModus
    ? TRAIL_MARKER
    : schweissModus
      ? verfahren === VERFAHREN_FAEHRTENSCHUH
        ? [SCHWEISS_MARKER[0], TROPFBETT_MARKER, SCHWEISS_MARKER[2]]
        : SCHWEISS_MARKER
      : MARKER_TYPES;
  const untergruende = trailModus ? TRAIL_UNTERGRUENDE : schweissModus ? SCHWEISS_UNTERGRUENDE : UNTERGRUENDE;
  const [isMarking, setIsMarking] = useState(false);
  const [medienMarker, setMedienMarker] = useState(medienMarkerAn);
  // Die eben gelegte Fährte: bietet direkt danach das Ablaufen an, statt dass
  // man sie im Tagebuch wieder heraussuchen muss. Offline gespeichert gibt es
  // noch keine Id - dann erinnert später die Startseite ("Zuletzt gelegt").
  const [gelegt, setGelegt] = useState<GpsTrack | null>(null);
  // Nach dem Speichern zeigt das Fenster nur die Ergebniskarte; das Startformular
  // erst auf ausdrücklichen Wunsch (sonst startete ein zweiter Tipp aus Versehen
  // eine zweite Aufzeichnung).
  const [weitere, setWeitere] = useState(false);
  const { user } = useAuth();
  const schluessel = faehrtenSchluessel(dogId);
  // Eine nicht beendete Aufzeichnung dieses Hundes (siehe
  // lib/aufzeichnung-sicherung.ts) - statt des Startknopfs angezeigt.
  const [unterbrochen, setUnterbrochen] = useState<FaehrtenSicherung | null>(null);
  const [speichert, setSpeichert] = useState(false);
  // Was die Sicherung über die Punkte hinaus braucht: die schon beim Start
  // vergebene Id der Fährte, Beginn und Seite. Bleibt beim Fortsetzen gleich.
  const laufendRef = useRef<{ trackId: string; begonnen: number; seite: string; pruefungsstufe?: string; vorlage?: FaehrtenVorlage } | null>(null);

  // Angemeldet beim Hinweis der App-Hülle: Was dieser Recorder zeigt, muss
  // der nicht noch einmal zeigen.
  useEffect(() => sicherungAnzeigen(schluessel), [schluessel]);

  useEffect(() => {
    // Während einer Aufzeichnung ist die Sicherung die laufende, keine
    // unterbrochene.
    if (!user || laufendRef.current) return;
    const gesichert = sicherungLesen(schluessel, user.userId);
    // Gesicherter Stand aus dem localStorage (externe Quelle), nur beim Mount.
    setUnterbrochen(gesichert?.art === "faehrte" ? gesichert : null);
  }, [schluessel, user]);

  useEffect(() => {
    if (!zuruecknehmbar) return;
    const timer = setTimeout(() => setZuruecknehmbar(null), ZURUECKNEHMEN_MS);
    return () => clearTimeout(timer);
  }, [zuruecknehmbar]);

  // Jeder neue Punkt, jeder Marker (auch ein zurückgenommener, der dann fehlt) und jede Änderung am
  // Untergrund geht sofort in die Sicherung.
  useEffect(() => {
    const laufend = laufendRef.current;
    if (!isRecording || !laufend || !user) return;
    sicherungSchreiben({
      art: "faehrte",
      userId: user.userId,
      dogId,
      untergrund,
      // Der Bodenzustand gehört zur Fährte; ein Trail kennt ihn nicht.
      ...(trailModus ? {} : { bodenzustand }),
      points,
      ...(trailModus ? { trail: trailAngaben } : {}),
      ...(schweissModus ? { schweiss: schweissAngaben } : {}),
      ...laufend,
    });
  }, [isRecording, points, untergrund, bodenzustand, user, dogId, trailModus, trailAngaben, schweissModus, schweissAngaben]);

  const markerZahl = points.filter((p) => p.pointType === PUNKT_MARKER).length;
  const medien = useMedienMarker(isRecording, {
    weiter: () => !isMarking && markObject(trailModus ? 3 : schweissModus ? 4 : 0),
    zurueck: trailModus ? undefined : () => !isMarking && markObject(schweissModus ? 5 : 1),
    titel: trailModus ? t("Trail legen") : schweissModus ? t("Schweißfährte legen") : t("Fährte legen"),
    zeile: t("{n} Marker", { n: markerZahl }),
  });

  function startRecording(form: FaehrtenVorlage | null = null) {
    if (schweissModus) schweissLeitfadenMerken(dogId, schweissLeitfaden?.id ?? null);
    else if (!trailModus) leitfadenMerken(dogId, leitfaden?.id ?? null);
    medien.starten();
    laufendRef.current = {
      trackId: crypto.randomUUID(),
      begonnen: Date.now(),
      seite: window.location.pathname,
      // Die Stufe des Leitfadens steht mit der Aufzeichnung fest und geht mit in die Sicherung (siehe laufend).
      ...(leitfaden ? { pruefungsstufe: leitfaden.id } : {}),
      ...(form ? { vorlage: form } : {}),
    };
    setVorlage(form);
    setPlatziert(false);
    setZuruecknehmbar(null);
    start();
  }

  function fortsetzen(gesichert: FaehrtenSicherung) {
    medien.starten();
    laufendRef.current = {
      trackId: gesichert.trackId,
      begonnen: gesichert.begonnen,
      seite: gesichert.seite,
      ...(gesichert.pruefungsstufe ? { pruefungsstufe: gesichert.pruefungsstufe } : {}),
      ...(gesichert.vorlage ? { vorlage: gesichert.vorlage } : {}),
    };
    setVorlage(gesichert.vorlage ?? null);
    setUntergrund(gesichert.untergrund);
    setBodenzustand(gesichert.bodenzustand ?? []);
    setZuruecknehmbar(null);
    setTrailModus(gesichert.trail != null);
    setTrailAngaben(gesichert.trail ?? LEERE_TRAIL_ANGABEN);
    setSchweissModus(gesichert.schweiss != null);
    const schweiss = gesichert.schweiss ?? LEERE_SCHWEISS_ANGABEN;
    setVerfahrenWahl(schweiss.verfahren);
    setWildart(schweiss.wildart);
    setMlText(schweiss.schweissMl != null ? String(schweiss.schweissMl) : "");
    setLeitfadenWahl(gesichert.schweiss ? schweiss.leitfadenId : leitfadenGemerkt(dogId));
    setUnterbrochen(null);
    start(gesichert.points);
  }

  /**
   * Setzt einen Marker der gewählten Art an der aktuellen Position.
   *
   * Der Typ kommt als Argument, nicht mehr aus einem Auswahlfeld: Vorher
   * waren es zwei Bedienschritte - Art im Aufklappmenü wählen, dann "Punkt
   * setzen" drücken. Draußen, im Stehen, mit Hund an der Leine ist das eine
   * Hand zu viel. Jetzt ist jeder Typ ein eigener Knopf, ein Tipp genügt.
   */
  function markObject(typ: GpsMarkerType) {
    setIsMarking(true);
    markPoint(
      (point) => {
        const marker: GpsPoint = { ...point, pointType: PUNKT_MARKER, label: null, markerType: typ };
        setPoints((prev) => [...prev, marker]);
        setZuruecknehmbar(marker);
        setIsMarking(false);
        kurzeHaptik();
        toast.success(
          trailModus
            ? t("Marker gesetzt.")
            : t("{art} markiert.", { art: t(markerArten.find((m) => m.value === typ)?.label ?? uebersetzbar("Marker")) }),
        );
      },
      () => setIsMarking(false),
    );
  }

  /**
   * Nimmt den zuletzt gesetzten Marker zurück, solange der Knopf da ist. Ältere Marker bleiben bewusst:
   * Der Knopf gilt dem Fehlgriff eben, kein Verlauf zum Zurückblättern. Aus der Sicherung verschwindet er
   * mit dem nächsten Schreiben der Punkte.
   */
  function markerZuruecknehmen() {
    if (!zuruecknehmbar) return;
    setPoints((prev) => markerEntfernen(prev, zuruecknehmbar));
    setZuruecknehmbar(null);
  }

  /**
   * Aufzeichnung verwerfen - nur nach Rückfrage.
   *
   * Im Vollbild gibt es bewusst keinen beiläufigen Ausweg: Eine gelegte
   * Fährte lässt sich nicht wiederholen, ein versehentlicher Abbruch wäre
   * der Verlust des ganzen Trainings.
   */
  async function abbrechen() {
    if (
      !(await rueckfrage({
        titel: t("Aufzeichnung verwerfen?"),
        text: trailModus
          ? t("Der bisher aufgezeichnete Trail geht verloren.")
          : schweissModus
            ? t("Die bisher aufgezeichnete Schweißfährte geht verloren.")
            : t("Die bisher aufgezeichnete Fährte geht verloren."),
        bestaetigen: t("Verwerfen"),
        gefaehrlich: true,
      }))
    )
      return;
    stop();
    setPoints([]);
    setZuruecknehmbar(null);
    laufendRef.current = null;
    sicherungLoeschen(schluessel);
  }

  // Die Position eines eben getippten Markers kommt erst Sekunden später. Wer direkt danach beendet, beendet
  // nach dem Marker - sonst fehlte der letzte Gegenstand, obwohl "markiert" dasteht. Ohne Position endet das
  // Warten mit der Frist in markPoint.
  const [beendenNachMarker, setBeendenNachMarker] = useState(false);
  useEffect(() => {
    if (beendenNachMarker && !isMarking) void stopRecording();
  });

  async function stopRecording() {
    stop();
    setBeendenNachMarker(false);
    setZuruecknehmbar(null);
    const laufend = laufendRef.current;
    laufendRef.current = null;

    if (points.length === 0) {
      sicherungLoeschen(schluessel);
      toast.error(t("Keine GPS-Punkte aufgezeichnet."));
      return;
    }

    // Ohne Anmeldung (sollte hier nicht vorkommen) gibt es keine Sicherung;
    // gespeichert wird trotzdem.
    const sicherung: FaehrtenSicherung = {
      art: "faehrte",
      userId: user?.userId ?? "",
      dogId,
      untergrund,
      ...(trailModus ? {} : { bodenzustand }),
      ...(laufend?.pruefungsstufe ? { pruefungsstufe: laufend.pruefungsstufe } : {}),
      points,
      ...(trailModus ? { trail: trailAngaben } : {}),
      ...(schweissModus ? { schweiss: schweissAngaben } : {}),
      trackId: laufend?.trackId ?? crypto.randomUUID(),
      begonnen: laufend?.begonnen ?? Date.now(),
      seite: laufend?.seite ?? window.location.pathname,
      beendet: true,
    };
    // Den letzten Stand festhalten, bevor die Anfrage losgeht: Scheitert sie,
    // ist genau das hier der Stand, den "So speichern" später schickt.
    if (user) sicherungSchreiben(sicherung);
    await speichern(sicherung);
  }

  /**
   * Speichert eine Fährte - frisch beendet oder aus einer Sicherung.
   *
   * Klappt es nicht, bleibt die Sicherung stehen und erscheint als
   * unterbrochene Fährte zum erneuten Versuch. Vorher gingen die Punkte in
   * diesem Fall nach der Fehlermeldung verloren.
   */
  async function speichern(sicherung: FaehrtenSicherung) {
    setSpeichert(true);
    const ergebnis = await sicherungSpeichern(
      sicherung,
      sicherung.trail ? t("Trail") : sicherung.schweiss ? t("Schweißfährte") : t("Fährte"),
    );
    setSpeichert(false);
    speicherErgebnisMelden(ergebnis, t, "faehrte");
    setPoints([]);
    setUntergrund([]);
    setBodenzustand([]);
    setTrailAngaben(LEERE_TRAIL_ANGABEN);
    setVerfahrenWahl(null);
    setWildart(null);
    setMlText("");

    if (ergebnis.ausgang === "fehler") {
      setUnterbrochen(user ? sicherung : null);
      return;
    }
    setUnterbrochen(null);
    if (ergebnis.ausgang === "gespeichert") {
      setGelegt(ergebnis.faehrte);
      setWeitere(false);
      meldeGespeichert();
    }
    await onSaved();
  }

  const autoPunkte = automatischePunkte(points).length;
  const markerAnzahl = markerPunkte(points).length;
  const marker = markerPunkte(points);
  const schweissStand = schweissLeitfaden
    ? schweissFortschritt(
        schweissLeitfaden,
        estimateLengthMeters(points),
        marker.filter((p) => p.markerType === 4).length,
        marker.filter((p) => p.markerType === 5).length,
      )
    : null;
  const fortschritt = leitfaden
    ? leitfadenFortschritt(
        leitfaden,
        estimateLengthMeters(points),
        preferences.stepLengthCm,
        markerPunkte(points).filter((p) => p.markerType === 0).length,
        markerPunkte(points).filter((p) => p.markerType === 2).length,
      )
    : null;

  // Nicht am Aufzeichnen: Untergrund wählen und starten. Die Hundeseite zeigt
  // das im Fenster "Fährte legen" (Titel und Rahmen kommen von dort).
  if (!isRecording) {
    return (
      <div className="flex flex-col gap-3">
        {unterbrochen && (
          <UnterbrocheneAufzeichnungKarte
            sicherung={unterbrochen}
            beschaeftigt={speichert}
            onFortsetzen={() => fortsetzen(unterbrochen)}
            onSpeichern={() => speichern(unterbrochen)}
            onVerwerfen={() => {
              sicherungLoeschen(schluessel);
              setUnterbrochen(null);
            }}
          />
        )}
        {gelegt && (
          <div className="flex flex-col gap-2 rounded-lg border border-surface-border bg-surface p-3">
            <p className="text-sm">
              <span className="font-medium">
                {trailModus ? t("Trail gespeichert.") : schweissModus ? t("Schweißfährte gespeichert.") : t("Fährte gespeichert.")}
              </span>{" "}
              {trailModus
                ? t("Suchen, sobald die Liegezeit um ist - die Startseite zeigt ihn, solange er sich noch suchen lässt ({stunden} Stunden nach dem Legen).", { stunden: ABLAUF_FRIST_STUNDEN_TRAIL })
                : schweissModus
                  ? t("Arbeiten, sobald die Stehzeit erreicht ist - die Startseite zeigt sie, solange sie sich noch arbeiten lässt ({stunden} Stunden nach dem Legen).", { stunden: ABLAUF_FRIST_STUNDEN_SCHWEISS })
                  : t("Ablaufen, sobald sie alt genug ist - die Startseite erinnert dich daran.")}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <WalkRunRecorder
                trackId={gelegt.id}
                laidTrackPoints={gelegt.points}
                track={gelegt}
                label={trailModus ? t("Jetzt suchen") : schweissModus ? t("Jetzt arbeiten") : t("Jetzt ablaufen")}
                onAufzeichnung={setAblaufLaeuft}
                onSaved={async () => {
                  setGelegt(null);
                  await onSaved();
                }}
              />
              <Button type="button" size="sm" variant="ghost" onClick={() => setGelegt(null)}>
                {t("Fertig")}
              </Button>
              {!weitere && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setWeitere(true)}>
                  {trailModus ? t("Weiteren Trail legen") : schweissModus ? t("Weitere Schweißfährte legen") : t("Weitere Fährte legen")}
                </Button>
              )}
            </div>
            {/* Das Material trägt man hier nach, nicht beim Legen: Dort bleibt es bei einem Tipp je Marker.
                Zugeklappt, damit "Jetzt ablaufen" oben bleibt; die Fährtendetails bieten dasselbe später. */}
            {!trailModus && !schweissModus && (
              <GegenstandsMaterial
                trackId={gelegt.id}
                punkte={gelegt.points}
                onGeaendert={(punkt) =>
                  setGelegt((vorher) =>
                    vorher && { ...vorher, points: vorher.points.map((p) => (p.id === punkt.id ? { ...p, material: punkt.material } : p)) },
                  )
                }
              />
            )}
          </div>
        )}
        {!unterbrochen && (!gelegt || weitere) && (
          <>
            {/* Antippen statt Tippen: Getippter Text vor dem Start löste auf
                dem iPhone beim Legen "Eingabe widerrufen" aus (siehe
                lib/untergrund.ts). Aussehen wie die Verfassung
                (ConditionPicker), Trefferfläche aber 44 px - beim Fährtelegen
                oft mit Handschuh. */}
            <div className="flex flex-col gap-2">
              <span id="fahrte-untergrund" className="text-sm font-medium">
                {t("Untergrund (optional)")}{" "}
                <span className="font-normal text-muted-foreground">· {t("mehrere möglich")}</span>
              </span>
              <div role="group" aria-labelledby="fahrte-untergrund" className="flex flex-wrap gap-1.5">
                {untergruende.map((u) => {
                  const aktiv = untergrund.includes(u);
                  return (
                    <Chip
                      key={u}
                      kompakt
                      gewaehlt={aktiv}
                      onClick={() => setUntergrund((vorher) => untergrundUmschalten(vorher, u, untergruende))}
                    >
                      {t(u)}
                    </Chip>
                  );
                })}
              </div>
            </div>
            {/* Nur bei der Fährte: Frost und Schnee ändern, wie sich der Geruch hält. */}
            {!trailModus && (
              <div className="flex flex-col gap-2">
                <span id="fahrte-bodenzustand" className="text-sm font-medium">
                  {t("Bodenzustand (optional)")}{" "}
                  <span className="font-normal text-muted-foreground">· {t("mehrere möglich")}</span>
                </span>
                <div role="group" aria-labelledby="fahrte-bodenzustand" className="flex flex-wrap gap-1.5">
                  {BODENZUSTAENDE.map((zustand) => (
                    <Chip
                      key={zustand}
                      kompakt
                      gewaehlt={bodenzustand.includes(zustand)}
                      onClick={() => setBodenzustand((vorher) => untergrundUmschalten(vorher, zustand, BODENZUSTAENDE))}
                    >
                      {t(zustand)}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            {!trailModus && !schweissModus && (
              <div className="flex flex-col gap-2">
                <span id="fahrte-leitfaden" className="text-sm font-medium">
                  {t("Leitfaden (optional)")}
                </span>
                <Select
                  value={leitfaden?.id ?? KEIN_LEITFADEN}
                  onValueChange={(v) => setLeitfadenWahl(v && v !== KEIN_LEITFADEN ? v : null)}
                >
                  <SelectTrigger aria-labelledby="fahrte-leitfaden">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={KEIN_LEITFADEN}>{t("Keiner")}</SelectItem>
                    {FAEHRTE_LEITFAEDEN.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {leitfaden && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{leitfadenZeile(leitfaden, t)}</p>}
                <Button type="button" variant="outline" className="mt-1 min-h-11 w-full" disabled={speichert} onClick={() => setPlatziert(true)}>
                  <MapPinned className="size-4" />
                  {t("Form auf der Karte vorschlagen")}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {leitfaden
                    ? t("Passend zu {stufe}, jedes Mal anders. Du ziehst sie auf deine Wiese und legst die Fährte daran entlang.", { stufe: leitfaden.name })
                    : t("Eine kurze Form mit einem Winkel. Du ziehst sie auf deine Wiese und legst die Fährte daran entlang. Mit Leitfaden passt sie zur Prüfungsstufe.")}
                </p>
              </div>
            )}
            {trailModus && <TrailLegenFormular werte={trailAngaben} onChange={setTrailAngaben} />}
            {schweissModus && (
              <SchweissLegenFormular
                leitfaden={schweissLeitfaden}
                onLeitfaden={setLeitfadenWahl}
                verfahren={verfahren}
                onVerfahren={setVerfahrenWahl}
                wildart={wildart}
                onWildart={setWildart}
                mlText={mlText}
                onMl={setMlText}
                mlGueltig={mlWert !== undefined}
              />
            )}
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                checked={medienMarker}
                onChange={(e) => {
                  setMedienMarker(e.target.checked);
                  setzeMedienMarker(e.target.checked);
                }}
              />
              <span className="flex min-w-0 flex-col">
                <span>{t("Marker über Uhr oder Kopfhörer")}</span>
                <span className="text-xs text-muted-foreground">
                  {trailModus
                    ? t("⏭ Weiter setzt einen Marker. Musik pausiert während der Aufnahme.")
                    : schweissModus
                      ? t("⏭ Weiter = Wundbett, ⏮ Zurück = Verweiserpunkt. Musik pausiert während der Aufnahme.")
                      : t("⏭ Weiter = Gegenstand, ⏮ Zurück = Leckerlipot. Musik pausiert während der Aufnahme.")}
                </span>
                {/* Ohne diese Uhr-Einstellung erscheint "Jetzt läuft" nicht von selbst (im Feld geprüft). */}
                {medienMarker && (
                  <span className="text-xs text-muted-foreground">
                    {t("Apple Watch zeigt nichts? Auf der Uhr: Einstellungen → Allgemein → Automatisch starten → Audio-Apps einschalten.")}
                  </span>
                )}
              </span>
            </label>
            <Button onClick={() => startRecording()} disabled={speichert || mlWert === undefined} className="w-full coarse:min-h-11">
              <MapPin className="size-4" />
              {speichert ? t("Speichert…") : t("Legen starten")}
            </Button>
          </>
        )}
        {platziert && (
          <FaehrtenformPlatzieren
            stufe={leitfaden?.id ?? EINSTIEG}
            titel={leitfaden ? t("Fährtenform {stufe}", { stufe: leitfaden.name }) : t("Fährtenform für den Anfang")}
            schrittM={wirksameSchrittlaenge(preferences.stepLengthCm) / 100}
            onLos={startRecording}
            onAbbrechen={() => setPlatziert(false)}
          />
        )}
      </div>
    );
  }

  return (
    <AufzeichnungVollbild
      titel={trailModus ? t("Trail legen") : schweissModus ? t("Schweißfährte legen") : t("Fährte legen")}
      status={
        <>
          {t("{punkte} Punkte · {marker} Marker", { punkte: autoPunkte, marker: markerAnzahl })}
          {currentAccuracy !== null && (
            <>
              {" · "}
              <span
                className={GENAUIGKEIT_KLASSE[genauigkeitsStufe(currentAccuracy, GPS_PROFIL_LEGEN)]}
                title={t("GPS-Genauigkeit (Fehlerkreis-Radius). Punkte ungenauer als {max} m werden verworfen; findet das GPS länger keinen genauen Fix (z.B. ohne Netz), lockert sich der Filter schrittweise bis {gelockert} m.", { max: GPS_PROFIL_LEGEN.maxAccuracyMeters, gelockert: GPS_PROFIL_LEGEN.relaxedMaxAccuracyMeters })}
              >
                ±{Math.round(currentAccuracy)} m
              </span>
            </>
          )}
        </>
      }
      statusZusatz={
        schweissLeitfaden && schweissStand ? (
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
            <FortschrittTeil erreicht={schweissStand.meterErreicht}>
              {t("{ist} / {soll} m", { ist: schweissStand.meterIst, soll: schweissLeitfaden.laengeMeter })}
            </FortschrittTeil>
            <FortschrittTeil erreicht={schweissStand.wundbettenErreicht}>
              {t("Wundbetten {ist} / {soll}", { ist: schweissStand.wundbettenIst, soll: schweissLeitfaden.wundbetten })}
            </FortschrittTeil>
            {schweissLeitfaden.verweiserpunkte > 0 && (
              <FortschrittTeil erreicht={schweissStand.verweiserErreicht}>
                {t("Verweiserpunkte {ist} / {soll}", { ist: schweissStand.verweiserIst, soll: schweissLeitfaden.verweiserpunkte })}
              </FortschrittTeil>
            )}
          </span>
        ) : (
        leitfaden && fortschritt && (
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
            <FortschrittTeil erreicht={fortschritt.schritteErreicht}>
              {t("≈ {ist} / {soll} Schritte", { ist: fortschritt.schritteIst, soll: leitfaden.schritte })}
            </FortschrittTeil>
            <FortschrittTeil erreicht={fortschritt.gegenstaendeErreicht}>
              {t("Gegenstände {ist} / {soll}", { ist: fortschritt.gegenstaendeIst, soll: leitfaden.gegenstaende })}
            </FortschrittTeil>
            {leitfaden.verleitungen != null && (
              <FortschrittTeil erreicht={fortschritt.verleitungenErreicht === true}>
                {t("Verleitungen {ist} / {soll}", { ist: fortschritt.verleitungenIst ?? 0, soll: leitfaden.verleitungen })}
              </FortschrittTeil>
            )}
          </span>
        ))
      }
      aktionen={
        // Ein Knopf je Markerart, nebeneinander im Daumenbereich. h-16 statt
        // der üblichen Knopfhöhe: Das Ziel muss mit einer Hand, im Stehen,
        // ohne Hinsehen zu treffen sein. Die Beschriftung bricht um statt
        // abgeschnitten zu werden ("Leckerlipot" muss man draußen ganz lesen
        // können); min-h-16 hält die Tippfläche bei jedem Umbruch >= 44 px.
        // hyphens-auto: Bei 375 px brach "Gegenstand" sonst ohne Strich mitten im Wort um ("Gegenstan|d").
        <div className={cn("grid gap-2", trailModus ? "grid-cols-1" : schweissModus ? "grid-cols-3" : "grid-cols-4")}>
          {markerArten.map((markerArt) => (
            <Button
              key={markerArt.value}
              type="button"
              variant="outline"
              disabled={isMarking}
              onClick={() => markObject(markerArt.value)}
              className="h-auto min-h-16 flex-col gap-1 px-1 py-1.5 text-xs leading-tight whitespace-normal"
            >
              <markerArt.icon className="size-5 shrink-0" />
              <span className="w-full min-w-0 text-center break-words hyphens-auto">{t(markerArt.label)}</span>
            </Button>
          ))}
        </div>
      }
      abschlussLabel={beendenNachMarker ? t("Marker wird noch gesetzt…") : t("Legen beenden")}
      abschlussFrage={
        trailModus
          ? t("Legen beenden und den Trail speichern?")
          : schweissModus
            ? t("Legen beenden und die Schweißfährte speichern?")
            : t("Legen beenden und die Fährte speichern?")
      }
      onAbschluss={() => (isMarking ? setBeendenNachMarker(true) : void stopRecording())}
      onAbbrechen={abbrechen}
    >
      {vorlage ? <FaehrtenformKarte vorlage={vorlage} points={points} /> : <TrackMap points={points} live fill />}
      {/* Über der Karte statt in der Bedienleiste: Erschiene der Knopf dort, rutschten die Marker-Knöpfe
          im ungünstigsten Moment unter dem Daumen weg. bottom-12 lässt Maßstab und Quellenangabe der Karte frei. */}
      {zuruecknehmbar && (
        <div className="pointer-events-none absolute inset-x-4 bottom-12 z-10 flex justify-center">
          <Button
            type="button"
            variant="secondary"
            onClick={markerZuruecknehmen}
            className="pointer-events-auto min-h-12 gap-2 px-6 text-base shadow-md"
          >
            <Undo2 className="size-5" />
            {t("Marker zurücknehmen")}
          </Button>
        </div>
      )}
    </AufzeichnungVollbild>
  );
}

/** Ziel erreicht: Häkchen und Erfolgsfarbe - das Symbol trägt es auch ohne Farbe. */
function FortschrittTeil({ erreicht, children }: { erreicht: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1", erreicht && "font-medium text-erfolg-text")}>
      {erreicht && <Check className="size-3.5 shrink-0" aria-hidden />}
      {children}
    </span>
  );
}
