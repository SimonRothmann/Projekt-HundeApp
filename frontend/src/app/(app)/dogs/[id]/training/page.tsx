"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { EintragenSheet } from "@/components/dogs/eintragen-sheet";
import { TrainingLaeuft } from "@/components/training/training-laeuft";
import { TrainingVorschau } from "@/components/training/training-vorschau";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Ladefehler } from "@/components/ui/ladefehler";
import { kettenVorschlag } from "@/lib/belohnungs-kette";
import { getWithCache } from "@/lib/get-with-cache";
import { useSprache, useT } from "@/lib/i18n";
import { heuteIso } from "@/lib/kalendertag";
import { katalogText } from "@/lib/katalog-name";
import { fuerHeutigesTraining } from "@/lib/merkzettel";
import { aktuellePause, pausenZeile } from "@/lib/pausen";
import { clearCachedData, getCachedData, setCachedData } from "@/lib/read-cache";
import { EINSTIEG_BIS, entwurfAusLauf, giltNoch, kandidaten, laufSchluessel, starteLauf, type Lauf } from "@/lib/training-vorschlag";
import type { Dog, Exercise, RegulationDetail } from "@/lib/types";
import { useEinstiegsUebungen, useEintragenDaten, useLetztePruefung, useUebungsKatalog } from "@/lib/use-eintragen-daten";
import { useMerkzettel } from "@/lib/use-merkzettel";


/**
 * "Training starten" (docs/GEFUEHRTES_TRAINING.md): Vorschlag für heute, dann Übung für Übung durchs Training, am
 * Ende steht der Eintrag schon ausgefüllt da.
 */
export default function TrainingSeite() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const [hunde, setHunde] = useState<Dog[] | null>(null);
  const [fehler, setFehler] = useState(false);
  // null = der Zwischenspeicher ist noch nicht gelesen.
  const [gemerkterLauf, setGemerkterLauf] = useState<{ dogId: string; lauf: Lauf | null } | null>(null);

  useEffect(() => {
    let abgebrochen = false;
    getWithCache<Dog[]>("/api/dogs").then(
      (alle) => !abgebrochen && setHunde(alle.filter((h) => !h.archivedAt)),
      () => !abgebrochen && setFehler(true),
    );
    void getCachedData<Lauf>(laufSchluessel(id)).then((lauf) => {
      if (lauf && !giltNoch(lauf)) void clearCachedData(laufSchluessel(id));
      if (!abgebrochen) setGemerkterLauf({ dogId: id, lauf: giltNoch(lauf) ? lauf : null });
    });
    return () => {
      abgebrochen = true;
    };
  }, [id]);

  if (fehler) return <Ladefehler text={t("Deine Hunde konnten nicht geladen werden.")} />;
  if (hunde === null || gemerkterLauf?.dogId !== id) return <p className="text-sm text-muted-foreground">{t("Lädt…")}</p>;
  const hund = hunde.find((h) => h.id === id);
  if (!hund) return <p className="text-sm text-muted-foreground">{t("Dieser Hund ist nicht (mehr) da.")}</p>;
  return <Training key={id} hund={hund} hunde={hunde} start={gemerkterLauf.lauf} />;
}

