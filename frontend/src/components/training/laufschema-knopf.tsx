"use client";

import { useMemo, useState } from "react";
import { Route, Timer } from "lucide-react";
import { LaufPlayer } from "@/components/laufschema/lauf-player";
import { Ablage } from "@/components/laufschema/laufschema-seite";
import { Button } from "@/components/ui/button";
import { BottomSheetContent, Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n";
import { ABLAGE_UEBUNG, uebungImLaufschema } from "@/lib/laufschema";

/** Das Laufschema zur laufenden Übung, ohne das Training zu verlassen. Gibt es dazu keines, steht hier nichts. */
export function LaufschemaKnopf({ name, pruefungen }: { name: string; pruefungen: readonly (string | null)[] }) {
  const t = useT();
  const [offen, setOffen] = useState(false);
  const [vollbild, setVollbild] = useState(false);
  const uebung = uebungImLaufschema(name, pruefungen);
  const uebungen = useMemo(() => (uebung ? [uebung] : []), [uebung]);
  if (!uebung && name !== ABLAGE_UEBUNG) return null;

  const nachher = (
    <Button type="button" variant="outline" className="min-h-11" onClick={() => setOffen(false)}>
      {t("Zurück zum Training")}
    </Button>
  );

  return (
    <>
      <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={() => setOffen(true)}>
        {uebung ? <Route className="size-4" aria-hidden /> : <Timer className="size-4" aria-hidden />}
        {uebung ? t("Laufschema") : t("Ablage auf Zeit")}
      </Button>
      {/* Nicht modal, wie beim Fährtelegen: Die Karte liegt als Vollbild am Body, für das Fenster also "außerhalb". */}
      <Sheet open={offen} modal={false} onOpenChange={(auf) => (auf || !vollbild) && setOffen(auf)}>
        <BottomSheetContent showCloseButton={!vollbild}>
          <SheetHeader>
            <SheetTitle>{uebung ? t(uebung.titel) : t("Ablage auf Zeit")}</SheetTitle>
          </SheetHeader>
          <div className="flex min-w-0 flex-col gap-4 px-4">
            {uebung ? <LaufPlayer titel={t(uebung.titel)} uebungen={uebungen} nachher={nachher} onVollbild={setVollbild} inApp /> : <Ablage nachher={nachher} inApp />}
          </div>
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
