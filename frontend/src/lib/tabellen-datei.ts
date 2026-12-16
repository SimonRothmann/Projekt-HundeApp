import { parseCsv } from "@/lib/anmeldung-csv";
import { uebersetzbar } from "@/lib/i18n/sprachen";

/**
 * Liest eine Tabellendatei für die Importe (Kursanmeldungen, Mitgliederliste): CSV in UTF-8 oder Windows-1252
 * (deutsches Excel) und .xlsx. Alles läuft im Browser, nichts geht an den Server.
 *
 * .xlsx ist ein ZIP mit XML. Entpackt wird mit der eingebauten DecompressionStream, gelesen mit ein paar
 * Ausdrücken statt DOMParser (der fehlt in der Testumgebung, und gebraucht werden nur wenige Elemente).
 * Keine Abhängigkeit.
 */

export type TabellenLesen = string[][] | { fehler: string };

const FEHLER_FORMAT = uebersetzbar("Bitte als .xlsx oder CSV speichern.");
const FEHLER_GROSS = uebersetzbar("Die Datei ist zu groß für einen Import.");
const FEHLER_LESEN = uebersetzbar("Die Datei konnte nicht gelesen werden.");

/** Obergrenze für alles, was aus der Datei entpackt wird (Schutz vor ZIP-Bomben). */
export const MAX_ENTPACKT = 20_000_000;
/** Mehr Tabellenzeilen füllt der Leser nicht auf (leere Zeilen dazwischen bleiben als [] erhalten). */
const MAX_ZEILEN = 100_000;

class LeseFehler extends Error {}

export async function leseTabellendatei(datei: File): Promise<TabellenLesen> {
  const bytes = new Uint8Array(await datei.arrayBuffer());
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return { fehler: FEHLER_FORMAT };
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    try {
      return await leseXlsx(bytes);
    } catch (e) {
      return { fehler: e instanceof LeseFehler ? e.message : FEHLER_LESEN };
    }
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return parseCsv(text);
}

// ---------- ZIP ----------

type ZipEintrag = { methode: number; groesse: number; entpackt: number; kopf: number };

function leseZip(b: Uint8Array): Map<string, ZipEintrag> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let ende = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      ende = i;
      break;
    }
  }
  if (ende < 0) throw new LeseFehler(FEHLER_LESEN);
  const anzahl = v.getUint16(ende + 10, true);
  let p = v.getUint32(ende + 16, true);
  const eintraege = new Map<string, ZipEintrag>();
  for (let n = 0; n < anzahl; n++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new LeseFehler(FEHLER_LESEN);
    const namenLaenge = v.getUint16(p + 28, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + namenLaenge));
    eintraege.set(name, { methode: v.getUint16(p + 10, true), groesse: v.getUint32(p + 20, true), entpackt: v.getUint32(p + 24, true), kopf: v.getUint32(p + 42, true) });
    p += 46 + namenLaenge + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return eintraege;
}

/** Entpackt einen Eintrag und zieht die Größe vom gemeinsamen Rest ab; die tatsächliche Größe zählt, nicht die angegebene. */
async function entpacke(b: Uint8Array, e: ZipEintrag, rest: { bytes: number }): Promise<string> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (e.kopf + 30 > b.length || v.getUint32(e.kopf, true) !== 0x04034b50) throw new LeseFehler(FEHLER_LESEN);
  const start = e.kopf + 30 + v.getUint16(e.kopf + 26, true) + v.getUint16(e.kopf + 28, true);
  const roh = b.subarray(start, start + e.groesse);
  if (e.entpackt > rest.bytes) throw new LeseFehler(FEHLER_GROSS);
  const stuecke: Uint8Array[] = [];
  if (e.methode === 0) {
    stuecke.push(roh);
    rest.bytes -= roh.length;
  } else if (e.methode === 8) {
    const leser = new Blob([roh as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      rest.bytes -= value.length;
      if (rest.bytes < 0) {
        void leser.cancel();
        throw new LeseFehler(FEHLER_GROSS);
      }
      stuecke.push(value);
    }
  } else throw new LeseFehler(FEHLER_LESEN);
  if (rest.bytes < 0) throw new LeseFehler(FEHLER_GROSS);
  return new TextDecoder().decode(await new Blob(stuecke as BlobPart[]).arrayBuffer());
}

// ---------- XLSX ----------

const ENTITAETEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function entschluesseln(s: string): string {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, hex, dez, name) => {
    if (name) return ENTITAETEN[name] ?? m;
    const code = hex ? parseInt(hex, 16) : Number(dez);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });
}

function attribut(attribute: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attribute);
  return m ? entschluesseln(m[1] ?? m[2]) : undefined;
}

/** Text aller <t>-Läufe (auch Rich-Text <r><t>), ohne Leseschrift-Hilfen (<rPh>). */
function textLaeufe(xml: string): string {
  let s = "";
  for (const m of xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) s += m[1] ?? "";
  return entschluesseln(s);
}

function leseGeteilteTexte(xml: string): string[] {
  return [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textLaeufe(m[1] ?? ""));
}

const EINGEBAUTE_DATUMSFORMATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function istDatumsformat(code: string): boolean {
  const k = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
  return !/^(general|standard)$/i.test(k.trim()) && /[dyjt]/i.test(k);
}

