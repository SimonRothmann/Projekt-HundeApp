"use client";

import { useCallback, useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { TEXTLAENGE } from "@/lib/textlaengen";
import {
  BEREICHE,
  FARBEN,
  einbettCode,
  seitenAdresse,
  slugGueltig,
  slugVorschlag,
  type Bereich,
  type Farbe,
  type OeffentlicheSeiteEinstellungen,
} from "@/lib/oeffentliche-seite";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SchalterZeile } from "@/components/ui/switch";

/**
 * Abschnitt "Öffentliche Seite" der Verwaltung (OV1, Vorschau Vereinsleben): Seite an/aus, Adresse, Kontakt, was öffentlich
 * ist (Gruppen, Vereinstermine, Prüfungen) und der Code zum Einbetten in die Vereins-Webseite. Nur Verwaltung; sonst 404 - dann fehlt der Abschnitt.
 */
export function ClubOeffentlicheSeite({ clubId, clubName }: { clubId: string; clubName: string }) {
  const t = useT();
  const sprache = useSprache();
  const [daten, setDaten] = useState<OeffentlicheSeiteEinstellungen | null>(null);
  const [slug, setSlug] = useState("");
  const [kontakt, setKontakt] = useState("");
  const [speichert, setSpeichert] = useState(false);
  const [bereiche, setBereiche] = useState<Bereich[]>([...BEREICHE]);
  const [farbe, setFarbe] = useState<Farbe>("auto");
  const [mitSkript, setMitSkript] = useState(true);
  const [herkunft, setHerkunft] = useState("");

  const uebernehmen = useCallback((d: OeffentlicheSeiteEinstellungen) => {
    setDaten(d);
    setSlug(d.slug ?? "");
    setKontakt(d.kontakt ?? "");
  }, []);

  useEffect(() => {
    // Die Adresse dieser Dogity-Installation (Test oder Produktion) kennt nur der Browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHerkunft(window.location.origin);
    let aktuell = true;
    api
      .get<OeffentlicheSeiteEinstellungen>(`/api/clubs/${clubId}/oeffentlich`)
      .then((d) => aktuell && uebernehmen(d))
      .catch(() => {
        // Schalter aus oder kein Recht (404): kein Abschnitt, auch keine Fehlermeldung.
      });
    return () => {
      aktuell = false;
    };
  }, [clubId, uebernehmen]);

  if (!daten) return null;
  const code = daten.slug && herkunft ? einbettCode({ herkunft, slug: daten.slug, vereinsname: clubName, bereiche, farbe, mitSkript }) : "";

  async function speichern(aktiv: boolean) {
    const adresse = slug.trim().toLowerCase() || slugVorschlag(clubName);
    if (adresse && !slugGueltig(adresse)) {
      toast.error(t("Die Adresse darf nur aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen bestehen (3 bis 60 Zeichen)."));
      return;
    }
    setSpeichert(true);
    try {
      uebernehmen(await api.put<OeffentlicheSeiteEinstellungen>(`/api/clubs/${clubId}/oeffentlich`, { aktiv, slug: adresse || null, kontakt: kontakt.trim() || null }));
      toast.success(t("Gespeichert."));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  async function schalten(art: "gruppen" | "termine" | "pruefungen", id: string, oeffentlich: boolean) {
    try {
      await api.put(`/api/clubs/${clubId}/oeffentlich/${art}/${id}`, { oeffentlich });
      setDaten((d) => (d ? { ...d, [art]: d[art].map((x) => (x.id === id ? { ...x, oeffentlich } : x)) } : d));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Konnte nicht gespeichert werden."));
    }
  }

  async function kopieren() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t("Code kopiert."));
    } catch {
      toast.error(t("Code konnte nicht kopiert werden. Markiere ihn und kopiere ihn von Hand."));
    }
  }

  const zeit = (iso: string) => new Date(iso).toLocaleString(sprache, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
  const datum = (tag: string) => new Date(`${tag}T00:00:00Z`).toLocaleDateString(sprache, { dateStyle: "medium", timeZone: "UTC" });
  const vorschlag = slugVorschlag(clubName);

  return (
    <Card id="verein-oeffentlich" className="scroll-mt-20">
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe className="size-5 shrink-0" aria-hidden />
          {t("Öffentliche Seite")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("Eine kostenlose Seite für alle ohne Konto - auch zum Einbetten in die Webseite des Vereins. Gezeigt werden nur Zeiten, Orte und Anmeldelinks, nie Namen.")}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="oeffentlich-slug" className="text-sm font-medium">{t("Adresse")}</label>
          <Input
            id="oeffentlich-slug"
            value={slug}
            placeholder={vorschlag}
            maxLength={60}
            autoCapitalize="none"
            autoCorrect="off"
            onChange={(e) => setSlug(e.target.value)}
          />
          {(daten.slug || slug.trim() || vorschlag) && (
            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
              {seitenAdresse(herkunft, slug.trim().toLowerCase() || vorschlag)}
            </p>
          )}
          <label htmlFor="oeffentlich-kontakt" className="mt-2 text-sm font-medium">{t("Kontakt (optional)")}</label>
          <Input
            id="oeffentlich-kontakt"
            value={kontakt}
            maxLength={TEXTLAENGE.oeffentlichKontakt}
            placeholder={t("z. B. info@verein.de · Platz: Waldweg 3")}
            onChange={(e) => setKontakt(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {t("Nur Angaben, die öffentlich sein dürfen – keine privaten Kontaktdaten ohne Einverständnis.")}
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <SchalterZeile
            an={daten.aktiv}
            disabled={speichert}
            onChange={(an) => void speichern(an)}
            titel={t("Öffentliche Seite eingeschaltet")}
            beschreibung={daten.aktiv ? t("Jeder mit dem Link kann sie sehen. Änderungen erscheinen dort nach bis zu 5 Minuten.") : t("Ausgeschaltet: Die Adresse zeigt \"nicht öffentlich\".")}
          />
        </div>
        <Button variant="outline" className="self-start" disabled={speichert} onClick={() => void speichern(daten.aktiv)}>
          {t("Adresse und Kontakt speichern")}
        </Button>

        {daten.slug && (
          <>
            <Liste titel={t("Gruppen")} leer={t("Noch keine Gruppen.")}>
              {daten.gruppen.map((g) => (
                <SchalterZeile
                  key={g.id}
                  an={g.oeffentlich}
                  onChange={(an) => void schalten("gruppen", g.id, an)}
                  titel={g.name}
                  beschreibung={g.mitAnmeldung ? t("Kurs mit Anmeldung") : t("Trainingszeiten")}
                />
              ))}
            </Liste>
            <Liste titel={t("Vereinstermine")} leer={t("Keine kommenden Vereinstermine.")}>
              {daten.termine.map((x) => (
                <SchalterZeile key={x.id} an={x.oeffentlich} onChange={(an) => void schalten("termine", x.id, an)} titel={x.titel} beschreibung={zeit(x.startsAt)} />
              ))}
            </Liste>
            <Liste titel={t("Prüfungstermine")} leer={t("Keine kommenden Prüfungen.")}>
              {daten.pruefungen.map((x) => (
                <SchalterZeile key={x.id} an={x.oeffentlich} onChange={(an) => void schalten("pruefungen", x.id, an)} titel={x.ort} beschreibung={datum(x.datum)} />
              ))}
            </Liste>

            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">{t("In die Vereins-Webseite einbetten")}</h3>
              <fieldset className="flex flex-col">
                <legend className="sr-only">{t("Bereiche")}</legend>
                {BEREICHE.map((b) => (
                  <label key={b} className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={bereiche.includes(b)}
                      onChange={(e) => setBereiche((alt) => (e.target.checked ? [...alt, b] : alt.filter((x) => x !== b)))}
                    />
                    {{ training: t("Trainingszeiten"), kurse: t("Kurse"), termine: t("Vereinstermine"), pruefungen: t("Prüfungstermine") }[b]}
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("Darstellung")}>
                {FARBEN.map((f) => (
                  <Button key={f} type="button" variant={farbe === f ? "default" : "outline"} role="radio" aria-checked={farbe === f} onClick={() => setFarbe(f)}>
                    {{ auto: t("Automatisch"), hell: t("Hell"), dunkel: t("Dunkel") }[f]}
                  </Button>
                ))}
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5 accent-primary" checked={mitSkript} onChange={(e) => setMitSkript(e.target.checked)} />
                {t("Höhe automatisch anpassen (zusätzliche Skript-Zeile)")}
              </label>
              {bereiche.length === 0 || !daten.aktiv ? (
                <p className="text-sm text-muted-foreground">
                  {daten.aktiv ? t("Wähle mindestens einen Bereich.") : t("Schalte die öffentliche Seite ein, damit die Einbettung etwas zeigt.")}
                </p>
              ) : (
                <>
                  <textarea
                    readOnly
                    value={code}
                    rows={5}
                    aria-label={t("Einbettungs-Code")}
                    className="w-full min-w-0 rounded-md border border-input bg-transparent p-3 font-mono text-xs"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button className="self-start" onClick={() => void kopieren()}>{t("Code kopieren")}</Button>
                  <iframe
                    title={t("Vorschau")}
                    src={`${herkunft}/einbetten/${daten.slug}?zeige=${bereiche.join(",")}&farbe=${farbe}`}
                    className="h-72 w-full rounded-md border"
                    loading="lazy"
                  />
                </>
              )}
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                <li>{t("WordPress: Block \"Eigenes HTML\" hinzufügen und den Code einfügen.")}</li>
                <li>{t("Jimdo: Widget \"Widget/HTML\" hinzufügen und den Code einfügen.")}</li>
                <li>{t("Wix: \"Einbetten\" > \"Eigener Code\" wählen und den Code einfügen.")}</li>
              </ul>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Liste({ titel, leer, children }: { titel: string; leer: string; children: React.ReactNode[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{titel}</h3>
      {children.length === 0 ? (
        <p className="text-sm text-muted-foreground">{leer}</p>
      ) : (
        <div className="divide-y overflow-hidden rounded-xl border">{children}</div>
      )}
    </div>
  );
}
