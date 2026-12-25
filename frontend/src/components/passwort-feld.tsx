"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Passwortfeld mit Knopf zum Anzeigen: Vertipper sieht man am Handy sonst nicht. */
export function PasswortFeld({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const t = useT();
  const [sichtbar, setSichtbar] = useState(false);
  const Symbol = sichtbar ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input
        {...props}
        type={sichtbar ? "text" : "password"}
        // Als Klartext darf die Tastatur nichts großschreiben oder "verbessern".
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-12", className)}
      />
      <button
        type="button"
        className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground"
        aria-label={sichtbar ? t("Passwort verbergen") : t("Passwort anzeigen")}
        aria-pressed={sichtbar}
        // Der Fokus (samt Cursor und Handytastatur) bleibt im Feld.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setSichtbar((an) => !an)}
      >
        <Symbol className="size-4" aria-hidden />
      </button>
    </div>
  );
}
