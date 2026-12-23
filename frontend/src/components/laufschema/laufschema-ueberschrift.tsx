"use client";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LaufschemaUeberschrift({ className }: { className?: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <h1 className={cn("tracking-tight text-balance", className ?? "text-2xl font-semibold")}>{t("Laufschema mit Ansage")}</h1>
      <p className="text-muted-foreground">
        {t("Handy in die Tasche, Hund ans Knie: Eine Stimme sagt dir auf dem Platz, was als Nächstes kommt, von der ersten Grundstellung bis zum Loben.")}
      </p>
    </div>
  );
}