/** Indizes der Zellformate (s="...") in cellXfs, die ein Datum bzw. eine Uhrzeit darstellen. */
function leseDatumsstile(xml: string): Set<number> {
  const eigene = new Map<number, boolean>();
  for (const m of xml.matchAll(/<numFmt\b([^>]*?)\/?>/g)) {
    const id = Number(attribut(m[1], "numFmtId"));
    eigene.set(id, istDatumsformat(attribut(m[1], "formatCode") ?? ""));
  }
  const stile = new Set<number>();
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? "";
  let i = 0;
  for (const m of xfs.matchAll(/<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g)) {
    const id = Number(attribut(m[1], "numFmtId"));
    if (eigene.get(id) ?? EINGEBAUTE_DATUMSFORMATE.has(id)) stile.add(i);
    i++;
  }
  return stile;
}

const zwei = (n: number) => String(n).padStart(2, "0");

/** Excel-Seriennummer als "TT.MM.JJJJ" (nur Uhrzeit, wenn der Tagesanteil 0 ist: "HH:MM"). */
function seriennummerAlsDatum(n: number): string {
  const tage = Math.floor(n);
  if (tage === 0) {
    const min = Math.round((n - tage) * 1440);
    return `${zwei(Math.floor(min / 60) % 24)}:${zwei(min % 60)}`;
  }
  // Excel kennt den 29.02.1900 (gab es nicht): ab Seriennummer 61 zählt der 30.12.1899 als Tag 0.
  const d = new Date(Date.UTC(1899, 11, tage < 61 ? 31 : 30) + tage * 86_400_000);
  return `${zwei(d.getUTCDate())}.${zwei(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

/** Zahl ohne wissenschaftliche Schreibweise (Telefon-, Mitgliedsnummern) und ohne ".0". */
function zahlText(v: string): string {
  const t = v.trim();
  if (!/e/i.test(t)) return t.replace(/\.0+$/, "");
  const n = Number(t);
  if (!Number.isFinite(n)) return t;
  return Number.isInteger(n) ? BigInt(n).toString() : n.toFixed(15).replace(/\.?0+$/, "");
}

function spaltenIndex(adresse: string): number {
  let n = 0;
  for (const c of /^[A-Za-z]+/.exec(adresse)?.[0] ?? "") n = n * 26 + c.toUpperCase().charCodeAt(0) - 64;
  return n - 1;
}

function leseBlatt(xml: string, texte: string[], datumsstile: Set<number>): string[][] {
  const zeilen: string[][] = [];
  let zeilenNr = 0;
  for (const z of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    zeilenNr = Number(attribut(z[1], "r") ?? zeilenNr + 1);
    if (!(zeilenNr >= 1 && zeilenNr <= MAX_ZEILEN)) throw new LeseFehler(FEHLER_GROSS);
    const zeile: string[] = [];
    let spalte = -1;
    for (const c of (z[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const adresse = attribut(c[1], "r");
      spalte = adresse ? spaltenIndex(adresse) : spalte + 1;
      if (!(spalte >= 0 && spalte < 1000)) throw new LeseFehler(FEHLER_LESEN);
      const art = attribut(c[1], "t");
      const inhalt = c[2] ?? "";
      const v = entschluesseln(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inhalt)?.[1] ?? "");
      let wert: string;
      if (art === "s") wert = texte[Number(v)] ?? "";
      else if (art === "inlineStr") wert = textLaeufe(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inhalt)?.[1] ?? "");
      else if (art === "b") wert = v === "1" ? "WAHR" : "FALSCH";
      else if (art === "str") wert = v;
      else if (art === "e" || v === "") wert = "";
      else if (datumsstile.has(Number(attribut(c[1], "s"))) && Number.isFinite(Number(v))) wert = seriennummerAlsDatum(Number(v));
      else wert = zahlText(v);
      while (zeile.length < spalte) zeile.push("");
      zeile[spalte] = wert;
    }
    while (zeilen.length < zeilenNr - 1) zeilen.push([]);
    zeilen[zeilenNr - 1] = zeile;
  }
  while (zeilen.length > 0 && zeilen[zeilen.length - 1].every((f) => f.trim() === "")) zeilen.pop();
  return zeilen;
}

async function leseXlsx(bytes: Uint8Array): Promise<string[][]> {
  const zip = leseZip(bytes);
  const rest = { bytes: MAX_ENTPACKT };
  const lies = async (name: string) => {
    const e = zip.get(name);
    return e ? entpacke(bytes, e, rest) : null;
  };

  const mappe = await lies("xl/workbook.xml");
  if (mappe === null) throw new LeseFehler(FEHLER_FORMAT); // .ods und andere ZIP-Dateien
  const blatt = /<sheet\b([^>]*?)\/?>/.exec(mappe)?.[1];
  const id = blatt && /\s\w+:id\s*=\s*"([^"]*)"/.exec(blatt)?.[1];
  const beziehungen = (await lies("xl/_rels/workbook.xml.rels")) ?? "";
  let ziel: string | undefined;
  for (const m of beziehungen.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    if (attribut(m[1], "Id") === id) ziel = attribut(m[1], "Target");
  }
  if (!ziel) throw new LeseFehler(FEHLER_LESEN);
  const pfad = ziel.startsWith("/") ? ziel.slice(1) : `xl/${ziel}`;

  const texte = leseGeteilteTexte((await lies("xl/sharedStrings.xml")) ?? "");
  const stile = leseDatumsstile((await lies("xl/styles.xml")) ?? "");
  const blattXml = await lies(pfad);
  if (blattXml === null) throw new LeseFehler(FEHLER_LESEN);
  return leseBlatt(blattXml, texte, stile);
}
