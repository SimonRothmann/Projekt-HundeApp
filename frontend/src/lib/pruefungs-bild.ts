import { BILD_BREITE, BILD_HOEHE, gekuerzt, passendeSchrift } from "@/lib/faehrten-bild-zeichnen";

const RAND = 72;
const MITTE = BILD_BREITE / 2;
const RADIUS = 270;
const FOTO_Y = 370;

export type PruefungsBild = {
  /** Profilbild des Hundes; ohne eines steht dort die Pfote. */
  foto: HTMLImageElement | null;
  hund: string;
  /** "BH/VT bestanden" */
  pruefung: string;
  /** Punkte und Tag, höchstens zwei Zeilen. */
  zeilen: string[];
  /** Der Weg dorthin, z. B. "38 Trainings bis zur Prüfung"; null, wenn es dazu nichts zu sagen gibt. */
  weg: string | null;
};

/** Größtes Quadrat aus der Bildmitte, damit das Foto den Kreis füllt, ohne verzerrt zu werden. */
export function quadratAusMitte(breite: number, hoehe: number) {
  const seite = Math.min(breite, hoehe);
  return { x: (breite - seite) / 2, y: (hoehe - seite) / 2, seite };
}

/** Dieselbe Pfote wie im App-Symbol (public/icon.svg, 192er-Raster), Mitte bei (x, y). */
function zeichnePfote(ctx: CanvasRenderingContext2D, x: number, y: number, massstab: number) {
  for (const [cx, cy, rx, ry] of [
    [96, 120, 33, 27],
    [57, 77, 15, 19],
    [135, 77, 15, 19],
    [75, 52, 12.5, 15.5],
    [117, 52, 12.5, 15.5],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x + (cx - 96) * massstab, y + (cy - 92) * massstab, rx * massstab, ry * massstab, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Das Bild zur bestandenen Prüfung (Hochformat wie das Fährtenbild). Immer in den Markenfarben, unabhängig vom
 * Erscheinungsbild der App: Es landet in einem Messenger. Kein Name der Person, kein Ort, kein Verein.
 */
export function zeichnePruefungsbild(ctx: CanvasRenderingContext2D, bild: PruefungsBild, schrift: string) {
  const innen = BILD_BREITE - 2 * RAND;
  const grund = ctx.createLinearGradient(0, 0, 0, BILD_HOEHE);
  grund.addColorStop(0, "#5b52ee");
  grund.addColorStop(1, "#3527b8");
  ctx.fillStyle = grund;
  ctx.fillRect(0, 0, BILD_BREITE, BILD_HOEHE);

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(MITTE, FOTO_Y, RADIUS + 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(MITTE, FOTO_Y, RADIUS, 0, Math.PI * 2);
  ctx.clip();
  if (bild.foto) {
    const { x, y, seite } = quadratAusMitte(bild.foto.naturalWidth, bild.foto.naturalHeight);
    ctx.drawImage(bild.foto, x, y, seite, seite, MITTE - RADIUS, FOTO_Y - RADIUS, 2 * RADIUS, 2 * RADIUS);
  } else {
    ctx.fillStyle = "#e0e1fd";
    ctx.fillRect(MITTE - RADIUS, FOTO_Y - RADIUS, 2 * RADIUS, 2 * RADIUS);
    ctx.fillStyle = "#4a3fe4";
    zeichnePfote(ctx, MITTE, FOTO_Y, 2.6);
  }
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  passendeSchrift(ctx, bild.hund, 800, 104, 48, innen, schrift);
  ctx.fillText(gekuerzt(ctx, bild.hund, innen), MITTE, 800);
  passendeSchrift(ctx, bild.pruefung, 700, 64, 34, innen, schrift);
  ctx.fillText(gekuerzt(ctx, bild.pruefung, innen), MITTE, 896);

  ctx.fillStyle = "#e0e1fd";
  bild.zeilen.slice(0, 2).forEach((zeile, i) => {
    ctx.font = `500 44px ${schrift}`;
    ctx.fillText(gekuerzt(ctx, zeile, innen), MITTE, 976 + i * 62);
  });

  if (bild.weg) {
    ctx.fillStyle = "#ffffff";
    passendeSchrift(ctx, bild.weg, 600, 44, 30, innen, schrift);
    ctx.fillText(gekuerzt(ctx, bild.weg, innen), MITTE, 1160);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 40px ${schrift}`;
  ctx.fillText("dogity.net", MITTE, 1284);
}
