"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { getCachedData, getCachedDataSync, setCachedData } from "@/lib/read-cache";
import { MODULE, type Dog } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, CirclePause, Dog as DogIcon, Plus, TriangleAlert } from "lucide-react";
import { DogAvatar } from "@/components/dogs/dog-avatar";
import { HundEinladungen } from "@/components/dogs/hund-einladungen";
import { hundVorbelegung, type HundVorbelegung } from "@/lib/kurs";
import { NeuerHundSheet } from "@/components/dogs/neuer-hund-sheet";
import { direktZumHund, hundeseiteVomReiter, leseZuletztHund } from "@/lib/hundeliste";
import { formatDogAge } from "@/lib/dog-age";
import { aktuellePause, pausenZeile } from "@/lib/pausen";
import { ueberfaelligZeile } from "@/lib/gesundheit";
import { usePreferences } from "@/lib/preferences-context";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { useSprache, useT } from "@/lib/i18n";
import { Ladefehler } from "@/components/ui/ladefehler";

/**
 * Der Reiter "Hunde": führt immer gleich auf die Hundeseite (zuletzt angesehener, sonst erster
 * aktiver Hund - siehe direktZumHund). Hier bleibt man nur ohne aktiven Hund (Leerzustand zum
 * Anlegen, wartende Einladungen) oder mit ?liste=1: die Liste als Gesamt- und Archivansicht,
 * erreichbar über das ⋯-Fenster der Hundeseite.
 */
