"use client";

import Link from "next/link";
import { Calculator, ChevronRight } from "lucide-react";
import { useT } from "@/lib/i18n";
import { VierkampfRechner } from "@/components/vierkampf/vierkampf-rechner";

/** Überschrift, Rechner und Stand der Regeln, für die öffentliche Seite und für die App. */
export function VierkampfSeite({ inApp = false }: { inApp?: boolean }) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{t("Vierkampf-Rechner")}</h1>
        <p className="text-muted-foreground">
          {t("Aus Gehorsam, Laufzeiten und Fehlern wird eure Gesamtpunktzahl, für VK1, VK2, VK3 und den Sprint-Vierkampf.")}
        </p>
      </div>
      <VierkampfRechner inApp={inApp} />
      <p className="text-sm text-muted-foreground">
        {t("Stand: VDH-Prüfungsordnung Turnierhundsport, gültig ab 01.01.2025. Es gilt, was die Prüfungsordnung und deine Richter:in sagen.")}
      </p>
    </div>
  );
}

/** Eine Zeile im Lernen-Bereich, die zum Rechner führt. */
export function VierkampfLink() {
  const t = useT();
  return (
    <Link
      href="/lernen/vierkampf-rechner"
      className="flex min-h-16 min-w-0 items-center gap-3 rounded-xl bg-card px-4 py-3 shadow-sm ring-1 ring-foreground/10 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Calculator className="size-5 shrink-0 text-primary-text" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t("Vierkampf-Rechner")}</span>
        <span className="block text-sm text-muted-foreground">{t("Punkte und Abstand zum Aufstieg im Turnierhundsport.")}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
