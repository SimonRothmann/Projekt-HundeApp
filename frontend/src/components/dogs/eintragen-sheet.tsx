"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, CirclePause, History, Plus, StickyNote, X } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, istVoruebergehendUnerreichbar } from "@/lib/api";
import { kurzeHaptik } from "@/lib/haptik";
import { meldeGespeichert } from "@/lib/installations-moment";
import { enqueueRequest } from "@/lib/offline-queue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DogAvatar } from "@/components/dogs/dog-avatar";
import { ConditionPicker } from "@/components/dogs/condition-picker";
import { LocationTimeFields, type LocationValue } from "@/components/dogs/location-time-fields";
import { Abschnittsname } from "@/components/dogs/abschnittsname";
import { Chip } from "@/components/ui/chip";
import { EintragenFuss } from "@/components/dogs/eintragen-fuss";
import { EintragenSuche } from "@/components/dogs/eintragen-suche";
import { EintragenZeilen } from "@/components/dogs/eintragen-zeilen";
import { MerkenInhalt } from "@/components/dogs/merken-sheet";
import {
  baueNutzlast,
  datumFuerTag,
  freitextZeile,
  inhaltsSchluessel,
  istGueltig,
  istGueltigeDauer,
  istGueltigesDatum,
  katalogZeile,
  KEIN_ORT,
  langeNichtChips,
  letzteEinheit,
  loeseZeilenAuf,
  uhrzeitText,
  VORGABE_BEWERTUNG,
  vorbelegteDauer,
  vorbelegterOrt,
  wochenChips,
  zeileAusPlanItem,
  zeilenAusEinheit,
  zeilenSchluessel,
  zuletztChips,
  type Bewertung,
  type EintragZeile,
  type Tag,
  type Werte,
} from "@/lib/eintragen";
import type { EintragEntwurf } from "@/lib/probepruefung";
import { istPlanZielFehler, ohnePlanVerknuepfung } from "@/lib/trainingsplan";
import { REITER_PARAMETER } from "@/lib/hundeseite";
import { heuteIso, plusTage } from "@/lib/kalendertag";
import { aktuellePause } from "@/lib/pausen";
import { useSprache, useT } from "@/lib/i18n";
import { katalogName } from "@/lib/katalog-name";
import { ortsformat } from "@/lib/ortsformat";
import { fuerHeutigesTraining, hakeAn, type Ergaenzt } from "@/lib/merkzettel";
import { useMerkzettel } from "@/lib/use-merkzettel";
import { TEXTLAENGE } from "@/lib/textlaengen";
import { useAktuellerStandort } from "@/lib/use-aktueller-standort";
import {
  useEintragenDaten,
  EINSTIEG_UEBUNGEN,
  useEinstiegsUebungen,
  useUebungsKatalog,
  type EintragenVorab,
} from "@/lib/use-eintragen-daten";
import { speicherErgebnis } from "@/lib/speicher-ergebnis";
import { useTastatur } from "@/lib/use-tastatur";
import type { DogCondition, Dog, Exercise, GroupTrainingSession, MerkzettelEintrag, TrainingPlanItem, TrainingSession } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useGeradeAn } from "@/lib/use-gerade-an";
import { useEingabeSchutz } from "@/components/ui/eingabe-schutz";

/**
 * EIN Fenster zum Eintragen jedes Trainings - von der Startseite, von der
 * Hundeseite und aus jeder Planzeile. Ersetzt das lange Formular
 * (Datum, Dauer, Sportart, Übung, Bewertung, ... je Übung) durch das, was auf
 * dem Hundeplatz mit einer Hand gebraucht wird: Übungen antippen, speichern.
 *
 * Gleicher Eintrag wie zuvor (POST /api/trainings samt Zusammenführen am
 * selben Tag), gleiche Fehlerbehandlung, gleiche Offline-Warteschlange.
 *
 * Der Inhalt entsteht erst beim Öffnen und endet mit dem Schließen: Jedes
 * Öffnen beginnt sauber. Solange das Fenster offen ist, hält es seinen Stand
 * allein - die aufrufende Seite darf im Hintergrund neu laden (Props ändern
 * sich), ohne dass etwas Eingetipptes verloren geht.
 */
