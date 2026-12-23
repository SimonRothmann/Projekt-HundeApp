"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MODULE, type Dog, type MerkzettelEintrag, type TrainingPlanItem } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { hauptSpurArt, laeuftFaehrte, spurArten } from "@/lib/faehrte";
import { DogEditForm } from "@/components/dogs/dog-edit-form";
import { GoalsSection } from "@/components/dogs/goals-section";
import { LeistungenCard } from "@/components/dogs/leistungen-card";
import { GemeldetHinweis } from "@/components/dogs/gemeldet-hinweis";
import { DogHeader } from "@/components/dogs/dog-header";
import { PauseBand } from "@/components/dogs/pause-band";
import { DogActionBar } from "@/components/dogs/dog-action-bar";
import { DogStatusLine } from "@/components/dogs/dog-status-line";
import { DogTabs, reiterPanelId, reiterTabId } from "@/components/dogs/dog-tabs";
import { DiaryTab } from "@/components/dogs/diary-tab";
import { GesundheitTab } from "@/components/dogs/gesundheit-tab";
import { ueberfaelligBanner, ueberfaelligZeile } from "@/lib/gesundheit";
import { GesundheitBanner } from "@/components/dogs/gesundheit-banner";
import { HundEinladungen } from "@/components/dogs/hund-einladungen";
import { NeuerHundSheet } from "@/components/dogs/neuer-hund-sheet";
import { hundeseiteVomReiter, merkeZuletztHund } from "@/lib/hundeliste";
import { DogActionsSheet } from "@/components/dogs/dog-actions-sheet";
import { DogFaehrteSheet } from "@/components/dogs/dog-faehrte-sheet";
import { EintragenSheet } from "@/components/dogs/eintragen-sheet";
import { MerkenSheet } from "@/components/dogs/merken-sheet";
import { MerkzettelListe } from "@/components/dogs/merkzettel-liste";
import { useAuth } from "@/lib/auth-context";
import { eintragIdAus, leseGesehen } from "@/lib/feedback-gesehen";
import { adresseMit, aktiveHunde, geltenderReiter, REITER_PARAMETER, ungeseheneRueckmeldungen, verfuegbarerReiter, waehleReiter, zeigeHundeChips, zielStatus, type HundeReiter } from "@/lib/hundeseite";
import { tageAnzahl } from "@/lib/tagebuch";
import { aktuellePause } from "@/lib/pausen";
import { angeboteneSportarten } from "@/lib/eintragen";
import type { EintragEntwurf } from "@/lib/probepruefung";
import { usePreferences } from "@/lib/preferences-context";
import { useDogAnker } from "@/lib/use-dog-anker";
import { useDogPage } from "@/lib/use-dog-page";
import { useMerkzettel } from "@/lib/use-merkzettel";
import { useSprache, useT } from "@/lib/i18n";

/**
 * Hundeseite: Kopf, zwei Aktionen, Statuszeile und zwei Reiter - "Plan" (Ziele)
 * und "Tagebuch" (Fährten-Verlauf, kompakte Tageszeilen) - dazu für Besitzer:innen
 * "Gesundheit" (Impfungen, Entwurmung, Tierarzttermine) als dritter Reiter. Training eintragen,
 * Verwalten (Bearbeiten, Drucken, Mitbesitzer:in, Archivieren, Löschen) und
 * "Fährte legen" öffnen als Sheets. Die Logik lebt in den Bausteinen unter
 * components/dogs und in lib/use-dog-page.ts.
 *
 * Reiter und Eintrag stehen in der Adresse (?tab=, ?eintrag=): Zurück, Neuladen
 * und Links aus Benachrichtigungen führen dorthin, wo man war. Die alten Anker
 * (#trainingsplan, #ziel-setzen, #training-erfassen, #faehrte-aufnehmen) setzt useDogAnker um.
 */
export default function DogDetailPage() {
  const { id } = useParams<{ id: string }>();
  // key: Beim Wechsel zu einem anderen Hund (Chips im Kopf) beginnt die Seite
  // mit leerem Zustand - sonst blieben offenes Formular, Bearbeiten und
  // Tagebuchfilter des vorigen Hundes stehen.
  return <DogPage key={id} id={id} />;
}

