"use client";

import type { SpurArtName } from "@/lib/spurart";
import Link from "next/link";
import { NotebookPen, Play, Route, StickyNote, type LucideIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Die Wege, für die man die Hundeseite am häufigsten öffnet: Training erfassen
 * (primär) und das geführte Training starten nebeneinander, darunter ohne Rahmen Fährte legen und - für
 * Besitzer:innen - Merken (Merkzettel fürs nächste Training), alle 44 px hoch.
 * "Fährte legen" nur, wenn das Fährte-Modul an ist und der Hund Fährte läuft.
 */
export function DogActionBar({
  zeigtFaehrte,
  spurArt = "faehrte",
  zeigtMerken,
  startenHref,
  onTraining,
  onFaehrte,
  onMerken,
}: {
  zeigtFaehrte: boolean;
  /** Was der Hund legt (hauptSpurArt): Der Knopf heißt "Fährte legen", "Trail legen" oder "Schweißfährte legen". */
  spurArt?: SpurArtName;
  /** Ob "Merken" dabei ist (Besitzer:innen; der Merkzettel gehört der Familie, nicht den Trainer:innen). */
  zeigtMerken: boolean;
  /** Das geführte Training dieses Hundes; null, wo es das nicht gibt (Trainer:innen, archivierte Hunde). */
  startenHref: string | null;
  onTraining: () => void;
  onFaehrte: () => void;
  onMerken: () => void;
}) {
  const t = useT();

  return (
    <div className="flex flex-col gap-1">
      <div className={cn("grid gap-2", startenHref && "grid-cols-2")}>
        <Button className="h-11 min-w-0 px-2 text-sm" onClick={onTraining}>
          <NotebookPen className="size-4" />
          <span className="truncate">{t("Training eintragen")}</span>
        </Button>
        {startenHref && (
          <Link href={startenHref} className={cn(buttonVariants({ variant: "outline" }), "h-11 min-w-0 px-2 text-sm")}>
            <Play className="size-4" />
            <span className="truncate">{t("Training starten")}</span>
          </Link>
        )}
      </div>
      {(zeigtFaehrte || zeigtMerken) && (
        <div className="flex flex-wrap justify-center gap-x-2">
          {zeigtFaehrte && (
            <NebenKnopf icon={Route} text={spurArt === "trail" ? t("Trail legen") : spurArt === "schweiss" ? t("Schweißfährte legen") : t("Fährte legen")} onClick={onFaehrte} />
          )}
          {zeigtMerken && <NebenKnopf icon={StickyNote} text={t("Merken")} onClick={onMerken} />}
        </div>
      )}
    </div>
  );
}

/** Nebenweg ohne Rahmen: Text in Primärfarbe mit Symbol, 44 px hoch. */
function NebenKnopf({ icon: Icon, text, onClick }: { icon: LucideIcon; text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-primary-text transition-colors hover:bg-muted active:bg-muted"
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </button>
  );
}
