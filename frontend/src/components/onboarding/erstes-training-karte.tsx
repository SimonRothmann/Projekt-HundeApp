"use client";

import Link from "next/link";
import { PawPrint, Play } from "lucide-react";
import { erstesTrainingHund } from "@/lib/erststart";
import type { Dog, OnboardingStatus } from "@/lib/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AusblendenKnopf } from "@/components/onboarding/ausblenden-knopf";
import { ZielvorschlagZeile } from "@/components/onboarding/zielvorschlag-zeile";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * "Das erste Training" - die Karte für Konten mit Hund, aber ohne Training (erststartZustand "erstesTraining").
 * Der Hauptknopf startet das geführte Training des (ältesten) Hundes, darunter der Weg für alle, die schon
 * trainiert haben: das Eintragen-Fenster mit den Übungen der Einstiegsprüfung (lib/einstieg.ts).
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
          {t("Das erste Training mit {name}", { name: hund.name })}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {t("Zehn Minuten reichen. Dogity sucht passende Übungen aus und führt euch durch, das Eintragen ist danach ein Tipp.")}
        </p>

        <div className="flex flex-col gap-1">
          <Link href={`/dogs/${hund.id}/training?from=/dashboard`} className={cn(buttonVariants(), "h-11 w-full text-base")}>
            <Play className="size-4" aria-hidden />
            {t("Training starten")}
          </Link>
          <Button type="button" variant="ghost" className="min-h-11 text-primary-text" onClick={() => onEintragen(hund.id)}>
            {t("Schon trainiert? Eintragen")}
          </Button>
        </div>

        <ZielvorschlagZeile dogId={hund.id} hatZiel={status.hasGoal} onChanged={onChanged} />

        <AusblendenKnopf onDismissed={onDismissed} />
      </CardContent>
    </Card>
  );
}