function DogPage({ id }: { id: string }) {
  const t = useT();
  const sprache = useSprache();
  const router = useRouter();
  const pathname = usePathname();
  const suchparameter = useSearchParams();
  const { user } = useAuth();
  const { moduleEnabled } = usePreferences();
  // Benachrichtigungen zu Feedback führen auf den Eintrag (?eintrag=). Nur eine
  // Id in GUID-Form wird übernommen; alles andere ist, als stünde nichts da.
  const eintragId = eintragIdAus(suchparameter.get("eintrag"));
  const { dog, sessions, sports, goals, isOwner, owners, myDogs, nichtGefunden, showAllHistory, dogSportIds, frischGeladen, ladeteZuerst, loadAll, loadOlderSessions } =
    useDogPage(id, eintragId);

  // Das Eintragen-Fenster und die Planübung, mit der es aufging (null = leer).
  const [eintragenOffen, setEintragenOffen] = useState(false);
  const [eintragenPlan, setEintragenPlan] = useState<TrainingPlanItem | null>(null);
  // Der Tag, auf dem das Fenster aufgeht ("Übung hinzufügen" an einem Tag im Tagebuch); null = heute.
  const [eintragenDatum, setEintragenDatum] = useState<string | null>(null);
  // Das Ergebnis einer Probeprüfung, mit dem das Fenster aufgeht (null = leer).
  const [eintragenEntwurf, setEintragenEntwurf] = useState<EintragEntwurf | null>(null);
  const [editing, setEditing] = useState(false);
  const [menuOffen, setMenuOffen] = useState(false);
  const [faehrteOffen, setFaehrteOffen] = useState(false);
  const [neuerHundOffen, setNeuerHundOffen] = useState(false);
  // Zählt, wie oft #ziel-setzen das Formular "Neues Ziel" im Plan öffnen wollte.
  const [zielAnstoss, setZielAnstoss] = useState(0);
  // Das Merken-Fenster und der Eintrag, der darin geändert wird (null = neuer). Der Merkzettel gehört
  // der Familie: Betreuende Trainer:innen bekommen ihn nicht (der Server antwortet ihnen mit 404).
  const [merkenOffen, setMerkenOffen] = useState(false);
  const [merkenEintrag, setMerkenEintrag] = useState<MerkzettelEintrag | null>(null);
  const merkzettel = useMerkzettel(id, isOwner);
  function oeffneMerken(eintrag: MerkzettelEintrag | null) {
    setMerkenEintrag(eintrag);
    setMerkenOffen(true);
  }
  // Zählt die Änderungen, nach denen der Fährten-Verlauf neu zu laden ist (neue
  // Fährte, neuer Ablauf, gelöscht). Ein Zähler statt der Trainingsliste als
  // Auslöser: Die Liste wechselt schon beim Öffnen der Seite mehrmals (Cache,
  // dann frische Daten) und ergäbe jedes Mal einen eigenen Abruf.
  const [faehrtenStand, setFaehrtenStand] = useState(0);
  // Welches Feedback beim Öffnen der Seite schon gesehen war (eingefroren, damit
  // "Neu" während des Besuchs stehen bleibt), und was seither aufgeklappt wurde.
  const [gesehenBeiStart] = useState<ReadonlySet<string>>(() => new Set(leseGesehen()));
  const [jetztGesehen, setJetztGesehen] = useState<ReadonlySet<string>>(() => new Set());
  const onGesehen = useCallback(
    (kennung: string) => setJetztGesehen((vorher) => (vorher.has(kennung) ? vorher : new Set(vorher).add(kennung))),
    [],
  );

  // Sportarten, die dem Eintragen und den Zielen angeboten werden. Leere Auswahl
  // heißt "keine Einschränkung" - und solange noch nichts geladen ist ebenfalls,
  // damit die Liste nicht kurz leer aufblitzt.
  const angebotene = angeboteneSportarten(sports, dogSportIds);
  // Fährte anbieten, wenn das Modul an ist UND der Hund Fährte läuft. Beides
  // zusammen, weil die GPS-Aufzeichnung auch für Spaziergänge taugt: Wer sie
  // dafür nutzt, darf sie behalten, ohne "Fährte" als Sportart anzugeben - dann
  // lässt er das Modul an und wählt die Sportart ab. Erkannt am Code der
  // Sportart, nicht am Namen - Namen ändern sich, Codes nicht.
  const zeigtFaehrte = moduleEnabled(MODULE.faehrte) && laeuftFaehrte(dogSportIds, sports);
  // Fährte und/oder Trail (Mantrailing): ein Hund, der nur trailt, bekommt "Trail legen".
  const arten = spurArten(dogSportIds, sports);
  // Der Standard-Reiter wird einmal festgelegt, sobald die frischen Daten da
  // sind, und bleibt dann stehen: Trägt jemand sein einziges laufendes Ziel als
  // erreicht ein, soll der Plan nicht unter den Händen verschwinden. (Zustand
  // während des Renderns angleichen - so gibt es keinen Frame mit dem alten.)
  const [standardReiter, setStandardReiter] = useState<HundeReiter | null>(null);
  if (frischGeladen && standardReiter === null) {
    setStandardReiter(waehleReiter(null, goals, { eintrag: eintragId !== null }));
  }
  // Gesundheit gehört Besitzer:innen und nur bei eingeschaltetem Modul; ein Link darauf (Erinnerung,
  // Startseite) führt sonst zum Standard-Reiter. Der Server liefert die Einträge ohnehin nur ihnen.
  const zeigtGesundheit = isOwner && moduleEnabled(MODULE.gesundheit);
  const reiter = verfuegbarerReiter(
    geltenderReiter(suchparameter.get(REITER_PARAMETER), standardReiter, goals, { eintrag: eintragId !== null }),
    zeigtGesundheit,
    goals,
    { eintrag: eintragId !== null },
  );

  // Der Reiter "Hunde" führt beim nächsten Mal wieder auf diesen Hund - nur eigene, aktive.
  const hundId = dog?.id;
  const hundArchiviert = dog?.archivedAt != null;
  useEffect(() => {
    if (hundId && isOwner && !hundArchiviert) merkeZuletztHund(hundId);
  }, [hundId, isOwner, hundArchiviert]);

  function aendereAdresse(aenderungen: Record<string, string | null>) {
    router.replace(adresseMit(pathname, suchparameter.toString(), aenderungen), { scroll: false });
  }

  useDogAnker(dog !== null, (wunsch) => {
    if (wunsch.formular) oeffneEintragen(null);
    if (wunsch.faehrte && zeigtFaehrte) setFaehrteOffen(true);
    if (wunsch.ziel) setZielAnstoss((n) => n + 1);
    // Auch ohne neuen Reiter: die Adresse verliert dabei das Fragment.
    aendereAdresse(wunsch.reiter ? { [REITER_PARAMETER]: wunsch.reiter } : {});
  });

  function neuerHundAngelegt(hund: Dog) {
    toast.success(t("{name} ist angelegt.", { name: hund.name }));
    // Wie ein Wechsel über die Chips: die Seite des neuen Hundes ist Startpunkt des Reiters "Hunde".
    router.push(hundeseiteVomReiter(hund.id));
  }

  async function faehrteGeaendert() {
    await loadAll();
    setFaehrtenStand((n) => n + 1);
  }

  function oeffneEintragen(plan: TrainingPlanItem | null, datum: string | null = null, entwurf: EintragEntwurf | null = null) {
    setEintragenPlan(plan);
    setEintragenDatum(datum);
    setEintragenEntwurf(entwurf);
    setEintragenOffen(true);
  }

  async function handleTrainingSaved(offline: boolean) {
    eintragenEntwurf?.gespeichert?.();
    // Offline gespeicherte Trainings liegen nur in der Warteschlange - ein
    // Server-Reload würde sie nicht enthalten und nur verwirren.
    if (!offline) {
      await loadAll();
      // Beim Eintragen abgehakte Merkzettel-Einträge sind jetzt erledigt - die Liste oben
      // im Reiter Plan hat einen eigenen Abruf und zeigte sie sonst weiter als offen.
      merkzettel.reload();
    }
  }

  if (nichtGefunden)
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 py-8">
          <p>{t("Diesen Hund gibt es nicht mehr, oder du hast keinen Zugriff darauf.")}</p>
          <Link href="/dogs" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("Zu meinen Hunden")}
          </Link>
        </CardContent>
      </Card>
    );
  if (!dog)
    return (
      <div aria-busy="true" className="platzhalter-verzoegert flex flex-col gap-4">
        <span className="sr-only">{t("Lädt…")}</span>
        <div className="h-20 rounded-xl bg-card motion-safe:animate-pulse" />
        <div className="h-11 rounded-xl bg-card motion-safe:animate-pulse" />
        <div className="h-48 rounded-xl bg-card motion-safe:animate-pulse" />
      </div>
    );

  // Die Pause, die der Hund heute hat (für Trainer:innen ohne Grund - der Server liefert ihn nicht).
  const pause = aktuellePause(dog);
  const neueRueckmeldungen = ungeseheneRueckmeldungen(sessions, new Set([...gesehenBeiStart, ...jetztGesehen]), isOwner);
  const wechseln = (neu: HundeReiter) => aendereAdresse({ [REITER_PARAMETER]: neu });
  // Rotes Band mit dem, was überfällig ist: nur Besitzer:innen, nur mit Gesundheitsmodul, nicht bei archivierten Hunden.
  const banner = zeigtGesundheit && !dog.archivedAt ? ueberfaelligBanner(t, dog.gesundheit, undefined, sprache) : null;
  // Zwischen diesen Hunden wechselt das Eintragen-Fenster: meine aktiven, wenn dies
  // mein Hund ist; sonst (Trainer:in bei einem betreuten Hund) nur dieser.
  const sheetHunde = zeigeHundeChips(myDogs, isOwner) && myDogs.some((h) => h.id === dog.id) ? aktiveHunde(myDogs) : [dog];

  return (
    <div className={cn("flex flex-col gap-4", ladeteZuerst && "motion-safe:animate-einblenden")}>
      {/* Wartende Einladungen zum Mitverwalten: Nach dem Annehmen laden Hund und Chips neu. */}
      {isOwner && <HundEinladungen onAngenommen={() => void loadAll()} />}

      <DogHeader dog={dog} meineHunde={myDogs} gehoertMir={isOwner} onVerwalten={() => setMenuOffen(true)} onNeuerHund={() => setNeuerHundOffen(true)} />

      {banner && <GesundheitBanner text={banner} onOeffnen={() => wechseln("gesundheit")} />}

      {pause && <PauseBand dogId={id} pause={pause} darfBeenden={isOwner} onChanged={loadAll} />}

      {editing && <DogEditForm dog={dog} onSaved={loadAll} onCancel={() => setEditing(false)} />}

      <DogActionBar
        zeigtFaehrte={zeigtFaehrte}
        spurArt={hauptSpurArt(arten)}
        zeigtMerken={isOwner}
        startenHref={isOwner && !dog.archivedAt ? `/dogs/${id}/training` : null}
        onTraining={() => oeffneEintragen(null)}
        onFaehrte={() => setFaehrteOffen(true)}
        onMerken={() => oeffneMerken(null)}
      />

      <DogStatusLine
        ziel={zielStatus(goals, Date.now(), sprache)}
        neuesFeedback={neueRueckmeldungen.length > 0}
        // Die Statistik zeigt nur eigene Hunde, und erst wenn es etwas zu zeigen gibt.
        statistikHref={isOwner && tageAnzahl(sessions) > 0 ? `/stats#hund-${id}` : null}
        onZiel={() => wechseln("plan")}
        onFeedback={() => aendereAdresse({ [REITER_PARAMETER]: "tagebuch", eintrag: neueRueckmeldungen[0].id })}
      />

      <DogTabs
        reiter={reiter}
        tage={tageAnzahl(sessions)}
        zeigtGesundheit={zeigtGesundheit}
        gesundheitHinweis={zeigtGesundheit ? ueberfaelligZeile(t, dog.gesundheit) : null}
        onChange={wechseln}
      />

      {/* Beide Reiter bleiben im Baum, der andere ist nur versteckt: Ein offenes
          Ziel-Formular geht beim Hin- und Herschalten nicht verloren. Das display liegt auf dem
          Innenelement, damit "hidden" nicht von einer Klasse überstimmt wird. */}
      <div role="tabpanel" id={reiterPanelId("plan")} aria-labelledby={reiterTabId("plan")} hidden={reiter !== "plan"}>
        <div className="flex flex-col gap-6">
          {/* Nur mit offenen Einträgen, und nur für die Familie. */}
          {isOwner && merkzettel.eintraege && merkzettel.eintraege.length > 0 && (
            <MerkzettelListe
              dogId={id}
              eintraege={merkzettel.eintraege}
              onMerken={() => oeffneMerken(null)}
              onBearbeiten={oeffneMerken}
              onChanged={merkzettel.reload}
            />
          )}
          {/* Nur die Familie: Der Server antwortet betreuenden Trainer:innen mit 404. */}
          {isOwner && <GemeldetHinweis dogId={id} />}
          <GoalsSection dogId={id} dogName={dog.name} geschlecht={dog.gender} sports={angebotene} goals={goals} onEintragen={oeffneEintragen} onProbe={(entwurf) => oeffneEintragen(null, null, entwurf)} onChanged={loadAll} zielAnstoss={zielAnstoss} sichtbar={reiter === "plan"} />
          <LeistungenCard goals={goals} hundName={dog.name} onChanged={loadAll} />
        </div>
      </div>
      <div role="tabpanel" id={reiterPanelId("tagebuch")} aria-labelledby={reiterTabId("tagebuch")} hidden={reiter !== "tagebuch"}>
        <DiaryTab
          dogId={id}
          dogName={dog.name}
          isOwner={isOwner}
          sessions={sessions}
          faehrteAn={zeigtFaehrte}
          faehrtenStand={faehrtenStand}
          onChanged={faehrteGeaendert}
          onLoadOlder={showAllHistory ? null : loadOlderSessions}
          onUebungHinzufuegen={(datum) => oeffneEintragen(null, datum)}
          // Nur im sichtbaren Reiter: Im versteckten gälte das Feedback als
          // gesehen, und die Karte würde in einem 0x0-Container aufgebaut.
          fokusEintrag={frischGeladen && reiter === "tagebuch" ? eintragId : null}
          gesehenBeiStart={gesehenBeiStart}
          onGesehen={onGesehen}
        />
      </div>

      {zeigtGesundheit && (
        <div role="tabpanel" id={reiterPanelId("gesundheit")} aria-labelledby={reiterTabId("gesundheit")} hidden={reiter !== "gesundheit"}>
          <GesundheitTab dog={dog} goals={goals ?? []} aktiv={reiter === "gesundheit"} onChanged={loadAll} />
        </div>
      )}

      <EintragenSheet
        open={eintragenOffen}
        onOpenChange={setEintragenOffen}
        dogId={id}
        hunde={sheetHunde}
        // Was die Seite von diesem Hund schon weiß: Das Fenster lädt es nicht
        // noch einmal (und widerspricht ihr so nie).
        vorab={{ dogId: id, sports: angebotene, goals, sessions }}
        vorgabePlan={eintragenPlan}
        startDatum={eintragenDatum}
        vorgabeEntwurf={eintragenEntwurf}
        darfMerken={isOwner}
        onSaved={handleTrainingSaved}
      />

      {isOwner && (
        <MerkenSheet
          open={merkenOffen}
          onOpenChange={setMerkenOffen}
          dogId={id}
          hunde={[dog]}
          vorab={{ dogId: id, sports: angebotene, goals, sessions }}
          eintrag={merkenEintrag}
          // Offline liegt der Eintrag nur in der Warteschlange - ein Neuladen würde ihn nicht zeigen.
          onSaved={(offline) => {
            if (!offline) merkzettel.reload();
          }}
        />
      )}

      <DogActionsSheet
        dog={dog}
        goals={goals ?? []}
        isOwner={isOwner}
        owners={owners}
        currentUserId={user?.userId}
        open={menuOffen}
        onOpenChange={setMenuOffen}
        onEdit={() => setEditing(true)}
        onChanged={loadAll}
        onNeuerHund={() => setNeuerHundOffen(true)}
        archivierte={myDogs.filter((h) => h.archivedAt).length}
      />
      {isOwner && <NeuerHundSheet open={neuerHundOffen} onOpenChange={setNeuerHundOffen} onAngelegt={neuerHundAngelegt} />}
      {zeigtFaehrte && (
        <DogFaehrteSheet dogId={id} arten={arten} open={faehrteOffen} onOpenChange={setFaehrteOffen} onSaved={faehrteGeaendert} />
      )}
    </div>
  );
}
