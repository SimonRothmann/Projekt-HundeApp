"use client";

import { useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { LaufPlayer } from "@/components/laufschema/lauf-player";
import { Ablage } from "@/components/laufschema/laufschema-seite";
import { Button } from "@/components/ui/button";
import { BottomSheetContent, Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n";
import { ABLAGE_UEBUNG, ansageZu } from "@/lib/laufschema";

/** Die laufende Übung mit gesprochener Ansage, ohne das Training zu verlassen. Gibt es dazu keine, steht hier nichts. */
export function MitAnsage({ name, pruefungen }: { name: string; pruefungen: readonly (string | null)[] }) {
  const t = useT();
  const [offen, setOffen] = useState(false);
  const uebung = ansageZu(name, pruefungen);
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
        <Volume2 className="size-4" aria-hidden />
        {t("Mit Ansage")}
      </Button>
      <Sheet open={offen} onOpenChange={setOffen}>
        <BottomSheetContent>
          <SheetHeader>
            <SheetTitle>{uebung ? t(uebung.titel) : t("Ablage auf Zeit")}</SheetTitle>
          </SheetHeader>
          <div className="flex min-w-0 flex-col gap-4 px-4">
            {uebung ? <LaufPlayer titel={t(uebung.titel)} uebungen={uebungen} nachher={nachher} inApp /> : <Ablage nachher={nachher} inApp />}
          </div>
        </BottomSheetContent>
      </Sheet>
    </>
  );
}
