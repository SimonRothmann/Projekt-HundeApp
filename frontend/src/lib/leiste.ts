import { MODULE } from "@/lib/types";

/**
 * Die untere Leiste am Telefon als reine Auswahl-Logik (Dogity 2.0, Vorschau "Vereinsleben").
 *
 * Fest sind Home (vorn) und Profil (hinten) - sie stehen immer da und tauchen hier nicht auf. Dazwischen
 * stehen die wählbaren Einträge in fester Reihenfolge. Die Leiste ist bis sechs Einträge vermessen
 * (siehe bottom-nav.tsx), also dürfen höchstens vier davon erscheinen. Spiegel der Schlüssel:
 * backend Application/Preferences/Leiste.cs.
 */
export const WAEHLBAR = ["hunde", "verein", "trainer", "statistiken", "admin"] as const;
export type LeistenSchluessel = (typeof WAEHLBAR)[number];

/** Sechs Einträge insgesamt, Home und Profil sind zwei davon. */
export const MAX_WAEHLBAR = 4;

export type LeistenKontext = {
  /** Vorschau "Vereinsleben": aus = die Leiste wie bisher, ohne Auswahl und ohne "Verein". */
  vorschau: boolean;
  /** Mitglied in mindestens einem Verein; null = noch nicht ermittelt. */
  clubMember: boolean | null;
  istTrainer: boolean | null;
  istAdmin: boolean;
  /** Ob ein Modul angezeigt wird (abgeschaltete Module blenden ihren Eintrag immer aus). */
  modulAn: (key: string) => boolean;
};

/** Was die Person überhaupt haben darf: fehlende Rolle oder abgeschaltetes Modul blendet einen Eintrag immer aus. */
export function verfuegbareEintraege(k: LeistenKontext): LeistenSchluessel[] {
  const da: Record<LeistenSchluessel, boolean> = {
    hunde: true,
    verein: k.vorschau && k.clubMember === true,
    trainer: k.istTrainer === true && k.modulAn(MODULE.gruppentraining),
    statistiken: k.modulAn(MODULE.statistik),
    admin: k.istAdmin,
  };
  return WAEHLBAR.filter((s) => da[s]);
}

/**
 * Ohne gespeicherte Auswahl: Hunde, Verein (bzw. Trainer, wenn die Person keinem Verein angehört),
 * Statistiken, Admin. Trainer:innen mit Verein erreichen ihre Werkzeuge über "Verein". Ohne Vorschau
 * gilt die Leiste von früher: Hunde, Trainer, Statistiken, Admin.
 */
export function vorgabeEintraege(k: LeistenKontext): LeistenSchluessel[] {
  const verfuegbar = verfuegbareEintraege(k);
  const trainerErsetzt = k.vorschau && verfuegbar.includes("verein");
  return verfuegbar.filter((s) => !(s === "trainer" && trainerErsetzt)).slice(0, MAX_WAEHLBAR);
}

/**
 * Die wählbaren Einträge, die die Leiste zeigt: die gespeicherte Auswahl (unbekannte Schlüssel und alles
 * Nicht-Verfügbare fällt weg, die Reihenfolge ist immer die feste, höchstens vier), sonst die Vorgabe.
 * Ohne Vorschau gilt die Auswahl nicht.
 */
export function leistenEintraege(k: LeistenKontext, auswahl: readonly string[] | null): LeistenSchluessel[] {
  if (!k.vorschau || auswahl === null) return vorgabeEintraege(k);
  return verfuegbareEintraege(k)
    .filter((s) => auswahl.includes(s))
    .slice(0, MAX_WAEHLBAR);
}
