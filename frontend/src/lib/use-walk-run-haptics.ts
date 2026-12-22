"use client";

import { useEffect, useMemo, useRef } from "react";
import { automatischePunkte, bearingDegrees, haversineMeters, markerPunkte } from "@/lib/geo";
import type { GpsPoint, GpsWalkPoint } from "@/lib/types";

// Auslöseradius für die Vibration vor einem POI (Gegenstand oder Abbiegung).
// "10 Schritte" bei ~75 cm Schrittlänge ≈ 7-8 m; wir nehmen 8 m als
// Kompromiss zwischen Vorwarnzeit und GPS-Rauschen (unser Fährten-Filter
// akzeptiert Punkte bis 8 m Fehlerkreis, kleiner wäre zu unzuverlässig).
const TRIGGER_RADIUS_M = 8;

// Nach dem Vibrieren wird der POI ausgesperrt, damit er nicht immer wieder
// feuert wenn der Nutzer sich unter Rauschen mehrfach in den Radius bewegt.
// Kein Cooldown pro POI - stattdessen einmalig pro Ablauf-Versuch: ein POI
// wurde entweder gemeldet oder nicht. Zurückgesetzt beim Neustart.

// Richtungsänderung der Legung, ab der wir eine "Abbiegung" annehmen, und die
// Strecke davor und danach, über die die Richtung gemessen wird. Aufgezeichnet
// wird alle 2 bis 4 m: Über so kurze Stücke wäre die Richtung nur GPS-Zittern.
// Mit 8 m und 45° fand die Nachrechnung beide Winkel einer Fährte und fast nie
// einen falschen.
const TURN_ANGLE_THRESHOLD_DEG = 45;
const TURN_BASIS_M = 8;

// Vibrationsmuster (ms; abwechselnd Vibration/Pause). navigator.vibrate
// ignoriert unbekannte Werte still, daher überall der Optional-Aufruf.
const VIBRATE_OBJECT = [200, 80, 200, 80, 200];
const VIBRATE_TURN = [120, 80, 120];

// Fallback-Ton für Geräte ohne Vibrations-API (allen voran iOS Safari, das
// navigator.vibrate bewusst nicht implementiert). Web Audio funktioniert auf
// allen relevanten Plattformen inkl. iOS - Voraussetzung: der Kontext wird
// nach einer User-Geste (Start-Button) erzeugt. Frequenz und Dauer
// unterscheiden Gegenstand (höher, doppelt) von Abbiegung (tiefer, einzeln)
// analog zu den Vibrationsmustern.
type ChimeStep = { freq: number; ms: number; gap?: number };
const CHIME_OBJECT: ChimeStep[] = [
  { freq: 1200, ms: 180, gap: 90 },
  { freq: 1500, ms: 220 },
];
const CHIME_TURN: ChimeStep[] = [{ freq: 700, ms: 250 }];
// Rückruf der Schweißfährte: dreimal tief, deutlich anders als Gegenstand und Abbiegung. Anschuss gefunden: ein kurzer Ton.
const CHIME_RECALL: ChimeStep[] = [
  { freq: 440, ms: 200, gap: 80 },
  { freq: 440, ms: 200, gap: 80 },
  { freq: 440, ms: 350 },
];
const CHIME_FOUND: ChimeStep[] = [{ freq: 1000, ms: 150 }];
const VIBRATE_RECALL = [400, 100, 400, 100, 400];
const VIBRATE_FOUND = [100];

// Lazy AudioContext: der Kontext startet suspended, bis eine User-Geste
// (start-Button-Klick beim Rekorder) den Weg freimacht - danach kann bis
// zum Reload ohne weitere Interaktion Ton abgespielt werden.
let audioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
    return audioCtx;
  } catch {
    return null;
  }
}

function playChime(steps: ChimeStep[]) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  // Falls Kontext (z.B. auf iOS nach Tab-Wechsel) suspended ist, wieder wecken.
  if (ctx.state === "suspended") ctx.resume().catch(() => {});

  let t = ctx.currentTime;
  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = step.freq;
    // Kurzes Fade-In/Fade-Out damit es nicht klickt.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.35, t + 0.02);
    gain.gain.linearRampToValueAtTime(0, t + step.ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + step.ms / 1000 + 0.05);
    t += step.ms / 1000 + (step.gap ?? 0) / 1000;
  }
}

type Poi = {
  key: string;
  latitude: number;
  longitude: number;
  kind: "object" | "turn";
};

/** Der nächste Punkt ab `i` in Richtung `schritt`, der mindestens TURN_BASIS_M entfernt ist. */
function punktImAbstand(punkte: GpsPoint[], i: number, schritt: 1 | -1): GpsPoint | undefined {
  let j = i + schritt;
  while (punkte[j] && haversineMeters(punkte[j], punkte[i]) < TURN_BASIS_M) j += schritt;
  return punkte[j];
}