export function EintragenSheet({
  open,
  onOpenChange,
  dogId,
  hunde,
  vorab,
  termine,
  sportIdsJeHund,
  vorgabePlan,
  startDatum = null,
  vorgabeEntwurf = null,
  darfMerken = true,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Der Hund, für den das Fenster aufgeht. */
  dogId: string;
  /** Die Hunde, zwischen denen das Fenster wechseln lässt (eigene, aktive); darf nur den einen enthalten. */
  hunde: Dog[];
  /** Was die aufrufende Seite zu einem Hund schon weiß (Hundeseite); fehlt auf der Startseite. */
  vorab?: EintragenVorab | null;
  /** Die Gruppentermine des Nutzers ab heute, wo die Seite sie schon hat. */
  termine?: GroupTrainingSession[];
  /** Die Sportarten je Hund, wo die Seite sie schon hat (Startseite); damit filtert das Fenster auch offline. */
  sportIdsJeHund?: Record<string, string[]>;
  /** Eine Planübung, die schon gewählt sein soll (Antippen einer Planzeile). */
  vorgabePlan?: TrainingPlanItem | null;
  /** Eine Katalog-Übung, die schon gewählt sein soll ("Weiter mit" auf der Startseite). */
  /** Der Tag (JJJJ-MM-TT), auf dem das Fenster aufgeht - z. B. "Übung hinzufügen" an einem Tag des Tagebuchs; sonst heute. */
  startDatum?: string | null;
  /** Schon ausgefüllte Übungen, Notiz und Dauer (Probeprüfung, Laufschema, geführtes Training). */
  vorgabeEntwurf?: EintragEntwurf | null;
  /**
   * Ob der Merkzettel des Hundes zugänglich ist (nur Besitzer:innen; betreuende Trainer:innen tragen ein,
   * merken aber nicht). Die Startseiten kennen nur eigene Hunde und lassen es bei ja.
   */
  darfMerken?: boolean;
  /** offline = true: nur in die Warteschlange geschrieben - die Seite soll NICHT neu vom Server laden. */
  onSaved: (offline: boolean) => Promise<void>;
}) {
  const t = useT();
  // Ein Tipp daneben oder Escape verwirft nichts Eingetragenes; Schließen geht dann über das X.
  const schutz = useEingabeSchutz(open, onOpenChange);
  const tastatur = useTastatur(open);

  return (
    <Sheet
      open={open}
      onOpenChange={schutz.onOpenChange}
    >
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className={cn("max-h-[92dvh] gap-0 overflow-hidden rounded-t-xl p-0", tastatur.hoehe !== null && "transition-none")}
        // Bei offener Tastatur (iPhone): über die Tastatur rücken und auf den
        // sichtbaren Bereich schrumpfen - sonst läge der Speichern-Knopf dahinter.
        style={tastatur.hoehe !== null ? { bottom: tastatur.unten, maxHeight: tastatur.hoehe - 8 } : undefined}
      >
        <EintragenInhalt
          startHund={dogId}
          hunde={hunde}
          vorab={vorab ?? null}
          termine={termine}
          sportIdsJeHund={sportIdsJeHund}
          vorgabePlan={vorgabePlan ?? null}
          startDatum={startDatum}
          vorgabeEntwurf={vorgabeEntwurf}
          darfMerken={darfMerken}
          onEntwurf={schutz.meldeEntwurf}
          onClose={() => onOpenChange(false)}
          onSaved={onSaved}
        />
        <SheetDescription className="sr-only">{t("Übungen antippen und speichern.")}</SheetDescription>
      </SheetContent>
    </Sheet>
  );
}

/** Lässt das Notizfeld mit dem Inhalt wachsen (bis zur Höchsthöhe), statt einzeilig zu quetschen. */
function waechst(feld: HTMLTextAreaElement) {
  feld.style.height = "auto";
  feld.style.height = `${Math.min(feld.scrollHeight, 200)}px`;
}

type Ansicht = "haupt" | "suche" | "ort" | "merken";

