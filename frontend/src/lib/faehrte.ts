import { automatischePunkte } from "@/lib/geo";
import { heuteIso, tageBis } from "@/lib/kalendertag";
import { istMantrailing, MANTRAILING_CODE } from "@/lib/mantrailing";
import { istSchweiss, SCHWEISS_CODE, spurArt, type SpurArtName } from "@/lib/spurart";
import type { AblaufSpur, GpsTrack, GpsWalkRun, Sport } from "@/lib/types";

/**
 * Sportarten, bei denen eine Spur aufgezeichnet wird: die Fährte und, seit
 * Paket M1, das Mantrailing (der Trail ist die Laufspur der Versteckperson).
 * Codes statt Namen: Namen werden umbenannt ("Leinenführigkeit" wurde
 * "Fußarbeit"), Codes bleiben. Dieselbe Liste führt das Backend
 * (Erinnerungsregeln.FaehrtenSportCodes) - beim Ändern beide Stellen anfassen.
 */
export const FAEHRTEN_SPORTARTEN = ["FAERTE", "FPR", "IGP1", "IGP2", "IGP3", "GPR", "STOEPR", MANTRAILING_CODE, SCHWEISS_CODE];

/**
 * Ob einem Hund das Fährtelegen angeboten wird.
 *
 * Solange keine Einschränkung gilt (noch nicht geladen oder leere Auswahl),
 * ja - sonst nur, wenn eine Fährten-Sportart ausdrücklich dabei ist. Von der
 * Hundeseite hierher gezogen, damit die Startseite dieselbe Antwort gibt: eine
 * Kachel "Fährte legen", die auf eine Hundeseite ohne Recorder führt, wäre
 * ein toter Link.
 */
export function laeuftFaehrte(dogSportIds: string[] | null, sports: Sport[]): boolean {
  return (
    dogSportIds === null ||
    dogSportIds.length === 0 ||
    sports.some((s) => dogSportIds.includes(s.id) && FAEHRTEN_SPORTARTEN.includes(s.code))
  );
}

/** Welche Spuren ein Hund legen kann: Fährte, Trail (Mantrailing), Schweißfährte (Jagd) - jede Kombination. */
export type SpurArten = { faehrte: boolean; mantrailing: boolean; schweiss: boolean };

/**
 * Wie die Knöpfe "… legen" heißen, wenn nur ein Wort Platz hat: die Art, die der Hund legen kann - bei mehreren
 * die Fährte, bei Trail UND Schweißfährte ohne Fährte der Trail (im Fenster wählt man dann).
 */
export function hauptSpurArt(arten: SpurArten): SpurArtName {
  if (arten.faehrte) return "faehrte";
  if (arten.schweiss && !arten.mantrailing) return "schweiss";
  return arten.mantrailing ? "trail" : "faehrte";
}

/**
 * Fährte und Trail getrennt: Die Fährte wie in {@link laeuftFaehrte} - ohne
 * Einschränkung, oder mit einer Fährten-Sportart dabei. Trail und
 * Schweißfährte nur, wenn Mantrailing bzw. die Jagd AUSDRÜCKLICH gewählt ist; bei leerer Auswahl
 * ("alles") bleibt es bei der Fährte, sonst bekäme jeder Hund einen Trail angeboten, der nie trailt.
 * Die Jagd allein bringt keine Sport-Fährte mit (die kennt Gegenstände, die Jagd nicht).
 */
export function spurArten(dogSportIds: string[] | null, sports: Sport[]): SpurArten {
  const gewaehlt = sports.filter((s) => dogSportIds?.includes(s.id));
  const mantrailing = gewaehlt.some((s) => istMantrailing(s));
  const keineEinschraenkung = dogSportIds === null || dogSportIds.length === 0;
  const schweiss = gewaehlt.some((s) => istSchweiss(s));
  const faehrte =
    keineEinschraenkung ||
    gewaehlt.some((s) => !istMantrailing(s) && !istSchweiss(s) && FAEHRTEN_SPORTARTEN.includes(s.code));
  return { faehrte, mantrailing, schweiss };
}

export type OffeneFaehrte<T extends AblaufSpur = AblaufSpur> = {
  track: T;
  /** Ende des Legens: letzter automatischer GPS-Punkt. */
  gelegtBis: Date;
};

/** Fährtenalter in Minuten - die Größe, in der das Alter im Sport angegeben wird. */
export function alterMinutenSeit(gelegtBis: Date, jetzt: number): number {
  return Math.max(0, Math.round((jetzt - gelegtBis.getTime()) / 60000));
}

/**
 * Ende des Legens: der Zeitstempel des letzten automatischen GPS-Punkts.
 *
 * Manuelle Marker zählen nicht - sie tragen unter Umständen einen späteren
 * Zeitstempel und würden das Alter verfälschen. Null, wenn die Fährte keinen
 * automatischen Punkt (mit gültiger Zeit) hat.
 */