function Training({ hund, hunde, start }: { hund: Dog; hunde: Dog[]; start: Lauf | null }) {
  const t = useT();
  const sprache = useSprache();
  const router = useRouter();
  const [lauf, setLauf] = useState<Lauf | null>(start);
  const [eintragen, setEintragen] = useState(false);
  // Bis die Startseite da ist, darf hier nichts mehr stehen, das dasselbe Training noch einmal speichert.
  const [gespeichert, setGespeichert] = useState(false);

  const daten = useEintragenDaten(hund.id, null);
  const merkzettel = useMerkzettel(hund.id);
  const katalog = useUebungsKatalog(daten.sports);
  const uebungen = useMemo(() => new Map(Object.values(katalog).flat().map((u): [string, Exercise] => [u.id, u])), [katalog]);
  const ohneVorlage = !daten.vorschlaegeLaden && !daten.goals?.length && (daten.sessions?.length ?? 0) < EINSTIEG_BIS;
  const einstieg = useEinstiegsUebungen(hund.id, daten.sports, ohneVorlage);
  const pruefung = useLetztePruefung(daten.goals);
  const gemerkt = useMemo(() => fuerHeutigesTraining(merkzettel.eintraege), [merkzettel.eintraege]);
  const { geeignet, sonst } = useMemo(
    () =>
      kandidaten({
        goals: daten.goals,
        sessions: daten.sessions,
        verlauf: daten.verlauf,
        gemerkt,
        pruefung: pruefung ?? null,
        einstieg: (einstieg ?? []).flatMap((g) => g.uebungen),
        katalog: (exerciseId) => uebungen.get(exerciseId),
        t,
      }),
    [daten.goals, daten.sessions, daten.verlauf, gemerkt, pruefung, einstieg, uebungen, t],
  );

  // Die Übungen der Ziel-Prüfung in ihrer Reihenfolge, für den Schluss ohne Belohnung.
  const ordnung = daten.goals?.find((g) => g.status === 0 && g.regulationId && g.maxPoints)?.regulationId;
  const [pruefungsUebungen, setPruefungsUebungen] = useState<RegulationDetail | null>(null);
  useEffect(() => {
    if (!ordnung) return;
    getWithCache<RegulationDetail>(`/api/sports/regulations/${ordnung}`).then(setPruefungsUebungen, () => {
      // Ohne Netz und Zwischenspeicher fehlt nur dieser Vorschlag.
    });
  }, [ordnung]);
  const kette = useMemo(
    () => (ordnung && pruefungsUebungen ? kettenVorschlag(pruefungsUebungen.exercises, daten.sessions, (exerciseId) => uebungen.get(exerciseId)) : null),
    [ordnung, pruefungsUebungen, daten.sessions, uebungen],
  );

  // Kurz warten, bis Plan, Tagebuch und Katalog da sind - sonst sprängen die Vorschläge unter dem Finger. Bei
  // schlechtem Netz nach drei Sekunden mit dem, was da ist.
  const bereit = !daten.vorschlaegeLaden && (daten.offline || (einstieg !== null && pruefung !== undefined && daten.sports.length > 0 && daten.sports.every((s) => katalog[s.id])));
  const [ungeduldig, setUngeduldig] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setUngeduldig(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  function setze(neu: Lauf | null) {
    setLauf(neu);
    if (neu) void setCachedData(laufSchluessel(hund.id), neu);
    else void clearCachedData(laufSchluessel(hund.id));
    if (neu?.ende) setEintragen(entwurfAusLauf(neu).zeilen.length > 0);
    window.scrollTo({ top: 0 });
  }

  const pause = aktuellePause(hund);
  const entwurf = lauf?.ende ? entwurfAusLauf(lauf) : null;
  const katalogUebung = lauf ? uebungen.get(lauf.uebungen[lauf.index].exerciseId ?? "") : undefined;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{t("Training mit {name}", { name: hund.name })}</h1>
        {!lauf && hunde.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Hund")}>
            {hunde.map((h) => (
              <Chip key={h.id} gewaehlt={h.id === hund.id} onClick={() => router.replace(`/dogs/${h.id}/training?from=/dashboard`)}>
                {h.name}
              </Chip>
            ))}
          </div>
        )}
        {!lauf && pause && <p className="text-sm text-muted-foreground">{pausenZeile(t, pause, sprache)}</p>}
      </div>

      {gespeichert ? (
        <p className="text-sm text-muted-foreground" aria-busy="true">
          {t("Lädt…")}
        </p>
      ) : lauf === null ? (
        bereit || ungeduldig ? (
          <TrainingVorschau
            geeignet={geeignet}
            sonst={sonst}
            gemerkteNotizen={gemerkt.filter((e) => !e.exerciseId)}
            goals={daten.goals}
            sports={daten.sports}
            katalog={katalog}
            offline={daten.offline}
            kette={kette}
            onStart={(auswahl, laenge, extras) => setze(starteLauf(hund.id, auswahl, laenge, Date.now(), extras))}
            onEintragen={() => setEintragen(true)}
          />
        ) : (
          <p className="text-sm text-muted-foreground" aria-busy="true">
            {t("Lädt…")}
          </p>
        )
      ) : entwurf === null ? (
        <TrainingLaeuft
          lauf={lauf}
          kriterien={katalogText(katalogUebung?.scoringCriteria, katalogUebung?.scoringCriteriaEn, sprache)}
          pruefungen={[...(daten.goals ?? []).map((g) => g.regulationName), ...daten.sports.map((s) => s.code)]}
          onChange={setze}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {entwurf.zeilen.length > 0
              ? t("Geschafft. Jetzt noch festhalten, dann weiß Dogity, was als Nächstes dran ist.")
              : t("Zu keiner Übung ist etwas festgehalten.")}
          </p>
          <div className="flex flex-col gap-1">
            {entwurf.zeilen.length > 0 && (
              <Button type="button" className="h-12 text-base" onClick={() => setEintragen(true)}>
                {t("Training eintragen")}
              </Button>
            )}
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setze(null)}>
              {entwurf.zeilen.length > 0 ? t("Verwerfen") : t("Neu zusammenstellen")}
            </Button>
          </div>
        </div>
      )}

      <EintragenSheet
        // Ein fertiges Training füllt das Fenster anders als ein freier Eintrag.
        key={String(lauf?.ende ?? "frei")}
        open={eintragen}
        onOpenChange={setEintragen}
        dogId={hund.id}
        hunde={[hund]}
        vorgabeEntwurf={entwurf}
        // Kurz vor Mitternacht trainiert, danach eingetragen: Es zählt der Tag des Trainings.
        startDatum={entwurf && lauf ? heuteIso(lauf.beginn) : null}
        onSaved={async () => {
          setGespeichert(true);
          await clearCachedData(laufSchluessel(hund.id));
          router.replace("/dashboard");
        }}
      />
    </div>
  );
}