// Abbiegungen aus der Legung extrahieren: für jeden Punkt prüfen, ob die
// Richtung davor und danach (über je TURN_BASIS_M) stark abknickt. Rund um
// einen Winkel trifft das auf mehrere Punkte zu - gemeldet wird der stärkste.
// Manuell gesetzte Marker (pointType=1) fließen hier nicht ein, die kommen
// als "object"-POIs separat.
// Exportiert für Unit-Tests (reine Geometrie-Logik ohne Hook-Kontext).
export function findTurnPoints(points: GpsPoint[]): Poi[] {
  const auto = automatischePunkte(points);
  const turns: (Poi & { diff: number })[] = [];
  let letzter: GpsPoint | null = null;
  for (let i = 1; i < auto.length - 1; i++) {
    const cur = auto[i];
    const prev = punktImAbstand(auto, i, -1);
    const next = punktImAbstand(auto, i, 1);
    if (!prev || !next) continue;
    let diff = Math.abs(bearingDegrees(prev, cur) - bearingDegrees(cur, next));
    if (diff > 180) diff = 360 - diff;
    if (diff < TURN_ANGLE_THRESHOLD_DEG) continue;
    const poi = { key: `turn-${i}`, latitude: cur.latitude, longitude: cur.longitude, kind: "turn" as const, diff };
    // Noch derselbe Winkel wie beim vorigen Treffer: nur der stärkere bleibt.
    if (letzter && haversineMeters(letzter, cur) < TURN_BASIS_M) {
      if (diff > turns[turns.length - 1].diff) turns[turns.length - 1] = poi;
    } else {
      turns.push(poi);
    }
    letzter = cur;
  }
  return turns;
}

/**
 * Vibriert das Handy, wenn der aktuell aufzeichnende Ablauf-Versuch sich
 * einem Gegenstand-Marker der Legung oder einer Abbiegung nähert. Jeder POI
 * feuert nur einmal pro Ablauf-Versuch; Wechsel des `sessionKey` (typisch:
 * neue Aufnahme) setzt die "schon-vibriert"-Menge zurück.
 */
export function useWalkRunHaptics(
  laidTrackPoints: GpsPoint[] | undefined,
  currentPoint: GpsWalkPoint | null,
  sessionKey: string,
) {
  const pois = useMemo<Poi[]>(() => {
    if (!laidTrackPoints || laidTrackPoints.length < 2) return [];
    const markers = markerPunkte(laidTrackPoints).map<Poi>((p, i) => ({ key: `obj-${i}`, latitude: p.latitude, longitude: p.longitude, kind: "object" }));
    return [...markers, ...findTurnPoints(laidTrackPoints)];
  }, [laidTrackPoints]);

  const notifiedRef = useRef<Set<string>>(new Set());
  const lastSessionKeyRef = useRef(sessionKey);

  useEffect(() => {
    if (lastSessionKeyRef.current !== sessionKey) {
      notifiedRef.current = new Set();
      lastSessionKeyRef.current = sessionKey;
    }
  }, [sessionKey]);

  useEffect(() => {
    if (!currentPoint || pois.length === 0) return;

    const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

    for (const poi of pois) {
      if (notifiedRef.current.has(poi.key)) continue;
      const dist = haversineMeters(
        { latitude: currentPoint.latitude, longitude: currentPoint.longitude },
        { latitude: poi.latitude, longitude: poi.longitude },
      );
      if (dist <= TRIGGER_RADIUS_M) {
        notifiedRef.current.add(poi.key);
        // Ton IMMER (funktioniert überall, iPhone eingeschlossen).
        // Vibration ZUSÄTZLICH wo verfügbar - iOS Safari ignoriert das still.
        playChime(poi.kind === "object" ? CHIME_OBJECT : CHIME_TURN);
        if (canVibrate) {
          navigator.vibrate(poi.kind === "object" ? VIBRATE_OBJECT : VIBRATE_TURN);
        }
      }
    }
  }, [currentPoint, pois]);
}

/**
 * Weckt den Audio-Kontext nach einer User-Geste. Muss von einem Klick-Handler
 * (Aufnahme starten) synchron aufgerufen werden, sonst bleibt der Kontext
 * auf iOS suspended und playChime spielt nichts.
 */
export function primeHapticsAudio() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

/** Rückruf bei der Schweißfährte: deutlicher Ton und Vibration (Paket SF2). */
export function rueckrufSignal() {
  playChime(CHIME_RECALL);
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(VIBRATE_RECALL);
}

/** Anschuss gefunden beim verdeckten Arbeiten: kurzer Ton und kurze Vibration (Paket SF2). */
export function anschussSignal() {
  playChime(CHIME_FOUND);
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(VIBRATE_FOUND);
}
