"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { freitextZeile, katalogZeile, angeboteneSportarten } from "@/lib/eintragen";
import { getWithCache } from "@/lib/get-with-cache";
import { passendeUebung, type LaufUebung } from "@/lib/laufschema";
import type { EintragEntwurf } from "@/lib/probepruefung";
import { ladeSportarten } from "@/lib/sportarten";
import type { Dog, Exercise } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { Button, buttonVariants } from "@/components/ui/button";
import { EintragenSheet } from "@/components/dogs/eintragen-sheet";
import { cn } from "@/lib/utils";

/** Auf der öffentlichen Seite: Der Ton war kostenlos und ohne Konto, das Merken braucht eines. */
export function NachDemLaufGast() {
  const t = useT();
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-surface-border bg-surface p-4">
      <p className="font-semibold">{t("Wie lief es?")}</p>
      <p className="text-sm text-muted-foreground">
        {t("Mit einem kostenlosen Konto hält Dogity fest, was schon klappt, und plant die Wochen bis zu eurer Prüfung.")}
      </p>
      <Link href="/register" className={cn(buttonVariants(), "min-h-11 self-start")}>
        {t("Kostenlos starten")}
      </Link>
    </div>
  );
}

/** In der App: Die gelaufenen Übungen stehen schon im Eintragen-Fenster, es fehlt nur, wie es lief. */
export function NachDemLaufApp({ slug, titel, gelaufen }: { slug?: string; titel: string; gelaufen: LaufUebung[] }) {
  const t = useT();
  const [laedt, setLaedt] = useState(false);
  const [offen, setOffen] = useState(false);
  const [ziel, setZiel] = useState<{ hunde: Dog[]; entwurf: EintragEntwurf } | null>(null);

  async function vorbereiten() {
    setLaedt(true);
    try {
      const hunde = (await getWithCache<Dog[]>("/api/dogs")).filter((hund) => !hund.archivedAt);
      if (hunde.length === 0) {
        toast.info(t("Leg zuerst deinen Hund an, dann kannst du Trainings festhalten."));
        return;
      }
      // Ohne Netz oder Katalog bleibt der Name als freie Eingabe - gespeichert wird das Training trotzdem.
      let kataloge: Exercise[][] = [];
      try {
        const [alle, auswahl] = await Promise.all([ladeSportarten(), api.get<string[]>(`/api/preferences/dogs/${hunde[0].id}/sports`)]);
        // Dieselbe Übung gibt es je Sportart: zuerst in der gelaufenen suchen, damit sie für deren Plan zählt.
        const code = slug?.replace("-", "").toUpperCase();
        const sportarten = [...angeboteneSportarten(alle, auswahl)].sort((a, b) => Number(b.code === code) - Number(a.code === code));
        kataloge = await Promise.all(sportarten.map((s) => getWithCache<Exercise[]>(`/api/sports/${s.id}/exercises`)));
      } catch {}
      setZiel({
        hunde,
        entwurf: {
          zeilen: gelaufen.map((u) => {
            const treffer = kataloge.map((k) => passendeUebung(u, k)).find(Boolean);
            return treffer ? katalogZeile(treffer) : freitextZeile(t(u.titel));
          }),
          notiz: t("Laufschema {titel} mit Ansage", { titel }),
        },
      });
      setOffen(true);
    } catch {
      toast.error(t("Deine Hunde konnten nicht geladen werden."));
    } finally {
      setLaedt(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" className="min-h-11" disabled={laedt} onClick={() => void vorbereiten()}>
        <BookOpenCheck className="size-4" />
        {t("Als Training eintragen")}
      </Button>
      {ziel && (
        <EintragenSheet
          open={offen}
          onOpenChange={setOffen}
          dogId={ziel.hunde[0].id}
          hunde={ziel.hunde}
          vorgabeEntwurf={ziel.entwurf}
          onSaved={async () => setOffen(false)}
        />
      )}
    </>
  );
}
