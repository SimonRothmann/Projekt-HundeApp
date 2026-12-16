import { describe, expect, it } from "vitest";
import { leseTabellendatei, MAX_ENTPACKT } from "@/lib/tabellen-datei";

const enc = new TextEncoder();

async function deflate(daten: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([daten as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Baut ein ZIP (CRC wird nicht geprüft, daher 0). */
async function zip(dateien: Record<string, string>, gespeichert = false): Promise<Uint8Array> {
  const teile: Uint8Array[] = [];
  const zentral: Uint8Array[] = [];
  let pos = 0;
  for (const [name, inhalt] of Object.entries(dateien)) {
    const roh = enc.encode(inhalt);
    const daten = gespeichert ? roh : await deflate(roh);
    const n = enc.encode(name);
    const kopf = new Uint8Array(30 + n.length);
    const v = new DataView(kopf.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(8, gespeichert ? 0 : 8, true);
    v.setUint32(18, daten.length, true);
    v.setUint32(22, roh.length, true);
    v.setUint16(26, n.length, true);
    kopf.set(n, 30);
    const z = new Uint8Array(46 + n.length);
    const w = new DataView(z.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(10, gespeichert ? 0 : 8, true);
    w.setUint32(20, daten.length, true);
    w.setUint32(24, roh.length, true);
    w.setUint16(28, n.length, true);
    w.setUint32(42, pos, true);
    z.set(n, 46);
    zentral.push(z);
    teile.push(kopf, daten);
    pos += kopf.length + daten.length;
  }
  const zl = zentral.reduce((a, b) => a + b.length, 0);
  const ende = new Uint8Array(22);
  const e = new DataView(ende.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, zentral.length, true);
  e.setUint16(10, zentral.length, true);
  e.setUint32(12, zl, true);
  e.setUint32(16, pos, true);
  return new Uint8Array(await new Blob([...teile, ...zentral, ende] as BlobPart[]).arrayBuffer());
}

const datei = (bytes: Uint8Array, name = "x") => new File([bytes as BlobPart], name);

const arbeitsmappe = (extra = "") => ({
  "xl/workbook.xml": `<workbook xmlns:r="http://x"><sheets><sheet name="Eins" sheetId="2" r:id="rId7"/><sheet name="Zwei" sheetId="1" r:id="rId8"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId8" Target="worksheets/sheet9.xml"/><Relationship Id="rId7" Target="/xl/worksheets/sheet1.xml"/></Relationships>`,
  "xl/sharedStrings.xml": `<sst><si><t>Müller</t></si><si><r><t>Ra</t></r><r><t xml:space="preserve">sse &amp; Co</t></r></si><si><t>Telefon</t></si></sst>`,
  "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
  "xl/worksheets/sheet9.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>NUR BLATT 2</t></is></c></row></sheetData></worksheet>`,
  "xl/worksheets/sheet1.xml": `<worksheet><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>Inline ä</t></is></c><c r="B3" s="1"><v>45292.75</v></c><c r="C3" s="2"><v>44927</v></c><c r="D3"><v>491701234567</v></c><c r="E3" s="3"><v>1.5</v></c><c r="F3"><v>1.2345678901E+11</v></c><c r="G3" t="b"><v>1</v></c><c r="H3" t="str"><v>f</v></c></row>
    <row r="5"><c r="A5" s="1"><v>60</v></c><c r="B5"/></row>
    <row r="6"><c r="A6"/></row>
  </sheetData>${extra}</worksheet>`,
});

describe("leseTabellendatei: xlsx", () => {
  const erwartet = [
    ["Müller", "Rasse & Co", "", "Telefon"],
    [],
    ["Inline ä", "01.01.2024", "01.01.2023", "491701234567", "1.5", "123456789010", "WAHR", "f"],
    [],
    ["01.03.1900", ""],
  ];

  it("liest erstes Blatt mit Texten, Datum, Lücken und Zahlen (deflate)", async () => {
    expect(await leseTabellendatei(datei(await zip(arbeitsmappe())))).toEqual(erwartet);
  });

  it("liest gespeicherte Einträge (Methode 0)", async () => {
    expect(await leseTabellendatei(datei(await zip(arbeitsmappe(), true)))).toEqual(erwartet);
  });

  it("lehnt zu große entpackte Größe ab", async () => {
    const gross = { ...arbeitsmappe(), "xl/worksheets/sheet1.xml": `<worksheet>${" ".repeat(MAX_ENTPACKT + 1000)}</worksheet>` };
    expect(await leseTabellendatei(datei(await zip(gross)))).toEqual({ fehler: "Die Datei ist zu groß für einen Import." });
  });

  it("meldet ZIP ohne Excel-Mappe (z. B. .ods)", async () => {
    const ods = await zip({ mimetype: "application/vnd.oasis.opendocument.spreadsheet", "content.xml": "<x/>" }, true);
    expect(await leseTabellendatei(datei(ods))).toEqual({ fehler: "Bitte als .xlsx oder CSV speichern." });
  });
});

describe("leseTabellendatei: CSV und alte Formate", () => {
  it("liest UTF-8, auch mit BOM", async () => {
    expect(await leseTabellendatei(datei(enc.encode("﻿Name;Ort\nMüller;Köln")))).toEqual([["Name", "Ort"], ["Müller", "Köln"]]);
  });

  it("liest Windows-1252", async () => {
    const bytes = new Uint8Array([0x4e, 0x3b, 0x4f, 0x0a, 0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72, 0x3b, 0x4b]);
    expect(await leseTabellendatei(datei(bytes))).toEqual([["N", "O"], ["Müller", "K"]]);
  });

  it("meldet altes .xls", async () => {
    expect(await leseTabellendatei(datei(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])))).toEqual({ fehler: "Bitte als .xlsx oder CSV speichern." });
  });
});