export function legeEnde(track: Pick<GpsTrack, "points">): Date | null {
  const automatisch = automatischePunkte(track.points);
  const letzter = automatisch[automatisch.length - 1];
  if (!letzter) return null;
  const ende = new Date(letzter.timestamp);
  return Number.isNaN(ende.getTime()) ? null : ende;
}

/**
 * Wann ein Ablauf begonnen hat: der Zeitstempel seines ersten Punkts.
 *
 * `createdAt` ist NICHT der Beginn, sondern der Zeitpunkt, an dem der Ablauf
 * gespeichert wurde - also sein Ende, bei der Offline-Warteschlange noch
 * später. Nur ein Ablauf ohne Punkte hat nichts anderes als diesen Zeitpunkt.
 */
export function ablaufBeginn(ablauf: Pick<GpsWalkRun, "points" | "createdAt">): Date {
  return new Date(ablauf.points[0]?.timestamp ?? ablauf.createdAt);
}

/**
 * So lange nach dem Ende des Legens kann eine Fährte noch abgelaufen werden
 * (Ablauffristen im Backend; backend-kopplung.test.ts prüft beide Zahlen).
 */
export const ABLAUF_FRIST_STUNDEN = 4;

/**
 * Und ein Trail: Er liegt bis zu 24 Stunden (SV-MT 3, ca. 24 h; DVG MT-III mindestens 15 h),
 * danach folgt die Suche - mit 24 Stunden wäre er schon beim Start nicht mehr zu suchen.
 */
export const ABLAUF_FRIST_STUNDEN_TRAIL = 48;

/** Und eine Schweißfährte: Sie steht je nach Leitfaden 14 bis 40 Stunden und soll danach noch gearbeitet werden können. */
export const ABLAUF_FRIST_STUNDEN_SCHWEISS = 72;

/** Die Frist einer Spur in Stunden, je nach Art. */
export function ablaufFristStunden(track: { kind?: number | null }): number {
  const art = spurArt(track);
  if (art === "trail") return ABLAUF_FRIST_STUNDEN_TRAIL;
  return art === "schweiss" ? ABLAUF_FRIST_STUNDEN_SCHWEISS : ABLAUF_FRIST_STUNDEN;
}

/**
 * Ob eine Spur (noch) abgelaufen werden kann: eine Sportfährte bis 4 Stunden nach dem Ende
 * des Legens (die längste Liegezeit im Leitfaden sind 180 Minuten) - unabhängig vom Kalendertag.
 * Ohne Zeitstempel (Fährte ohne automatische Punkte) lässt sich die Frist nicht prüfen: nein.
 * Trail und Schweißfährte haben längere Fristen (siehe {@link ABLAUF_FRIST_STUNDEN_TRAIL} und
 * {@link ABLAUF_FRIST_STUNDEN_SCHWEISS}).
 */
export function kannNochAblaufen(track: Pick<GpsTrack, "points" | "kind">, jetzt: number = Date.now()): boolean {
  const ende = legeEnde(track);
  if (!ende) return false;
  return jetzt - ende.getTime() <= ablaufFristStunden(track) * 60 * 60 * 1000;
}

/**
 * Gelegte Fährten ohne Ablauf, die sich noch ablaufen lassen, in Legereihenfolge.
 *
 * Das Alter zählt ab dem Ende des Legens, nicht ab dem Beginn: ab da altert
 * der letzte Abschnitt, und bei zwanzig Minuten Legezeit ist der Unterschied
 * erheblich. Die Frist ist dieselbe wie für "Erneut ablaufen"
 * ({@link kannNochAblaufen}): Der Server liefert die noch suchbaren Spuren
 * (Ablauffristen im Backend), ein Zwischenspeicher der Startseite kann aber
 * älter sein als die Frist.
 */
export function nichtAbgelaufeneFaehrten<T extends AblaufSpur & { walkRuns?: unknown[] }>(
  tracks: T[],
  jetzt: number = Date.now(),
): OffeneFaehrte<T>[] {
  return tracks
    .filter((track) => (track.walkRuns?.length ?? 0) === 0 && kannNochAblaufen(track, jetzt))
    .map((track) => {
      const gelegtBis = legeEnde(track);
      if (!gelegtBis) return null;
      return { track, gelegtBis };
    })
    .filter((f): f is OffeneFaehrte<T> => f !== null)
    .sort((a, b) => a.gelegtBis.getTime() - b.gelegtBis.getTime());
}

/**
 * Wie viele Kalendertage (auf dem Gerät) das Ende des Legens zurückliegt:
 * 0 = heute, 1 = gestern. Die Karte "Zuletzt gelegt" sagt damit, ob eine
 * Fährte von heute ist oder die Übernachtfährte von gestern.
 */
export function tageSeitLegen(gelegtBis: Date, jetzt: number = Date.now()): number {
  return tageBis(heuteIso(jetzt), heuteIso(gelegtBis.getTime()));
}
