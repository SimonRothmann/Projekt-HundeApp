"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  AENDERUNGSART_LABEL,
  formatiereVeroeffentlichung,
  NEUESTE_VERSION,
} from "@/lib/neueste-version";
import { useSprache, useT } from "@/lib/i18n";

/** So viele Punkte der jüngsten Fassung zeigt der Auszug. */
const MAX_PUNKTE = 3;

/**
 * Die jüngste Fassung in Kurzform: Nummer, Datum, Überschrift, die ersten
 * Punkte - und der Weg zur vollständigen Liste.
 *
 * Absichtlich nur ein Auszug. Vollständigkeit hat die Seite /neuerungen; an
 * der Stelle, an der dieser Baustein steht (Profil), ist die
 * Frage eine andere und kleinere: Tut sich hier überhaupt noch etwas, und
 * seit wann?
 */
export function LetzteNeuerung() {
  const t = useT();
  const sprache = useSprache();
  const neueste = NEUESTE_VERSION;
  const auszug = neueste.aenderungen.slice(0, MAX_PUNKTE);
  const rest = neueste.aenderungen.length - auszug.length;

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold">{t("Version {v}", { v: neueste.version })}</span>
        <time dateTime={neueste.datum} className="text-sm text-muted-foreground">
          {formatiereVeroeffentlichung(neueste.datum, sprache)}
        </time>
      </div>
      <p className="mt-1 text-sm font-medium text-balance">{t(neueste.titel)}</p>

      <ul className="mt-3 flex flex-col gap-2">
        {auszug.map((aenderung, index) => (
          <li key={index} className="flex min-w-0 items-start gap-2.5">
            <Badge variant="outline" className="mt-0.5 shrink-0">
              {t(AENDERUNGSART_LABEL[aenderung.art])}
            </Badge>
            <span className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {aenderung.link ? (
                <a
                  href={aenderung.link}
                  target={aenderung.link.startsWith("/") ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  className="text-primary-text hover:underline"
                >
                  {t(aenderung.text)}
                </a>
              ) : (
                t(aenderung.text)
              )}
            </span>
          </li>
        ))}
        {/* Der Rest gehört in die Liste, die er abschneidet - nicht in den
            Link darunter. Ein Link, dessen Beschriftung auf schmalen Geräten
            umbricht, reißt sein Pfeilsymbol ans andere Zeilenende. */}
        {rest > 0 && (
          <li className="text-sm text-muted-foreground">
            {rest === 1
              ? t("… und eine weitere Änderung in dieser Fassung.")
              : t("… und {n} weitere Änderungen in dieser Fassung.", { n: rest })}
          </li>
        )}
      </ul>

      <Link
        href="/neuerungen"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary-text hover:underline"
      >
        {t("Alle Neuerungen")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
