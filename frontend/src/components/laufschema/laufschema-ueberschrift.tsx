"use client";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LaufschemaUeberschrift({ className }: { className?: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <h1 className={cn("tracking-tight text-balance", className ?? "text-2xl font-semibold")}>{t("Das Laufschema auf eurem Platz")}</h1>
      <p className="text-muted-foreground">
        {t("Zieh den Laufweg auf der Karte dorthin, wo ihr übt, und lauf ihn ab. Du siehst, wo du bist und was als Nächstes kommt, von der ersten Grundstellung bis zum Loben.")}
      </p>
    </div>
  );
}
