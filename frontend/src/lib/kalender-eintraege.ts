import type { KalenderTermin } from "@/lib/kalender";
import { vereinszeitTag } from "@/lib/kalendertag";
import { katalogName } from "@/lib/katalog-name";
import { uebersetzbar, type Sprache } from "@/lib/i18n/sprachen";
import type { KalenderArt, KalenderEintrag } from "@/lib/types";

/**
 * Reine Logik des Vereinskalenders (Vorschau "Vereinsleben"): Gliederung nach Monaten, Anzeigetexte,
 * Zeit in Vereinszeit und der Übergang in den Kalender des Geräts. Was ein Eintrag zeigt und wer ihn
 * sehen oder pflegen darf, entscheidet der Server (ClubCalendarService).
 */

type Uebersetzer = (text: string, werte?: Record<string, string | number>) => string;

const VEREINSZEIT = "Europe/Berlin";

/** Das Wort zur Art - als eigene Schlüssel, damit die Übersetzungsprüfung sie findet. */
export const ART_TEXT: Record<KalenderArt, string> = {
  gruppentermin: uebersetzbar("Gruppentraining"),
  vereinstermin: uebersetzbar("Vereinstermin"),
  pruefung: uebersetzbar("Prüfungstag"),
  arbeitseinsatz: uebersetzbar("Arbeitseinsatz"),
};

/** Die Zeile, unter der ein Eintrag steht: Gruppenname, Titel; der Prüfungstag mit seinen Ordnungen. */
export function eintragTitel(t: Uebersetzer, e: KalenderEintrag, sprache: Sprache): string {
  if (e.art === "pruefung") {
    const ordnungen = (e.ordnungen ?? []).map((o) => katalogName(o, sprache)).join(", ");
    return ordnungen ? t("Prüfungstag: {ordnungen}", { ordnungen }) : t("Prüfungstag");
  }
  return e.titel ?? t(ART_TEXT[e.art]);
}

/** Einträge je Monat ("2026-12"), in der Reihenfolge des Servers. */
export function nachMonaten(eintraege: readonly KalenderEintrag[]): { monat: string; eintraege: KalenderEintrag[] }[] {
  const gruppen: { monat: string; eintraege: KalenderEintrag[] }[] = [];
  for (const e of eintraege) {
    const monat = e.date.slice(0, 7);
    const letzte = gruppen[gruppen.length - 1];
    if (letzte?.monat === monat) letzte.eintraege.push(e);
    else gruppen.push({ monat, eintraege: [e] });
  }
  return gruppen;
}

/**
 * Ob man zu diesem Eintrag zu- oder absagen kann: Gruppen- und Vereinstermin, der Server erlaubt es, geplant, noch nicht
 * begonnen - und der ganztägige Arbeitseinsatz bis zum Ende seines Tages.
 */
export function kannAntwortenAufEintrag(e: KalenderEintrag, jetzt: number = Date.now()): boolean {
  if (e.art === "arbeitseinsatz") return e.kannAntworten && !e.abgesagt && e.date >= vereinszeitTag(jetzt);
  return (
    (e.art === "gruppentermin" || e.art === "vereinstermin") &&
    e.kannAntworten &&
    !e.abgesagt &&
    e.startsAt !== null &&
    new Date(e.startsAt).getTime() > jetzt
  );
}

/** Ob der Eintrag noch in den Kalender des Geräts gehört: nicht abgesagt und nicht vorbei (ganztägig: bis zum Ende des Tages). */
export function kannEintragInKalender(e: KalenderEintrag, jetzt: number = Date.now()): boolean {
  if (e.abgesagt) return false;
  return e.startsAt ? new Date(e.startsAt).getTime() > jetzt : e.date >= vereinszeitTag(jetzt);
}

/** Der Stand des Eintrags mit der neuen eigenen Antwort (für die sofortige Anzeige; Zahlen liefert der Server nach). */
export function mitEigenerAntwort(e: KalenderEintrag, kommt: boolean): KalenderEintrag {
  return { ...e, myResponse: kommt };
}

/** "18:30" in Vereinszeit - so wie der Tag des Eintrags gerechnet ist, unabhängig von der Zone des Geräts. */
export function uhrzeitInVereinszeit(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", { timeZone: VEREINSZEIT, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/**
 * Der Zeitpunkt (ISO, UTC) zu Tag und Uhrzeit in Vereinszeit ("2026-12-05", "18:30"): Die Verwaltung
 * tippt, was auf der Uhr in Deutschland steht - nicht, was das Gerät gerade für Ortszeit hält.
 */
export function vereinszeitZuIso(tag: string, uhr: string): string {
  const [j, m, d] = tag.split("-").map(Number);
  const [h, min] = uhr.split(":").map(Number);
  const wunsch = Date.UTC(j, m - 1, d, h, min);
  // Abstand der Vereinszeit zu UTC an dieser Stelle; zweimal, damit auch die Stunden um die Umstellung stimmen.
  let zeitpunkt = wunsch;
  for (let i = 0; i < 2; i++) {
    const teile = new Intl.DateTimeFormat("en-US", {
      timeZone: VEREINSZEIT, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(zeitpunkt);
    const w = (art: string) => Number(teile.find((x) => x.type === art)?.value);
    const wand = Date.UTC(w("year"), w("month") - 1, w("day"), w("hour"), w("minute"));
    zeitpunkt = wunsch - (wand - zeitpunkt);
  }
  return new Date(zeitpunkt).toISOString();
}

/** Der Eintrag als Kalenderdatei (siehe lib/kalender.ts): mit Uhrzeit oder ganztägig, Kennung je Art. */
export function kalenderTerminAusEintrag(t: Uebersetzer, e: KalenderEintrag, sprache: Sprache): KalenderTermin {
  const grund = {
    // Gruppentermine behalten ihre bisherige Kennung (sonst gäbe es beim erneuten Import Dubletten).
    id: e.art === "gruppentermin" ? e.id : `${e.art}-${e.id}`,
    titel: e.art === "gruppentermin" ? t("{gruppe}: Gruppentraining", { gruppe: e.groupName ?? "" }) : eintragTitel(t, e, sprache),
    ort: e.ort,
    beschreibung: [t(ART_TEXT[e.art]), e.notiz].filter(Boolean).join(". ") + ". " + t("Aus Dogity."),
    dateiPraefix: e.art === "gruppentermin" ? "Gruppentraining" : e.art === "vereinstermin" ? "Vereinstermin" : e.art === "pruefung" ? "Pruefung" : "Arbeitseinsatz",
  };
  return e.startsAt
    ? { ...grund, startsAt: e.startsAt, durationMinutes: e.durationMinutes ?? 120 }
    : { ...grund, ganztagsTag: e.date };
}
