import { slugify } from "@/lib/seo";

/** Spiegel von Application/Community/OeffentlicheVereinsseiteDto - bewusst ohne jede Personenangabe. */
export type OeffentlicheVereinsseite = {
  name: string;
  beschreibung: string | null;
  kontakt: string | null;
  training: { gruppe: string; startsAt: string; dauerMinuten: number; ort: string | null; abgesagt: boolean }[];
  kurse: { name: string; beschreibung: string | null; maxAlterWochen: number | null; anmeldeCode: string; naechsterTermin: string | null }[];
  termine: { titel: string; startsAt: string; dauerMinuten: number; ort: string | null; abgesagt: boolean }[];
  pruefungen: { datum: string; beginn: string | null; ort: string; ordnungen: string[]; meldeschluss: string | null; abgesagt: boolean }[];
};

export type OeffentlicheSeiteEinstellungen = {
  aktiv: boolean;
  slug: string | null;
  kontakt: string | null;
  gruppen: { id: string; name: string; mitAnmeldung: boolean; oeffentlich: boolean }[];
  termine: { id: string; titel: string; startsAt: string; oeffentlich: boolean }[];
  pruefungen: { id: string; datum: string; ort: string; oeffentlich: boolean }[];
};

export const BEREICHE = ["training", "kurse", "termine", "pruefungen"] as const;
export type Bereich = (typeof BEREICHE)[number];
export const FARBEN = ["auto", "hell", "dunkel"] as const;
export type Farbe = (typeof FARBEN)[number];

/** Vorschlag für die Adresse aus dem Vereinsnamen (ä wird ae usw.); leer, wenn daraus keine gültige Adresse wird. */
export function slugVorschlag(name: string): string {
  const slug = slugify(name).slice(0, 60).replace(/-+$/, "");
  return slug.length >= 3 ? slug : "";
}

/** Gleiche Regel wie das Backend (a-z, 0-9, einzelne Bindestriche, 3-60 Zeichen); die Reservierungen prüft der Server. */
export function slugGueltig(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug) && !slug.includes("--");
}

/** Liest ?zeige=training,kurse; unbekannte Namen fallen weg, ohne Angabe gilt alles. */
export function leseBereiche(zeige: string | undefined): Bereich[] {
  const gewaehlt = (zeige ?? "").split(",").map((s) => s.trim()).filter((s): s is Bereich => (BEREICHE as readonly string[]).includes(s));
  return gewaehlt.length > 0 ? BEREICHE.filter((b) => gewaehlt.includes(b)) : [...BEREICHE];
}

export function leseFarbe(farbe: string | undefined): Farbe {
  return (FARBEN as readonly string[]).includes(farbe ?? "") ? (farbe as Farbe) : "auto";
}

/** Der iframe-Code zum Einfügen in die Vereinswebseite; `herkunft` ist die Adresse dieser Dogity-Installation. */
export function einbettCode(opt: { herkunft: string; slug: string; vereinsname: string; bereiche: Bereich[]; farbe: Farbe; mitSkript: boolean }): string {
  const herkunft = opt.herkunft.replace(/\/+$/, "");
  const zeige = BEREICHE.filter((b) => opt.bereiche.includes(b)).join(",");
  const titel = `Training – ${opt.vereinsname}`.replace(/[<>"&]/g, "");
  const iframe =
    `<iframe src="${herkunft}/einbetten/${opt.slug}?zeige=${zeige}&farbe=${opt.farbe}" ` +
    `title="${titel}" style="width:100%;border:0" height="600" loading="lazy"></iframe>`;
  return opt.mitSkript ? `${iframe}\n<script src="${herkunft}/einbetten.js" async></script>` : iframe;
}

/** Auf /einbetten/* darf nichts angefragt oder gespeichert werden (Anmeldung, Einstellungen, PWA): fremde Seiten binden das ohne eigenen Cookie-Banner ein. */
export function istEinbettung(pfad: string | null | undefined): boolean {
  return !!pfad && (pfad === "/einbetten" || pfad.startsWith("/einbetten/"));
}

/** Die Adresse der Vollseite, wie sie in der Verwaltung angezeigt wird. */
export function seitenAdresse(herkunft: string, slug: string): string {
  return `${herkunft.replace(/\/+$/, "")}/vereine/${slug}`;
}
