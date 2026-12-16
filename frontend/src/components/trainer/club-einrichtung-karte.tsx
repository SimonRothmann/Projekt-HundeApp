"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, ListChecks } from "lucide-react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  einrichtungAusgeblendetSchluessel,
  einrichtungsFortschritt,
  einrichtungsSchritte,
  type VereinEinrichtung,
} from "@/lib/verein-einrichtung";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Checkliste "Verein einrichten" für die Verwaltung (Paket VE1, Vorschau Vereinsleben): Der Server leitet jeden Haken
 * aus vorhandenen Daten ab, die Karte verlinkt nur in die vorhandene Funktion. Verschwindet, sobald alles Nötige erledigt
 * ist; "Ausblenden" merkt sich nur das Gerät. Ohne Vorschau oder ohne Recht antwortet der Server mit 404 - dann bleibt sie weg.
 */
export function ClubEinrichtungKarte({ clubId }: { clubId: string }) {
  const t = useT();
  const [stand, setStand] = useState<VereinEinrichtung | null>(null);
  const [ausgeblendet, setAusgeblendet] = useState(false);

  useEffect(() => {
    let abgebrochen = false;
    try {
      // Gemerktes Ausblenden aus dem localStorage (externe Quelle).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAusgeblendet(localStorage.getItem(einrichtungAusgeblendetSchluessel(clubId)) === "1");
    } catch {
      // Ohne Speicher (privater Modus): sichtbar lassen.
    }
    api
      .get<VereinEinrichtung>(`/api/clubs/${clubId}/einrichtung`)
      .then((antwort) => {
        if (!abgebrochen) setStand(antwort);
      })
      .catch(() => {
        // Schalter aus oder kein Recht (404): keine Karte, auch keine Fehlermeldung.
      });
    return () => {
      abgebrochen = true;
    };
  }, [clubId]);

  function merken(wert: boolean) {
    setAusgeblendet(wert);
    try {
      if (wert) localStorage.setItem(einrichtungAusgeblendetSchluessel(clubId), "1");
      else localStorage.removeItem(einrichtungAusgeblendetSchluessel(clubId));
    } catch {
      // Gilt dann nur bis zum Neuladen.
    }
  }

  if (!stand) return null;
  const schritte = einrichtungsSchritte(stand);
  const fortschritt = einrichtungsFortschritt(schritte);
  if (fortschritt.fertig) return null;

  if (ausgeblendet) {
    return (
      <Button variant="ghost" className="self-start text-primary-text" onClick={() => merken(false)}>
        <ListChecks className="size-4" />
        {t("Einrichtungs-Checkliste anzeigen")}
      </Button>
    );
  }

  const zurueck = encodeURIComponent(`/trainer/verein?verein=${clubId}`);
  const texte: Record<(typeof schritte)[number]["id"], { satz: string; aktionen: { label: string; href: string }[] }> = {
    beschreibung: {
      satz: t("Beschreibe den Verein in ein, zwei Sätzen."),
      aktionen: [{ label: t("Beschreibung eintragen"), href: "#verein-stammdaten" }],
    },
    gruppe: {
      satz: t("Lege mindestens eine Gruppe an."),
      aktionen: [{ label: t("Gruppe anlegen"), href: "/trainer" }],
    },
    trainerin: {
      satz: t("Gib einer Gruppe eine Trainer:in."),
      aktionen: [{ label: t("Trainer:in zuordnen"), href: "/trainer" }],
    },
    mitglieder: {
      satz: t("Lade Mitglieder ein - per Link oder mit dem Aushang fürs Vereinsheim."),
      aktionen: [
        { label: t("Einladungslink teilen"), href: "#verein-einladung" },
        { label: t("Aushang drucken"), href: `/trainer/aushang/${clubId}` },
      ],
    },
    mitgliederliste: {
      satz: t("Übernimm die Mitgliederliste aus Excel oder CSV."),
      aktionen: [{ label: t("Liste importieren"), href: `/trainer/verein/mitglieder?verein=${clubId}&from=${zurueck}` }],
    },
    termin: {
      satz: t("Plane den ersten Termin."),
      aktionen: [{ label: t("Termin planen"), href: `/verein/kalender?verein=${clubId}` }],
    },
    arbeitsstundenSoll: {
      satz: t("Lege ein Soll an Arbeitsstunden fest."),
      aktionen: [{ label: t("Soll festlegen"), href: `/trainer/arbeitseinsaetze?verein=${clubId}&from=${zurueck}` }],
    },
    oeffentlicheSeite: {
      satz: t("Richte die öffentliche Seite ein - auch zum Einbetten in die Webseite des Vereins."),
      aktionen: [{ label: t("Öffentliche Seite einrichten"), href: "#verein-oeffentlich" }],
    },
  };

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks className="size-5 shrink-0" aria-hidden />
          {t("Verein einrichten")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("{erledigt} von {gesamt} erledigt", { erledigt: fortschritt.erledigt, gesamt: fortschritt.gesamt })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ul className="flex flex-col gap-3">
          {schritte.map((schritt) => (
            <li key={schritt.id} className="flex min-w-0 items-start gap-3">
              {schritt.erledigt ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-erfolg-text" aria-hidden />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-sm [overflow-wrap:anywhere]">
                  <span className="sr-only">{schritt.erledigt ? t("Erledigt: ") : t("Offen: ")}</span>
                  {texte[schritt.id].satz}
                  {schritt.optional && <span className="text-muted-foreground"> {t("(optional)")}</span>}
                </p>
                {!schritt.erledigt && (
                  <div className="flex flex-wrap gap-x-4">
                    {texte[schritt.id].aktionen.map((aktion) => (
                      <Link
                        key={aktion.href}
                        href={aktion.href}
                        className="inline-flex min-h-9 items-center text-sm font-medium text-primary-text coarse:min-h-11"
                      >
                        {aktion.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="self-start" onClick={() => merken(true)}>
          {t("Ausblenden")}
        </Button>
      </CardContent>
    </Card>
  );
}
