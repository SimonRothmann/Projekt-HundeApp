"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BILD_BREITE, BILD_HOEHE } from "@/lib/faehrten-bild-zeichnen";
import { useT } from "@/lib/i18n";

type Bild = { url: string; datei: File };

/**
 * Die Schrift der App, damit das Bild wie die App aussieht. Im Canvas steht
 * eine Webschrift erst zur Verfügung, wenn sie geladen ist - deshalb werden die
 * gebrauchten Schnitte vor dem Zeichnen angefordert. Klappt das nicht, bleibt
 * die Systemschrift.
 */
async function ladeSchrift(): Promise<string> {
  const rueckfall = "system-ui, -apple-system, sans-serif";
  try {
    const app = getComputedStyle(document.body).fontFamily;
    if (!app) return rueckfall;
    await Promise.all(["500", "600", "700", "800"].map((gewicht) => document.fonts.load(`${gewicht} 40px ${app}`)));
    return `${app}, ${rueckfall}`;
  } catch {
    return rueckfall;
  }
}

function kannTeilen(datei: File): boolean {
  try {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [datei] })
    );
  } catch {
    return false;
  }
}

/**
 * Zeichnet ein Bild auf dem Gerät (Hochformat, Canvas), zeigt es und gibt es ans Teilen-Menü oder zum Speichern.
 * Es wird nirgends hochgeladen.
 */
export function BildTeilen({
  zeichne,
  dateiname,
  alt,
  knopf = "default",
  hoeheVh = 52,
  children,
}: {
  /** Bleibt gleich, solange sich am Bild nichts ändert (useCallback) - sonst wird es bei jedem Rendern neu gezeichnet. */
  zeichne: (ctx: CanvasRenderingContext2D, schrift: string) => void | Promise<void>;
  dateiname: string;
  alt: string;
  knopf?: "default" | "outline";
  /** Höchste Höhe der Vorschau, damit die Knöpfe auf einem kleinen Telefon ohne Scrollen erreichbar bleiben. */
  hoeheVh?: number;
  /** Zwischen Bild und Knopf, z. B. ein Schalter. */
  children?: ReactNode;
}) {
  const t = useT();
  const [bild, setBild] = useState<Bild | null>(null);
  const [fehler, setFehler] = useState(false);
  // Die Adresse des aktuell gezeigten Bildes - beim Wechsel und beim Schließen
  // freigeben, sonst bleibt jedes Bild bis zum Neuladen der Seite im Speicher.
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    (async () => {
      try {
        const schrift = await ladeSchrift();
        const canvas = document.createElement("canvas");
        canvas.width = BILD_BREITE;
        canvas.height = BILD_HOEHE;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("kein Canvas");
        await zeichne(ctx, schrift);
        const blob = await new Promise<Blob | null>((fertig) => canvas.toBlob(fertig, "image/png"));
        if (!aktiv) return;
        if (!blob) throw new Error("kein Bild");

        const datei = new File([blob], dateiname, { type: "image/png" });
        const url = URL.createObjectURL(blob);
        const alt = urlRef.current;
        urlRef.current = url;
        setBild({ url, datei });
        setFehler(false);
        if (alt) URL.revokeObjectURL(alt);
      } catch {
        if (aktiv) setFehler(true);
      }
    })();
    return () => {
      aktiv = false;
    };
  }, [zeichne, dateiname]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    },
    [],
  );

  async function teilen(datei: File) {
    try {
      await navigator.share({ files: [datei] });
    } catch (err) {
      // Abbrechen im Teilen-Menü ist keine Störung.
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error(t("Teilen hat nicht geklappt."));
    }
  }

  function speichern(eintrag: Bild) {
    const verweis = document.createElement("a");
    verweis.href = eintrag.url;
    verweis.download = eintrag.datei.name;
    document.body.appendChild(verweis);
    verweis.click();
    verweis.remove();
    toast.success(t("Bild gespeichert."));
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Das Seitenverhältnis steht fest, damit das Sheet beim Erscheinen des Bildes nicht springt. */}
      <div
        className="mx-auto overflow-hidden rounded-lg border border-surface-border bg-surface"
        style={{ aspectRatio: `${BILD_BREITE} / ${BILD_HOEHE}`, width: `min(100%, ${(hoeheVh * BILD_BREITE) / BILD_HOEHE}vh)` }}
      >
        {bild ? (
          // eslint-disable-next-line @next/next/no-img-element -- Blob-Adresse des eben gezeichneten Bildes, next/image bringt hier nichts.
          <img src={bild.url} alt={alt} className="block h-full w-full object-contain" width={BILD_BREITE} height={BILD_HOEHE} />
        ) : (
          <p className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
            {fehler ? t("Das Bild konnte nicht erstellt werden.") : t("Bild wird erstellt…")}
          </p>
        )}
      </div>

      {children}

      {bild &&
        (kannTeilen(bild.datei) ? (
          <Button type="button" variant={knopf} className="w-full coarse:min-h-11" onClick={() => teilen(bild.datei)}>
            <Share2 className="size-4" />
            {t("Bild teilen")}
          </Button>
        ) : (
          <Button type="button" variant={knopf} className="w-full coarse:min-h-11" onClick={() => speichern(bild)}>
            <Download className="size-4" />
            {t("Bild speichern")}
          </Button>
        ))}
    </div>
  );
}
