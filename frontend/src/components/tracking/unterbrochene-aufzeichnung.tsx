"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { History } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import {
  aufzeichnungsEnde,
  markerAnzahl,
  schluesselVon,
  sicherungenAbonnieren,
  sicherungenAuflisten,
  sicherungenStand,
  sicherungLoeschen,
  sicherungSpeichern,
  wirdAngezeigt,
  type AufzeichnungsSicherung,
  type SpeicherErgebnis,
} from "@/lib/aufzeichnung-sicherung";
import { useRueckfrage } from "@/components/ui/rueckfrage";
import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";

function zeitpunkt(ms: number, ort: string) {
  const d = new Date(ms);
  const heute = new Date().toDateString() === d.toDateString();
  return heute
    ? d.toLocaleTimeString(ort, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString(ort, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/**
 * Eine Aufzeichnung, die nicht ordentlich beendet wurde - mit den drei
 * Auswegen: weitermachen, speichern, was da ist, oder verwerfen.
 *
 * Erscheint am Recorder selbst (dann mit "Weiter aufzeichnen") und im
 * Hinweis der App-Hülle (siehe UnterbrocheneAufzeichnungen).
 */
export function UnterbrocheneAufzeichnungKarte({
  sicherung,
  beschaeftigt = false,
  onFortsetzen,
  onSpeichern,
  onVerwerfen,
}: {
  sicherung: AufzeichnungsSicherung;
  beschaeftigt?: boolean;
  /** Fehlt, wo nicht an Ort und Stelle weitergemacht werden kann. */
  onFortsetzen?: () => void;
  onSpeichern: () => void;
  onVerwerfen: () => void;
}) {
  const t = useT();
  const rueckfrage = useRueckfrage();
  const ort = ortsformat(useSprache());
  const marker = markerAnzahl(sicherung);
  const faehrte = sicherung.art === "faehrte";
  const fortsetzen = sicherung.beendet ? undefined : onFortsetzen;

  return (
    <div
      role="status"
      className="flex w-full flex-col gap-2 rounded-lg border border-primary/40 bg-surface p-3"
    >
      <p className="flex items-center gap-2 font-medium">
        <History className="size-4 shrink-0 text-primary-text" />
        {faehrte ? (sicherung.trail ? t("Unterbrochener Trail") : sicherung.schweiss ? t("Unterbrochene Schweißfährte") : t("Unterbrochene Fährte")) : t("Unterbrochener Ablauf")}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("{von} bis {bis} · {punkte} Punkte", {
          von: zeitpunkt(sicherung.begonnen, ort),
          bis: zeitpunkt(aufzeichnungsEnde(sicherung), ort),
          punkte: sicherung.points.length - marker,
        })}
        {faehrte && ` · ${t("{anzahl} Marker", { anzahl: marker })}`}
      </p>
      <p className="text-sm">
        {sicherung.beendet
          ? t("Die Aufzeichnung ist beendet, aber noch nicht gespeichert. Auf diesem Gerät ist sie gesichert.")
          : t("Die Aufzeichnung wurde nicht beendet, ist aber auf diesem Gerät gesichert.")}
      </p>
      {/* Ohne Weiterknopf (Ablauf auf der Seite des Hundes) wüsste niemand, wo
          der Recorder steckt: in der aufgeklappten Tageskarte der Fährte. */}
      {!fortsetzen && !faehrte && !sicherung.beendet && (
        <p className="text-sm text-muted-foreground">
          {t("Zum Weitermachen den Tag der Fährte im Tagebuch aufklappen.")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {fortsetzen && (
          <Button size="sm" disabled={beschaeftigt} onClick={fortsetzen} className="coarse:min-h-11">
            {t("Weiter aufzeichnen")}
          </Button>
        )}
        <Button
          size="sm"
          variant={fortsetzen ? "outline" : "default"}
          disabled={beschaeftigt}
          onClick={onSpeichern}
          className="coarse:min-h-11"
        >
          {beschaeftigt ? t("Speichert…") : t("So speichern")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={beschaeftigt}
          onClick={async () => {
            if (await rueckfrage({ titel: t("Aufzeichnung verwerfen?"), text: t("Die gesicherten Punkte gehen verloren."), bestaetigen: t("Verwerfen"), gefaehrlich: true })) onVerwerfen();
          }}
          className="text-destructive hover:text-destructive coarse:min-h-11"
        >
          {t("Verwerfen")}
        </Button>
      </div>
    </div>
  );
}

/** Meldet das Ergebnis eines Speicherns - gemeinsam für Recorder und Hinweis. */
export function speicherErgebnisMelden(
  ergebnis: SpeicherErgebnis,
  t: ReturnType<typeof useT>,
  art: AufzeichnungsSicherung["art"],
) {
  const faehrte = art === "faehrte";
  if (ergebnis.ausgang === "gespeichert") {
    toast.success(faehrte ? t("Fährte gespeichert.") : t("Ablauf-Versuch gespeichert."));
  } else if (ergebnis.ausgang === "offline" && ergebnis.grund === "server") {
    toast.success(t("Server gerade nicht erreichbar – gespeichert, wird gleich automatisch nachgeschickt."));
  } else if (ergebnis.ausgang === "offline") {
    toast.success(
      faehrte
        ? t("Fährte offline gespeichert. Wird synchronisiert, sobald wieder Internet verfügbar ist.")
        : t("Ablauf-Versuch offline gespeichert. Wird synchronisiert, sobald wieder Internet verfügbar ist."),
    );
  } else {
    toast.error(ergebnis.meldung ?? t("Das hat nicht geklappt."), {
      description: t("Die Aufzeichnung bleibt auf diesem Gerät gesichert."),
    });
  }
}

/**
 * Hinweis in der App-Hülle auf unterbrochene Aufzeichnungen, die gerade kein
 * Recorder zeigt.
 *
 * Der typische Fall: iOS hat die App im Hintergrund beendet, beim nächsten
 * Öffnen startet sie auf der Startseite. Die Fährte ist gesichert - aber wer
 * weiß das, wenn er nicht auf die Hundeseite geht?
 */
export function UnterbrocheneAufzeichnungen() {
  const t = useT();
  const { user } = useAuth();
  const router = useRouter();
  const pfad = usePathname();
  const [beschaeftigt, setBeschaeftigt] = useState<string | null>(null);
  // Nur das Abonnement zählt: Es rendert neu, wenn eine Sicherung
  // verschwindet oder ein Recorder kommt oder geht. Die Liste selbst wird
  // dann frisch gelesen - wenige Einträge, das kostet nichts.
  useSyncExternalStore(sicherungenAbonnieren, sicherungenStand, () => 0);
  const offen = user
    ? sicherungenAuflisten(user.userId).filter((s) => !wirdAngezeigt(schluesselVon(s)))
    : [];

  if (offen.length === 0) return null;

  async function speichern(s: AufzeichnungsSicherung) {
    const schluessel = schluesselVon(s);
    setBeschaeftigt(schluessel);
    const ergebnis = await sicherungSpeichern(s, s.art === "faehrte" ? t("Fährte") : t("Ablauf-Versuch"));
    setBeschaeftigt(null);
    speicherErgebnisMelden(ergebnis, t, s.art);
  }

  return (
    <div className="mb-4 flex flex-col gap-3">
      {offen.map((s) => (
        <UnterbrocheneAufzeichnungKarte
          key={schluesselVon(s)}
          sicherung={s}
          beschaeftigt={beschaeftigt === schluesselVon(s)}
          // Weitermachen geht nur am Recorder. Liegt er auf einer anderen
          // Seite, führt der Knopf dorthin; auf dieser Seite ist er gerade
          // nicht zu sehen (etwa eine zugeklappte Einheit im Tagebuch) -
          // dann bleiben Speichern und Verwerfen (die Karte sagt, wo der
          // Recorder zu finden ist). Ausnahme die Fährte: Ihr Recorder steckt
          // im Fenster "Fährte legen" auf der Seite des Hundes, und das
          // Fragment öffnet es dort (die Seite hört auf Änderungen des
          // Fragments) - auch wenn sie auf der Startseite begonnen wurde.
          onFortsetzen={
            s.art === "faehrte"
              ? () => {
                  if (pfad === `/dogs/${s.dogId}`) window.location.hash = "faehrte-aufnehmen";
                  else router.push(`/dogs/${s.dogId}#faehrte-aufnehmen`);
                }
              : s.seite !== pfad
                ? () => router.push(s.seite)
                : undefined
          }
          onSpeichern={() => speichern(s)}
          onVerwerfen={() => sicherungLoeschen(schluesselVon(s))}
        />
      ))}
    </div>
  );
}
