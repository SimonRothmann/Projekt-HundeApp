"use client";

import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { kalenderdateiUebergeben, TRAININGSTAGE_WOCHEN, trainingstageIcs } from "@/lib/kalender";

/**
 * Die Trainingstage in den Kalender des Geräts legen, mit Erinnerung und Link ins geführte Training. Für alle, die
 * keine Mitteilungen bekommen: Die Erinnerung in der Glocke sieht nur, wer die App ohnehin öffnet.
 */
export function TrainingstageKalender({
  hund,
  tage,
  stunde,
  variant,
  className,
  onUebergeben,
}: {
  hund: { id: string; name: string };
  tage: number;
  stunde: number | null;
  variant?: "default" | "outline";
  className?: string;
  onUebergeben?: () => void;
}) {
  const t = useT();

  function uebergeben() {
    const titel = t("Training mit {name}", { name: hund.name });
    try {
      const ergebnis = kalenderdateiUebergeben(
        trainingstageIcs({
          hundId: hund.id,
          titel,
          beschreibung: t("Dogity stellt euch ein passendes Training zusammen: {link}", { link: `${location.origin}/dogs/${hund.id}/training` }),
          tage,
          stunde,
        }),
        "Trainingstage.ics",
      );
      if (ergebnis === "geladen") toast.success(t("Kalenderdatei heruntergeladen. Öffne sie, um die nächsten {n} Wochen zu übernehmen.", { n: TRAININGSTAGE_WOCHEN }));
      onUebergeben?.();
    } catch {
      toast.error(t("Die Trainingstage konnten nicht an den Kalender übergeben werden."));
    }
  }

  return (
    <Button type="button" variant={variant} className={className} onClick={uebergeben}>
      <CalendarPlus className="size-4" />
      {t("In den Kalender")}
    </Button>
  );
}