export default function DogsPage() {
  // Aus dem Speicher des Tabs: Wer über die Leiste zurückkehrt, wird im ersten Bild schon weitergeleitet.
  const [dogs, setDogs] = useState<Dog[] | null>(() => getCachedDataSync<Dog[]>("dogs-list"));
  // Einblenden nur, wenn die Liste erst nach dem Platzhalter erscheint - nicht bei Daten aus dem Speicher.
  const [ladeteZuerst] = useState(dogs === null);
  // null = noch nicht bekannt. window statt useSearchParams: Die Seite wird vorab gebaut, und für
  // den einen Parameter braucht es keine Suspense-Grenze. Mit Daten aus dem Speicher (dann ist es ein
  // Reiterwechsel, kein erster Aufruf) steht der Wert schon beim ersten Rendern fest.
  const [liste, setListe] = useState<boolean | null>(() =>
    dogs !== null && typeof window !== "undefined"
      ? hundVorbelegung(window.location.search) !== null || new URLSearchParams(window.location.search).has("liste")
      : null,
  );
  // Offline ohne zwischengespeicherte Hundeseite: dann ist die Liste das Bessere.
  const [bleibt, setBleibt] = useState(false);
  const [ladeFehler, setLadeFehler] = useState(false);
  const [neuerHundOffen, setNeuerHundOffen] = useState(false);
  // Aus einer angenommenen Kurs-Einladung: das Formular öffnet vorausgefüllt (siehe lib/kurs.ts).
  const [vorbelegung, setVorbelegung] = useState<HundVorbelegung | null>(null);
  const router = useRouter();
  const t = useT();
  const sprache = useSprache();
  const { moduleEnabled } = usePreferences();
  const gesundheitAn = moduleEnabled(MODULE.gesundheit);

  // Das Ziel steht schon beim Rendern fest, damit die Liste nie aufblitzt: Bis es entschieden ist
  // (und beim Weiterleiten) stehen Platzhalter da. Der Lesecache der Hunde genügt dafür.
  const ziel = liste === false && dogs !== null && !bleibt ? direktZumHund(dogs, { zuletzt: leseZuletztHund(), listeGewuenscht: false }) : null;
  const entscheidet = liste === null || dogs === null || ziel !== null;

  useEffect(() => {
    if (!ziel) return;
    void (async () => {
      if (!navigator.onLine && !(await getCachedData(`dog-page-${ziel}`))) {
        setBleibt(true);
        return;
      }
      router.replace(hundeseiteVomReiter(ziel));
    })();
  }, [ziel, router]);

  async function loadDogs() {
    const cached = await getCachedData<Dog[]>("dogs-list");
    if (cached) setDogs(cached);
    // Leitet schon der gespeicherte Stand weiter, holt die Hundeseite die Liste ohnehin frisch.
    if (cached && !new URLSearchParams(window.location.search).has("liste") && direktZumHund(cached, { zuletzt: leseZuletztHund(), listeGewuenscht: false })) return;

    try {
      const data = await api.get<Dog[]>("/api/dogs");
      setLadeFehler(false);
      setDogs(data);
      await setCachedData("dogs-list", data);
    } catch (err) {
      if (cached) return;
      setLadeFehler(true);
      toast.error(err instanceof ApiError ? err.message : t("Hunde konnten nicht geladen werden."));
    }
  }

  useEffect(() => {
    // Initialer Datenabruf beim Mount (externe Quelle: REST API).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDogs();
    const vorgabe = hundVorbelegung(window.location.search);
    // Mit Vorgabe bleibt man hier (keine Weiterleitung zu einem vorhandenen Hund) und öffnet das Formular.
    setListe(vorgabe !== null || new URLSearchParams(window.location.search).has("liste"));
    if (vorgabe) {
      setVorbelegung(vorgabe);
      setNeuerHundOffen(true);
      window.history.replaceState(null, "", "/dogs?liste=1");
    }
  }, []);

  // Archivierte Hunde (z.B. verstorben) getrennt vom aktiven Bestand anzeigen -
  // sie bleiben erreichbar, verstellen aber nicht die tägliche Liste.
  const activeDogs = dogs?.filter((d) => !d.archivedAt) ?? [];
  const archivedDogs = dogs?.filter((d) => d.archivedAt) ?? [];

  // Die Hunde einer Gruppe stehen in EINER Karte, je Hund eine Zeile mit Trennlinie.
  function dogListe(hunde: Dog[], archived = false) {
    return (
      <div className="flex flex-col divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        {hunde.map((dog) => dogZeile(dog, archived))}
      </div>
    );
  }

  function dogZeile(dog: Dog, archived: boolean) {
    const pause = aktuellePause(dog);
    // Der Stand kommt nur für Besitzer:innen vom Server; archivierte Hunde melden nichts mehr.
    const ueberfaellig = gesundheitAn && !archived ? ueberfaelligZeile(t, dog.gesundheit) : null;
    return (
      <Link
        key={dog.id}
        href={`/dogs/${dog.id}`}
        className={cn(
          "flex min-h-11 min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 active:bg-muted",
          archived && "opacity-70",
        )}
      >
        <DogAvatar dogId={dog.id} hasImage={dog.hasImage} name={dog.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-medium [overflow-wrap:anywhere]">{dog.name}</span>
            {archived && <Badge variant="secondary">{t("Archiviert")}</Badge>}
          </div>
          {(dog.breed || dog.birthday) && (
            <p className="text-sm text-muted-foreground">
              {[dog.breed, formatDogAge(dog.birthday, new Date(), t)].filter(Boolean).join(" · ")}
            </p>
          )}
          {pause && (
            <p className="mt-0.5 flex items-start gap-1.5 text-sm font-medium text-warnung-text">
              <CirclePause className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{pausenZeile(t, pause, sprache)}</span>
            </p>
          )}
          {ueberfaellig && (
            <p className="mt-0.5 flex items-start gap-1.5 text-sm font-medium text-destructive">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{ueberfaellig}</span>
            </p>
          )}
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Meine Hunde")}</h1>
        <Button onClick={() => setNeuerHundOffen(true)} size="sm" aria-haspopup="dialog">
          <Plus className="size-4" />
          {t("Hund hinzufügen")}
        </Button>
      </div>

      {/* Beim Weiterleiten nicht abrufen: Die Hundeseite zeigt die Einladungen selbst. */}
      {!entscheidet && <HundEinladungen onAngenommen={loadDogs} />}

      <NeuerHundSheet
        open={neuerHundOffen}
        onOpenChange={(offen) => {
          setNeuerHundOffen(offen);
          if (!offen) setVorbelegung(null);
        }}
        vorbelegung={vorbelegung}
        onSpaeter={() => router.replace("/dashboard")}
        onAngelegt={(hund) => {
          toast.success(t("{name} ist angelegt.", { name: hund.name }));
          router.push(hundeseiteVomReiter(hund.id));
        }}
      />

      {dogs === null && ladeFehler ? (
        <Ladefehler text={t("Hunde konnten nicht geladen werden.")} onNochmal={() => void loadDogs()} />
      ) : entscheidet || dogs === null ? (
        <div aria-busy="true" className="platzhalter-verzoegert flex flex-col gap-3">
          <span className="sr-only">{t("Lädt…")}</span>
          <div className="h-20 rounded-xl bg-card motion-safe:animate-pulse" />
          <div className="h-20 rounded-xl bg-card motion-safe:animate-pulse" />
        </div>
      ) : dogs.length === 0 ? (
        <Card className={cn(ladeteZuerst && "motion-safe:animate-einblenden")}>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
            <DogIcon className="size-10" />
            <p>{t("Leg deinen ersten Hund an.")}</p>
            <Button className="h-11 text-base" aria-haspopup="dialog" onClick={() => setNeuerHundOffen(true)}>
              <Plus className="size-4" />
              {t("Hund anlegen")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className={cn("flex flex-col gap-6", ladeteZuerst && "motion-safe:animate-einblenden")}>
          {activeDogs.length > 0 ? (
            dogListe(activeDogs)
          ) : (
            <p className="text-sm text-muted-foreground">{t("Alle Hunde sind archiviert.")}</p>
          )}

          {archivedDogs.length > 0 && (
            <div className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">{t("Archivierte Hunde")}</h2>
              {dogListe(archivedDogs, true)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
