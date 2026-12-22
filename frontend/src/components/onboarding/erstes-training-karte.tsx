"use client";

import { ChevronRight, PawPrint } from "lucide-react";
import { erstesTrainingHund } from "@/lib/erststart";
import type { Dog, OnboardingStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AusblendenKnopf } from "@/components/onboarding/ausblenden-knopf";
import { ZielvorschlagZeile } from "@/components/onboarding/zielvorschlag-zeile";
import { useT } from "@/lib/i18n";

/**
 * "Erstes Training eintragen" - die Karte für Konten mit Hund, aber ohne Training (erststartZustand
 * "erstesTraining"). Der Hauptknopf öffnet das Eintragen-Fenster des (ältesten) Hundes; dort sind die Übungen
 * der Einstiegsprüfung schon vorgeschlagen (lib/einstieg.ts).
 *
 * Darunter, nur ohne Ziel und mit bekannter Sportart (Profil), ein Vorschlag: die Einstiegsprüfung als Ziel in
 * 12 Wochen. Ein Tipp legt das Ziel samt Plan an (das Datum lässt sich später ändern); danach steht hier der
 * Hinweis mit dem Weg zum Plan. Wie die übrigen Erststart-Karten ausblendbar, verschwindet sie mit dem ersten Training.
 */
export function ErstesTrainingKarte({
  status,
  hunde,
  onEintragen,
  onChanged,
  onDismissed,
}: {
  status: OnboardingStatus;
  hunde: readonly Dog[];
  onEintragen: (dogId: string) => void;
  /** Das Ziel ist angelegt: Die Startseite lädt neu (die Zielkarte mit dem Plan erscheint). */
  onChanged: () => Promise<void>;
  onDismissed: () => void;
}) {
  const t = useT();
  const hund = erstesTrainingHund(status, hunde);

  if (!hund) return null;

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PawPrint className="size-5 shrink-0" aria-hidden />
          {t("Erstes Training eintragen")}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {t("Das dauert nur ein paar Sekunden – die Übungen sind schon vorgeschlagen.")}
        </p>

        <Button type="button" className="h-11 w-full text-base" onClick={() => onEintragen(hund.id)}>
          {t("Training mit {name} eintragen", { name: hund.name })}
          <ChevronRight className="size-4" aria-hidden />
        </Button>

        <ZielvorschlagZeile dogId={hund.id} hatZiel={status.hasGoal} onChanged={onChanged} />

        <AusblendenKnopf onDismissed={onDismissed} />
      </CardContent>
    </Card>
  );
}
