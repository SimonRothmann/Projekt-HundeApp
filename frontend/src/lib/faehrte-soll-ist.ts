import type { GpsTrack, GpsWalkRun } from "@/lib/types";
import type { FaehrteLeitfaden } from "@/lib/faehrte-leitfaden";
import { schritte, wirksameSchrittlaenge } from "@/lib/schritte";
import { liegezeitMinuten } from "@/lib/faehrten-bild";
import { markerPunkte } from "@/lib/geo";

/**
 * Soll/Ist einer gelegten Fährte gegen die Prüfungsstufe (Paket F5): Was die Stufe verlangt (Leitfaden) und was die
 * Fährte hat. Beschreibend: "erfuellt" (Haken) oder "hinweis" - keine Punktnote, kein Gesamtergebnis. Eigen- oder
 * Fremdfährte wird nicht bewertet (das weiß die App nicht). Schenkel und Winkel stammen aus der Geometrie der
 * Auswertung (Server) und stehen erst mit einem ausgewerteten Ablauf fest.
 */
export type SollIstSchluessel = "schritte" | "schenkel" | "winkel" | "gegenstaende" | "verleitungen" | "liegezeit";

export type SollIstStatus = "erfuellt" | "hinweis" | "offen";

export type SollIstZeile = {
  schluessel: SollIstSchluessel;
  /** null: noch nicht zu messen (z. B. Winkel ohne Ablauf, Liegezeit ohne Ablauf). */
  ist: number | null;
  soll: number;
  /** "mind" = mindestens, "ca" = etwa, "genau" = die Zahl der Prüfungsordnung. */
  art: "mind" | "ca" | "genau";
  status: SollIstStatus;
};

/** Bei "etwa"-Angaben (SKG) gilt die Schrittzahl bis 20 % daneben noch als passend. */
export const CA_SPIELRAUM = 0.2;

function status(ist: number | null, soll: number, art: SollIstZeile["art"]): SollIstStatus {
  if (ist == null) return "offen";
  const ok = art === "mind" ? ist >= soll : art === "ca" ? Math.abs(ist - soll) <= soll * CA_SPIELRAUM : ist === soll;
  return ok ? "erfuellt" : "hinweis";
}

function zeile(schluessel: SollIstSchluessel, ist: number | null, soll: number, art: SollIstZeile["art"]): SollIstZeile {
  return { schluessel, ist, soll, art, status: status(ist, soll, art) };
}

/** Der Ablauf, dessen Geometrie und Liegezeit gelten: der jüngste ausgewertete. */
function maßgeblicherAblauf(track: Pick<GpsTrack, "walkRuns">): GpsWalkRun | null {
  const ausgewertet = track.walkRuns.filter((r) => r.evaluatedAt != null);
  return ausgewertet.length > 0 ? ausgewertet[ausgewertet.length - 1] : null;
}

export function sollIst(
  track: Pick<GpsTrack, "points" | "lengthMeters" | "ageMinutes" | "walkRuns">,
  leitfaden: FaehrteLeitfaden,
  schrittlaengeCm: number | null | undefined,
): SollIstZeile[] {
  const lauf = maßgeblicherAblauf(track);
  const marker = markerPunkte(track.points);
  const zeilen: SollIstZeile[] = [];

  const schritteIst = track.lengthMeters != null ? (schritte(track.lengthMeters, wirksameSchrittlaenge(schrittlaengeCm)) ?? 0) : null;
  zeilen.push(zeile("schritte", schritteIst, leitfaden.schritte, leitfaden.schritteArt));
  if (leitfaden.schenkel != null) zeilen.push(zeile("schenkel", lauf ? (lauf.legs ?? []).length : null, leitfaden.schenkel, "genau"));
  if (leitfaden.winkel != null) zeilen.push(zeile("winkel", lauf ? (lauf.corners ?? []).length : null, leitfaden.winkel, "genau"));
  zeilen.push(zeile("gegenstaende", marker.filter((p) => p.markerType === 0).length, leitfaden.gegenstaende, "genau"));
  if (leitfaden.verleitungen != null) {
    zeilen.push(zeile("verleitungen", marker.filter((p) => p.markerType === 2).length, leitfaden.verleitungen, "genau"));
  }
  zeilen.push(zeile("liegezeit", liegezeitMinuten(track, lauf), leitfaden.liegezeitMinuten, "mind"));
  return zeilen;
}

export type AusarbeitungsZeit = { istMinuten: number; sollMinuten: number; status: SollIstStatus };

/** Dauer des Ablaufs gegen die Höchstzeit der Stufe; null, wenn die Stufe keine nennt oder der Ablauf keine Dauer hat. */
export function ausarbeitung(run: Pick<GpsWalkRun, "points">, leitfaden: FaehrteLeitfaden): AusarbeitungsZeit | null {
  if (leitfaden.ausarbeitungMinuten == null || run.points.length < 2) return null;
  const ms = new Date(run.points[run.points.length - 1].timestamp).getTime() - new Date(run.points[0].timestamp).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const istMinuten = Math.round(ms / 60000);
  return { istMinuten, sollMinuten: leitfaden.ausarbeitungMinuten, status: istMinuten <= leitfaden.ausarbeitungMinuten ? "erfuellt" : "hinweis" };
}