function EintragenInhalt({
  startHund,
  hunde,
  vorab,
  termine,
  sportIdsJeHund,
  vorgabePlan,
  startDatum,
  vorgabeEntwurf,
  darfMerken,
  onEntwurf,
  onClose,
  onSaved,
}: {
  startHund: string;
  hunde: Dog[];
  vorab: EintragenVorab | null;
  termine: GroupTrainingSession[] | undefined;
  sportIdsJeHund: Record<string, string[]> | undefined;
  vorgabePlan: TrainingPlanItem | null;
  startDatum: string | null;
  vorgabeEntwurf: EintragEntwurf | null;
  darfMerken: boolean;
  /** Meldet der Hülle, ob schon etwas eingetragen ist (dann verwirft ein Tipp daneben das Fenster nicht). */
  onEntwurf: (vorhanden: boolean) => void;
  onClose: () => void;
  onSaved: (offline: boolean) => Promise<void>;
}) {
  const t = useT();
  const sprache = useSprache();
  const router = useRouter();

  const [hundId, setHundId] = useState(startHund);
  const [hundWahl, setHundWahl] = useState(false);
  // Mit Startdatum (Tag aus dem Tagebuch) geht das Fenster auf genau diesem Tag auf.
  const [tag, setTag] = useState<Tag>(() =>
    startDatum === null || startDatum === heuteIso() ? "heute" : startDatum === plusTage(heuteIso(), -1) ? "gestern" : "anderer",
  );
  const [anderesDatum, setAnderesDatum] = useState(() => startDatum ?? plusTage(heuteIso(), -2));
  const [zeilen, setZeilen] = useState<EintragZeile[]>(() =>
    vorgabeEntwurf ? vorgabeEntwurf.zeilen : vorgabePlan ? [zeileAusPlanItem(vorgabePlan)] : [],
  );
  const [bewertung, setBewertung] = useState<Bewertung>(VORGABE_BEWERTUNG);
  const [offeneDetails, setOffeneDetails] = useState<ReadonlySet<string>>(new Set());
  const [ansicht, setAnsicht] = useState<Ansicht>("haupt");
  // Mit einer mitgebrachten Notiz gleich offen: Sie soll man sehen, bevor man speichert.
  const [mehrOffen, setMehrOffen] = useState(!!vorgabeEntwurf?.notiz);
  // Wenig Höhe (kleines Telefon, große Schrift): Der feste Fuß nähme fast die Hälfte
  // ein. Dann rollen Uhrzeit, Ort, Dauer und "Mehr" mit dem Inhalt, nur "Speichern"
  // bleibt fest. Einmal beim Öffnen gemessen: Die Tastatur verkleinert die Höhe
  // später, und ein Umschalten mitten im Tippen nähme dem Dauer-Feld den Fokus.
  const [wenigHoehe] = useState(
    () => typeof window !== "undefined" && window.innerHeight / parseFloat(getComputedStyle(document.documentElement).fontSize) < 32,
  );
  const [verfassung, setVerfassung] = useState<DogCondition | null>(null);
  const [notiz, setNotiz] = useState(vorgabeEntwurf?.notiz ?? "");
  const [speichert, setSpeichert] = useState(false);
  // Die Rückfrage "Entwurf verwerfen?" nach einem Tipp auf das X.
  const [verwerfenFrage, setVerwerfenFrage] = useState(false);
  // Die Vorschläge laden zu lange: Dann wartet das Fenster nicht länger darauf (schlechtes Netz auf dem Platz).
  const [ungeduldig, setUngeduldig] = useState(false);
  // Gemerktes fürs heutige Training: welche Einträge angehakt sind und welche Übungszeilen das Anhaken ergänzt hat.
  const [angehakt, setAngehakt] = useState<ReadonlySet<string>>(new Set());
  const [ergaenzt, setErgaenzt] = useState<Ergaenzt>({});
  // Einmal beim Öffnen: "Heute 16:40" soll nicht unter dem Finger weiterzählen.
  const [uhrBeimOeffnen] = useState(() => uhrzeitText());

  // Dauer, Uhrzeit und Ort stehen NICHT als Zustand, solange niemand sie
  // angefasst hat: Sie ergeben sich aus den Daten des Hundes (letzte Einheit,
  // Gruppentermin), die erst Sekunden nach dem Öffnen da sein können. Eine
  // Eingabe (…Wahl) überstimmt sie dann - und nur eine Eingabe.
  const [dauerWahl, setDauerWahl] = useState<number | null>(vorgabeEntwurf?.dauer ?? null);
  const [uhrzeitWahl, setUhrzeitWahl] = useState<string | null>(null);
  const [ortWahl, setOrtWahl] = useState<LocationValue | null>(null);

  const daten = useEintragenDaten(hundId, vorab, termine, sportIdsJeHund?.[hundId]);
  // Der Merkzettel des Hundes; ohne Netz bleibt er leer - dann fehlt nur die Karte. Trainer:innen fragen ihn gar nicht erst ab.
  const merkzettel = useMerkzettel(hundId, darfMerken);
  const gemerkt = useMemo(() => fuerHeutigesTraining(merkzettel.eintraege), [merkzettel.eintraege]);
  const katalog = useUebungsKatalog(daten.sports);

  const datum = datumFuerTag(tag, anderesDatum);
  // Solange die letzten Einheiten fehlen, steht die Dauer noch nicht fest: Sie wird nicht als 30 gezeigt, um dann auf 40 zu springen.
  const laedt = daten.vorschlaegeLaden && !ungeduldig;
  const dauerLaedt = laedt && dauerWahl === null;
  const dauer = dauerWahl ?? vorbelegteDauer(daten.sessions);
  const uhrzeit = uhrzeitWahl ?? (tag === "heute" ? uhrBeimOeffnen : "");
  const vorOrt = useMemo(
    () => vorbelegterOrt(daten.sessions, daten.termine, datum),
    [daten.sessions, daten.termine, datum],
  );
  const ort = ortWahl ?? vorOrt ?? KEIN_ORT;
  const hatOrt = ort.locationName.trim() !== "" || (ort.latitude !== null && ort.longitude !== null);
  const standort = useAktuellerStandort(ort, setOrtWahl);

  const aufgeloest = useMemo(
    () => loeseZeilenAuf(zeilen, bewertung, daten.goals, datum),
    [zeilen, bewertung, daten.goals, datum],
  );
  const anzahl = aufgeloest.filter((a) => istGueltig(a.zeile)).length;
  // Ausgefüllt geöffnet (geführtes Training, Laufschema, Probeprüfung): Vorschläge schöben die Bewertungen aus dem Bild.
  const schonGewaehlt = !!vorgabeEntwurf && aufgeloest.length > 0;

  // "Mehr" liegt im Fuß, was es aufklappt im Inhalt darüber: ins Bild holen,
  // sonst tippt man und sieht nichts geschehen.
  const mehrRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mehrOffen) mehrRef.current?.scrollIntoView({ block: "nearest" });
  }, [mehrOffen]);

  const hatEntwurf = zeilen.length > 0 || notiz !== "" || verfassung !== null;
  // Die Merken-Ansicht liegt im selben Fenster: Ihr Text zählt genauso als Entwurf.
  const [merkenEntwurf, setMerkenEntwurf] = useState(false);
  useEffect(() => {
    onEntwurf(hatEntwurf || merkenEntwurf);
  }, [onEntwurf, hatEntwurf, merkenEntwurf]);

  useEffect(() => {
    if (!daten.vorschlaegeLaden) return;
    const timer = setTimeout(() => setUngeduldig(true), 5000);
    return () => clearTimeout(timer);
  }, [daten.vorschlaegeLaden, hundId]);

  const gewaehlt = useMemo(() => new Set(zeilen.map(zeilenSchluessel)), [zeilen]);
  const wochen = useMemo(() => wochenChips(daten.goals), [daten.goals]);
  const letzte = useMemo(() => letzteEinheit(daten.sessions), [daten.sessions]);
  const zuletzt = useMemo(
    () => zuletztChips(daten.sessions, new Set(wochen.map((c) => inhaltsSchluessel(c.item.exerciseId, c.name)))),
    [daten.sessions, wochen],
  );
  const langeNicht = useMemo(
    () =>
      langeNichtChips(
        daten.verlauf,
        new Set([
          ...wochen.map((c) => inhaltsSchluessel(c.item.exerciseId, c.name)),
          ...zuletzt.map((c) => inhaltsSchluessel(c.exerciseId, c.name)),
        ]),
      ),
    [daten.verlauf, wochen, zuletzt],
  );
  const uebungen = useMemo(() => {
    const karte = new Map<string, Exercise>();
    for (const liste of Object.values(katalog)) for (const uebung of liste) karte.set(uebung.id, uebung);
    return karte;
  }, [katalog]);
  const ohneVorschlaege = wochen.length === 0 && !letzte && zuletzt.length === 0;
  const einstieg = useEinstiegsUebungen(hundId, daten.sports, ohneVorschlaege && !laedt);

  // ---- Zeilen ----

  /** Wählt eine Übung ab, wenn sie schon gewählt ist, sonst hinzu: Chips sind Schalter. */
  function schalte(schluessel: string, neu: () => EintragZeile) {
    setZeilen((vorher) =>
      vorher.some((zeile) => zeilenSchluessel(zeile) === schluessel)
        ? vorher.filter((zeile) => zeilenSchluessel(zeile) !== schluessel)
        : [...vorher, neu()],
    );
  }

  function wieBeimLetztenMal() {
    if (!letzte) return;
    setZeilen((vorher) => {
      const daraus = zeilenAusEinheit(letzte);
      const da = new Set(vorher.map(zeilenSchluessel));
      // Wie die anderen Chips ein Schalter: Ist schon alles gewählt, nimmt der
      // zweite Tipp die Übungen der Einheit wieder heraus.
      if (daraus.every((zeile) => da.has(zeilenSchluessel(zeile)))) {
        const raus = new Set(daraus.map(zeilenSchluessel));
        return vorher.filter((zeile) => !raus.has(zeilenSchluessel(zeile)));
      }
      // Nur, was noch fehlt - auch innerhalb der Einheit nichts doppelt.
      const neu = daraus.filter((zeile) => {
        const schluessel = zeilenSchluessel(zeile);
        if (da.has(schluessel)) return false;
        da.add(schluessel);
        return true;
      });
      return [...vorher, ...neu];
    });
  }

  function aendereZeile(schluessel: string, aenderung: Partial<EintragZeile>) {
    setZeilen((vorher) => vorher.map((zeile) => (zeile.schluessel === schluessel ? { ...zeile, ...aenderung } : zeile)));
  }

  function aendereWerte(schluessel: string, aenderung: Partial<Werte>) {
    const aktuell = aufgeloest.find((a) => a.zeile.schluessel === schluessel);
    if (!aktuell) return;
    aendereZeile(schluessel, { eigeneWerte: { rating: aktuell.rating, success: aktuell.success, ...aenderung } });
  }

  function entferneZeile(schluessel: string) {
    setZeilen((vorher) => vorher.filter((zeile) => zeile.schluessel !== schluessel));
    setOffeneDetails((vorher) => new Set([...vorher].filter((offen) => offen !== schluessel)));
  }

  /**
   * Hakt einen Eintrag vom Merkzettel an oder ab. Beim Anhaken erscheint seine Übung als Zeile im Fenster -
   * sichtbar, bevor gespeichert wird - sofern sie nicht schon darin steht.
   */
  function hakeEintragAn(eintrag: MerkzettelEintrag, an: boolean) {
    const jetzt = gemerkt.filter((e) => angehakt.has(e.id));
    const neu = hakeAn(zeilen, ergaenzt, eintrag, an, jetzt);
    setZeilen(neu.zeilen);
    setErgaenzt(neu.ergaenzt);
    setAngehakt((vorher) => {
      const menge = new Set(vorher);
      if (an) menge.add(eintrag.id);
      else menge.delete(eintrag.id);
      return menge;
    });
  }

  function waehleHund(neu: string) {
    setHundId(neu);
    setHundWahl(false);
    setUngeduldig(false);
    // Der Merkzettel gehört zum Hund.
    setAngehakt(new Set());
    setErgaenzt({});
    // Das ausdrücklich gewählte Plan-Ziel gehört zum Plan des vorigen Hundes.
    setZeilen((vorher) => vorher.map((zeile) => ({ ...zeile, vorgabePlan: null, planGeloest: false })));
  }

  // ---- Speichern ----

  async function speichern() {
    if (aufgeloest.filter((a) => istGueltig(a.zeile)).length === 0) {
      toast.error(t("Mindestens eine Übung auswählen oder eintragen."));
      return;
    }
    if (!istGueltigesDatum(datum)) {
      toast.error(t("Bitte einen Tag wählen, der nicht in der Zukunft liegt."));
      return;
    }
    if (!istGueltigeDauer(dauer)) {
      toast.error(t("Die Dauer muss in ganzen Minuten angegeben sein."));
      return;
    }

    const nutzlast = {
      ...baueNutzlast({
        dogId: hundId,
        datum,
        dauer,
        notiz,
        ohneBelohnung: vorgabeEntwurf?.ohneBelohnung,
        uhrzeit,
        ort,
        verfassung,
        zeilen: aufgeloest,
      }),
      // Der Server hakt sie mit dem Training ab - auch aus der Warteschlange, ohne dass das Gerät die Kennung des Trainings kennt.
      erledigteMerkzettelIds: gemerkt.filter((e) => angehakt.has(e.id)).map((e) => e.id),
      // Kennung dieser Anfrage: Schickt die Warteschlange sie noch einmal (Antwort ging verloren), legt der Server nichts doppelt an.
      clientRequestId: crypto.randomUUID(),
    };

    setSpeichert(true);
    try {
      let gespeichert: TrainingSession;
      try {
        gespeichert = await api.post<TrainingSession>("/api/trainings", nutzlast);
      } catch (err) {
        // Das automatisch gesetzte Plan-Ziel gibt es nicht mehr (Plan woanders
        // neu erzeugt): ohne Verknüpfung speichern statt das Training zu verlieren.
        const ohne = istPlanZielFehler(err) ? ohnePlanVerknuepfung(nutzlast) : null;
        if (ohne === null) throw err;
        gespeichert = await api.post<TrainingSession>("/api/trainings", ohne);
      }
      kurzeHaptik();
      meldeGespeichert();
      const ergebnis = speicherErgebnis(daten.sessions, gespeichert, heuteIso());
      const name = { hund: hunde.find((h) => h.id === hundId)?.name ?? "" };
      toast.success(t("Training gespeichert."), {
        description:
          ergebnis === null
            ? undefined
            : ergebnis.art === "erstes"
              ? t("Das erste Training mit {hund} steht im Tagebuch.", name)
              : ergebnis.art === "stufe"
                ? t("{uebung} lief zweimal hintereinander gut. Bereit für die nächste Stufe: „Training starten“ sagt dir, wie.", {
                    uebung: katalogName({ name: ergebnis.uebung.exerciseName, nameEn: ergebnis.uebung.exerciseNameEn }, sprache),
                  })
              : ergebnis.art === "besser"
                ? t("{uebung} lief besser als beim letzten Mal.", {
                    uebung: katalogName({ name: ergebnis.uebung.exerciseName, nameEn: ergebnis.uebung.exerciseNameEn }, sprache),
                  })
              : ergebnis.trainings === 1
                ? t("Diese Woche mit {hund}: 1 Training, {minuten} Minuten.", { ...name, minuten: ergebnis.minuten })
                : t("Diese Woche mit {hund}: {n} Trainings, {minuten} Minuten.", { ...name, n: ergebnis.trainings, minuten: ergebnis.minuten }),
        action: {
          label: t("Ansehen"),
          onClick: () => router.push(`/dogs/${hundId}?${REITER_PARAMETER}=tagebuch&eintrag=${gespeichert.id}`),
        },
      });
      onClose();
      await onSaved(false);
    } catch (err) {
      if (err instanceof ApiError && !istVoruebergehendUnerreichbar(err)) {
        toast.error(err.message);
        return;
      }
      // Kein HTTP-Fehler vom Server, sondern ein Netzwerkfehler (offline) oder
      // ein Server, der gerade neu startet (502/503) - siehe
      // PRODUCT_REQUIREMENTS.md "Offline": Training ohne Internet erfassen.
      try {
        await enqueueRequest({ path: "/api/trainings", method: "POST", body: nutzlast, label: t("Training") });
      } catch {
        // Auch die Warteschlange ist nicht erreichbar: das Fenster bleibt offen,
        // damit die Eingabe nicht verloren geht.
        toast.error(t("Training konnte nicht gespeichert werden."));
        return;
      }
      toast.success(
        err instanceof ApiError
          ? t("Server gerade nicht erreichbar – gespeichert, wird gleich automatisch nachgeschickt.")
          : t("Offline gespeichert. Wird synchronisiert, sobald wieder Internet verfügbar ist."),
      );
      onClose();
      await onSaved(true);
    } finally {
      setSpeichert(false);
    }
  }

  // ---- Anzeige ----

  const ortSprache = ortsformat(sprache);
  const tagText =
    tag === "heute"
      ? t("Heute")
      : tag === "gestern"
        ? t("Gestern")
        : /^\d{4}-\d{2}-\d{2}$/.test(anderesDatum)
          ? new Date(anderesDatum + "T12:00:00").toLocaleDateString(ortSprache, { day: "numeric", month: "numeric", year: "numeric" })
          : t("Anderer Tag");
  const kontext = [[tagText, uhrzeit].filter(Boolean).join(" "), ort.locationName.trim()].filter(Boolean).join(" · ");
  const hund = hunde.find((h) => h.id === hundId);
  const kannWechseln = hunde.length > 1 && hunde.some((h) => h.id === hundId);

  // Das X verwirft einen Entwurf nicht stillschweigend: erst die Rückfrage im Fenster selbst.
  const titel = (
    <>
      <SheetHeader className="shrink-0 flex-row items-center justify-between gap-2 p-4 pb-2">
        <SheetTitle className="text-lg">
          {ansicht === "suche" ? t("Übung wählen") : ansicht === "ort" ? t("Ort & Uhrzeit") : t("Training eintragen")}
        </SheetTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label={t("Schließen")}
          onClick={() => (hatEntwurf ? setVerwerfenFrage(true) : onClose())}
        >
          <X className="size-5" />
        </Button>
      </SheetHeader>
      {verwerfenFrage && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 px-4 pb-2">
          {/* Ohne min-w-0: Sonst schrumpft die Frage bei großer Schrift auf null und läuft in die Knöpfe; so rutschen die Knöpfe in die nächste Zeile. */}
          <p className="flex-1 text-sm font-medium">{t("Entwurf verwerfen?")}</p>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => setVerwerfenFrage(false)} autoFocus>
            {t("Weiter bearbeiten")}
          </Button>
          <Button type="button" variant="destructive" className="min-h-11" onClick={onClose}>
            {t("Verwerfen")}
          </Button>
        </div>
      )}
    </>
  );

  if (ansicht === "suche") {
    return (
      <>
        {titel}
        <EintragenSuche
          sports={daten.sports}
          katalog={katalog}
          gewaehlt={gewaehlt}
          offline={daten.offline}
          onWaehle={(uebung) => {
            setZeilen((vorher) =>
              vorher.some((zeile) => zeilenSchluessel(zeile) === inhaltsSchluessel(uebung.id, uebung.name))
                ? vorher
                : [...vorher, katalogZeile(uebung)],
            );
            setAnsicht("haupt");
          }}
          onFreitext={(text) => {
            setZeilen((vorher) => [...vorher, freitextZeile(text)]);
            setAnsicht("haupt");
          }}
          onZurueck={() => setAnsicht("haupt")}
        />
      </>
    );
  }

  if (ansicht === "merken") {
    return (
      <MerkenInhalt
        startHund={hundId}
        hunde={hund ? [hund] : []}
        vorab={vorab}
        eintrag={null}
        onEntwurf={setMerkenEntwurf}
        onClose={() => {
          setMerkenEntwurf(false);
          setAnsicht("haupt");
        }}
        onSaved={(offline) => {
          if (!offline) merkzettel.reload();
        }}
      />
    );
  }

  if (ansicht === "ort") {
    return (
      <>
        {titel}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4 [&_input]:h-11">
          <LocationTimeFields
            idPrefix="eintragen"
            time={uhrzeit}
            onTimeChange={setUhrzeitWahl}
            location={ort}
            onLocationChange={setOrtWahl}
          />
          <p className="text-xs text-muted-foreground">{t("Mit Ort und Uhrzeit wird das Wetter automatisch ermittelt.")}</p>
          {(uhrzeit || hatOrt) && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 self-start"
              onClick={() => {
                setUhrzeitWahl("");
                setOrtWahl(KEIN_ORT);
              }}
            >
              {t("Ort & Zeit wieder entfernen")}
            </Button>
          )}
        </div>
        <div className="shrink-0 border-t border-surface-border bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button type="button" className="h-12 w-full text-base font-semibold" onClick={() => setAnsicht("haupt")}>
            {t("Fertig")}
          </Button>
        </div>
      </>
    );
  }

  const fuss = {
    dauer,
    dauerLaedt,
    onDauer: setDauerWahl,
    kontext,
    hatOrt,
    standortLaeuft: standort.laeuft,
    onOrtBearbeiten: () => setAnsicht("ort"),
    onStandort: standort.ermitteln,
    mehrOffen,
    onMehr: () => setMehrOffen((offen) => !offen),
    anzahl,
    speichert,
    onSpeichern: speichern,
  };

  return (
    <>
      {titel}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
        {/* Hund und Tag */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {hund &&
              (kannWechseln ? (
                <Chip aria-expanded={hundWahl} onClick={() => setHundWahl((offen) => !offen)} className="pl-1.5">
                  <DogAvatar dogId={hund.id} hasImage={hund.hasImage} name={hund.name} className="size-7" iconClassName="size-4" />
                  <span className="min-w-0 truncate font-medium">{hund.name}</span>
                  <ChevronDown className={cn("size-4 shrink-0 transition-transform", hundWahl && "rotate-180")} aria-hidden />
                </Chip>
              ) : (
                <span className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 rounded-full border border-input py-1.5 pr-3.5 pl-1.5 text-sm">
                  <DogAvatar dogId={hund.id} hasImage={hund.hasImage} name={hund.name} className="size-7" iconClassName="size-4" />
                  <span className="min-w-0 truncate font-medium">{hund.name}</span>
                </span>
              ))}
            <div role="group" aria-label={t("Tag")} className="flex flex-wrap gap-2">
              <Chip gewaehlt={tag === "heute"} onClick={() => setTag("heute")}>
                {t("Heute")}
              </Chip>
              <Chip gewaehlt={tag === "gestern"} onClick={() => setTag("gestern")}>
                {t("Gestern")}
              </Chip>
              <Chip gewaehlt={tag === "anderer"} onClick={() => setTag("anderer")}>
                {t("Anderer Tag")}
              </Chip>
            </div>
          </div>
          {hundWahl && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("Hund wählen")}>
              {hunde.map((h) => (
                <Chip key={h.id} gewaehlt={h.id === hundId} className="pl-1.5" onClick={() => waehleHund(h.id)}>
                  <DogAvatar dogId={h.id} hasImage={h.hasImage} name={h.name} className="size-7" iconClassName="size-4" />
                  <span className="min-w-0 truncate">{h.name}</span>
                </Chip>
              ))}
            </div>
          )}
          {tag === "anderer" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eintragen-datum" className="text-xs text-muted-foreground">
                {t("Datum")}
              </Label>
              <Input
                id="eintragen-datum"
                type="date"
                max={heuteIso()}
                value={anderesDatum}
                onChange={(e) => setAnderesDatum(e.target.value)}
                className="h-11 min-w-0"
              />
            </div>
          )}
          {wenigHoehe && <EintragenFuss {...fuss} nur="kontext" />}
        </div>

        {/* Kein Sperren: In einer Pause ist leichtes Training oder Physio üblich. Nur ein Hinweis. */}
        {hund && aktuellePause(hund) && (
          <p role="status" className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            <CirclePause className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {t("{hund} pausiert gerade. Du kannst trotzdem etwas eintragen, zum Beispiel leichtes Training oder Physio.", { hund: hund.name })}
            </span>
          </p>
        )}

        {daten.offline && <p className="text-sm text-muted-foreground">{t("Offline - nur freie Eingabe")}</p>}

        {gemerkt.length > 0 && (
          <section className="flex flex-col gap-2 rounded-lg border border-surface-border p-3" aria-labelledby="eintragen-gemerkt">
            <Abschnittsname id="eintragen-gemerkt">{t("Gemerkt fürs heutige Training")}</Abschnittsname>
            <ul className="flex flex-col">
              {gemerkt.map((eintrag) => {
                const an = angehakt.has(eintrag.id);
                return (
                  <li key={eintrag.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={an}
                      onClick={() => hakeEintragAn(eintrag, !an)}
                      className="flex min-h-11 w-full min-w-0 items-start gap-3 rounded-md py-1.5 text-left"
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border",
                          an ? "border-primary bg-primary text-primary-foreground" : "border-input",
                        )}
                      >
                        <GemerktHaken an={an} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm [overflow-wrap:anywhere]">{eintrag.text}</span>
                        {/* Nur, wenn die Übung etwas anderes sagt als der Text (der Text beginnt oft mit ihrem Namen). */}
                        {eintrag.exerciseName && eintrag.exerciseName !== eintrag.text && (
                          <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            {katalogName({ name: eintrag.exerciseName, nameEn: eintrag.exerciseNameEn }, sprache)}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted-foreground">{t("Angehakte werden mit dem Training abgehakt, ihre Übung kommt dazu.")}</p>
          </section>
        )}

        {/* Feste Höhe, solange Ziele und letzte Einheiten laden: nichts darunter rutscht, wenn die Chips kommen. */}
        {laedt && !schonGewaehlt && <div role="status" className="h-24 shrink-0 animate-pulse rounded-lg bg-muted" aria-label={t("Lädt…")} />}

        {!schonGewaehlt && wochen.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="eintragen-woche">
            <Abschnittsname id="eintragen-woche">{t("Diese Woche")}</Abschnittsname>
            <div className="flex flex-wrap gap-2">
              {wochen.map(({ item, name, nameEn, erledigt, ziel }) => {
                const schluessel = inhaltsSchluessel(item.exerciseId, name);
                return (
                  <Chip key={item.id} gewaehlt={gewaehlt.has(schluessel)} onClick={() => schalte(schluessel, () => zeileAusPlanItem(item))}>
                    <span className="min-w-0">{katalogName({ name, nameEn }, sprache)}</span>
                    <span className={cn("shrink-0 tabular-nums", !gewaehlt.has(schluessel) && "text-muted-foreground")}>
                      {erledigt}/{ziel}
                    </span>
                  </Chip>
                );
              })}
            </div>
          </section>
        )}

        {!schonGewaehlt && (letzte || zuletzt.length > 0) && (
          <section className="flex flex-col gap-2" aria-labelledby="eintragen-zuletzt">
            <Abschnittsname id="eintragen-zuletzt">{t("Zuletzt geübt")}</Abschnittsname>
            <div className="flex flex-wrap gap-2">
              {letzte && (
                <Chip
                  gewaehlt={zeilenAusEinheit(letzte).every((zeile) => gewaehlt.has(zeilenSchluessel(zeile)))}
                  onClick={wieBeimLetztenMal}
                >
                  <History className="size-4 shrink-0" aria-hidden />
                  {t("Wie beim letzten Mal ({anzahl})", { anzahl: letzte.exercises.length })}
                </Chip>
              )}
              {zuletzt.map(({ exerciseId, name, nameEn }) => {
                const schluessel = inhaltsSchluessel(exerciseId, name);
                return (
                  <Chip
                    key={schluessel}
                    gewaehlt={gewaehlt.has(schluessel)}
                    onClick={() => schalte(schluessel, () => (exerciseId ? katalogZeile({ id: exerciseId, name, nameEn }) : freitextZeile(name)))}
                  >
                    {katalogName({ name, nameEn }, sprache)}
                  </Chip>
                );
              })}
            </div>
          </section>
        )}

        {!schonGewaehlt && einstieg?.map(({ sportId, pruefung, exerciseIds }) => {
          const liste = exerciseIds
            .map((id) => uebungen.get(id))
            .filter((u): u is Exercise => !!u && u.sportId === sportId)
            .slice(0, EINSTIEG_UEBUNGEN);
          return liste.length === 0 ? null : (
            <section key={sportId} className="flex flex-col gap-2" aria-labelledby={`eintragen-einstieg-${sportId}`}>
              <Abschnittsname id={`eintragen-einstieg-${sportId}`}>{t("Für den Einstieg: {pruefung}", { pruefung: katalogName(pruefung, sprache) })}</Abschnittsname>
              <div className="flex flex-wrap gap-2">
                {liste.map((uebung) => (
                  <Chip
                    key={uebung.id}
                    gewaehlt={gewaehlt.has(inhaltsSchluessel(uebung.id, uebung.name))}
                    onClick={() => schalte(inhaltsSchluessel(uebung.id, uebung.name), () => katalogZeile(uebung))}
                  >
                    {katalogName(uebung, sprache)}
                  </Chip>
                ))}
              </div>
            </section>
          );
        })}

        <Chip className="self-start border-dashed" onClick={() => setAnsicht("suche")}>
          <Plus className="size-4 shrink-0" aria-hidden />
          {t("Andere Übung")}
        </Chip>

        {/* Unter "Andere Übung": Der Verlauf kommt nach den anderen Vorschlägen und soll sie weder aufhalten noch verschieben. */}
        {!schonGewaehlt && !laedt && langeNicht.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="eintragen-lange-nicht">
            <Abschnittsname id="eintragen-lange-nicht">{t("Lange nicht geübt")}</Abschnittsname>
            <div className="flex flex-wrap gap-2">
              {langeNicht.map(({ exerciseId, name, nameEn, wochen: her }) => {
                const schluessel = inhaltsSchluessel(exerciseId, name);
                return (
                  <Chip
                    key={schluessel}
                    gewaehlt={gewaehlt.has(schluessel)}
                    onClick={() => schalte(schluessel, () => (exerciseId ? katalogZeile({ id: exerciseId, name, nameEn }) : freitextZeile(name)))}
                  >
                    <span className="min-w-0">{katalogName({ name, nameEn }, sprache)}</span>
                    <span className={cn("shrink-0 text-xs", !gewaehlt.has(schluessel) && "text-muted-foreground")}>
                      {t("vor {anzahl} Wochen", { anzahl: her })}
                    </span>
                  </Chip>
                );
              })}
            </div>
          </section>
        )}

        <EintragenZeilen
          zeilen={aufgeloest}
          bewertung={bewertung}
          onBewertung={setBewertung}
          offen={offeneDetails}
          onUmschalten={(schluessel) =>
            setOffeneDetails((vorher) => {
              const neu = new Set(vorher);
              if (!neu.delete(schluessel)) neu.add(schluessel);
              return neu;
            })
          }
          onAendere={aendereZeile}
          onWerte={aendereWerte}
          onNeutral={(schluessel) => aendereZeile(schluessel, { eigeneWerte: null })}
          onEntferne={entferneZeile}
          uebungen={uebungen}
          ohneVorschlaege={ohneVorschlaege}
          vorschlaegeLaden={laedt}
          schonBewertet={!!vorgabeEntwurf}
          verfassung={<ConditionPicker value={verfassung} onChange={setVerfassung} disabled={speichert} />}
        />

        {darfMerken && (
          <Chip className="self-start border-dashed" onClick={() => setAnsicht("merken")}>
            <StickyNote className="size-4 shrink-0" aria-hidden />
            {t("Fürs nächste Training merken")}
          </Chip>
        )}

        {mehrOffen && (
          <section ref={mehrRef} className="flex flex-col gap-2">
            <Label htmlFor="eintragen-notiz">{t("Notizen zum ganzen Training")}</Label>
            <textarea
              id="eintragen-notiz"
              rows={2}
              value={notiz}
              maxLength={TEXTLAENGE.trainingsNotiz}
              className="max-h-[200px] min-h-16 w-full min-w-0 resize-none rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 md:text-sm dark:bg-input/30 dark:focus-visible:ring-ring/50"
              onChange={(e) => {
                setNotiz(e.target.value);
                waechst(e.target);
              }}
            />
          </section>
        )}
      </div>

      <EintragenFuss {...fuss} nur={wenigHoehe ? "speichern" : undefined} />
    </>
  );
}

/** Eigene Komponente, weil der Haken in einer Liste steht: Ploppen nur beim Tipp, nicht beim Öffnen des Fensters. */
function GemerktHaken({ an }: { an: boolean }) {
  const plopp = useGeradeAn(an);
  return <Check className={cn("size-4", !an && "opacity-0", plopp && "motion-safe:animate-abhaken")} aria-hidden />;
}
