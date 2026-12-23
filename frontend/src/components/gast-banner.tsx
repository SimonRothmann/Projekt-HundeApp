"use client";

import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { gastUhrzeit } from "@/lib/gast";
import { useSprache, useT } from "@/lib/i18n";
import { beiGespeichert } from "@/lib/installations-moment";
import { useProfil } from "@/lib/use-profil";
import { Button } from "@/components/ui/button";

/**
 * Hinweis im Gastzugang ("App ausprobieren"): wann alles gelöscht wird, und der Weg zu einem echten Konto
 * (abmelden, dann registrieren - der Gast wird nicht übernommen). Nach dem ersten gespeicherten Eintrag, wenn klar ist,
 * was die App tut, lädt er zum eigenen Hund ein. Echte Konten sehen nichts.
 */
export function GastBanner({ umgebung }: { umgebung?: string }) {
  const t = useT();
  const sprache = useSprache();
  const { logout } = useAuth();
  const { profil } = useProfil();
  const [ausprobiert, setAusprobiert] = useState(false);
  useEffect(() => beiGespeichert(() => setAusprobiert(true)), []);

  if (!profil?.guestUntil) return null;

  return (
    <div className={umgebung}>
      <div
        role="status"
        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
      >
        <FlaskConical className="size-4 shrink-0 text-primary-text" aria-hidden />
        <p className="min-w-0 flex-1 break-words">
          {ausprobiert
            ? t("Genauso geht es mit deinem eigenen Hund. Demo bis {zeit} Uhr.", { zeit: gastUhrzeit(profil.guestUntil, sprache) })
            : t("Demo bis {zeit} Uhr, danach gelöscht", { zeit: gastUhrzeit(profil.guestUntil, sprache) })}
        </p>
        <Button
          type="button"
          variant={ausprobiert ? "default" : "outline"}
          size="sm"
          className="coarse:min-h-11"
          onClick={() => {
            logout();
            // Harter Seitenwechsel: Der App-Rahmen schickt eine abgemeldete Person per router.replace nach
            // /login, und der gewönne gegen ein router.push("/register").
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign("/register?von=gast");
          }}
        >
          {t("Konto anlegen")}
        </Button>
      </div>
    </div>
  );
}
