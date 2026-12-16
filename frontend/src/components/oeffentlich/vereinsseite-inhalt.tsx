import type { ReactNode } from "react";
import type { Bereich, OeffentlicheVereinsseite } from "@/lib/oeffentliche-seite";

// Server-Komponente ohne Zustand, Speicher oder Abrufe: dieselben Inhalte für die Vollseite und die Einbettung.
// Texte stehen deutsch wie auf den übrigen öffentlichen Seiten (die Seiten werden serverseitig ausgeliefert).

const ZONE = "Europe/Berlin";
const tag = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: ZONE });
const uhr = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: ZONE });
const datumKurz = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const tagSchluessel = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE });

function von_bis(startsAt: string, dauerMinuten: number): string {
  const start = new Date(startsAt);
  return `${uhr.format(start)}–${uhr.format(new Date(start.getTime() + dauerMinuten * 60_000))} Uhr`;
}

function Abschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="text-lg font-bold tracking-tight">{titel}</h2>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </section>
  );
}

function Leer({ satz }: { satz: string }) {
  return <p className="text-sm text-muted-foreground">{satz}</p>;
}

function Zeile({ abgesagt, children }: { abgesagt: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 break-words border-b border-border py-2 last:border-b-0 ${abgesagt ? "text-muted-foreground" : ""}`}>
      {children}
    </div>
  );
}

export function VereinsseiteInhalt({
  daten,
  bereiche,
  eingebettet,
}: {
  daten: OeffentlicheVereinsseite;
  bereiche: readonly Bereich[];
  eingebettet: boolean;
}) {
  // Neues Fenster nur in der Einbettung: Die Vollseite ist selbst Dogity.
  const ziel = eingebettet ? { target: "_blank", rel: "noopener" } : {};
  const linkKlasse = "inline-flex min-h-9 items-center font-medium text-primary-text underline-offset-2 hover:underline coarse:min-h-11";

  // Trainingszeiten nach Tag gruppiert (Tag in der Zeitzone des Vereins).
  const nachTag = new Map<string, typeof daten.training>();
  for (const t of daten.training) {
    const k = tagSchluessel.format(new Date(t.startsAt));
    nachTag.set(k, [...(nachTag.get(k) ?? []), t]);
  }

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {bereiche.includes("training") && (
        <Abschnitt titel="Trainingszeiten">
          {nachTag.size === 0 && <Leer satz="Zurzeit keine öffentlichen Termine." />}
          {[...nachTag.entries()].map(([k, eintraege]) => (
            <div key={k} className="min-w-0">
              <h3 className="text-sm font-semibold">{tag.format(new Date(eintraege[0].startsAt))}</h3>
              {eintraege.map((t) => (
                <Zeile key={t.startsAt + t.gruppe} abgesagt={t.abgesagt}>
                  <p className={`text-sm ${t.abgesagt ? "line-through" : ""}`}>
                    {von_bis(t.startsAt, t.dauerMinuten)} · {t.gruppe}
                    {t.ort ? ` · ${t.ort}` : ""}
                  </p>
                  {t.abgesagt && <p className="text-sm">fällt aus</p>}
                </Zeile>
              ))}
            </div>
          ))}
        </Abschnitt>
      )}

      {bereiche.includes("kurse") && (
        <Abschnitt titel="Kurse">
          {daten.kurse.length === 0 && <Leer satz="Zurzeit keine öffentlichen Kurse." />}
          {daten.kurse.map((k) => (
            <Zeile key={k.anmeldeCode} abgesagt={false}>
              <p className="font-semibold">{k.name}</p>
              {k.beschreibung && <p className="mt-0.5 text-sm text-muted-foreground">{k.beschreibung}</p>}
              {k.maxAlterWochen !== null && <p className="text-sm">Für Welpen bis {k.maxAlterWochen} Wochen</p>}
              {k.naechsterTermin && (
                <p className="text-sm">
                  Nächster Termin: {tag.format(new Date(k.naechsterTermin))}, {uhr.format(new Date(k.naechsterTermin))} Uhr
                </p>
              )}
              <a href={`/anmeldung/${encodeURIComponent(k.anmeldeCode)}`} className={`${linkKlasse} text-sm`} {...ziel}>
                Anmelden
              </a>
            </Zeile>
          ))}
        </Abschnitt>
      )}

      {bereiche.includes("termine") && (
        <Abschnitt titel="Vereinstermine">
          {daten.termine.length === 0 && <Leer satz="Zurzeit keine öffentlichen Termine." />}
          {daten.termine.map((t) => (
            <Zeile key={t.startsAt + t.titel} abgesagt={t.abgesagt}>
              <p className={`font-semibold ${t.abgesagt ? "line-through" : ""}`}>{t.titel}</p>
              <p className="text-sm">
                {tag.format(new Date(t.startsAt))}, {von_bis(t.startsAt, t.dauerMinuten)}
                {t.ort ? ` · ${t.ort}` : ""}
              </p>
              {t.abgesagt && <p className="text-sm">fällt aus</p>}
            </Zeile>
          ))}
        </Abschnitt>
      )}

      {bereiche.includes("pruefungen") && (
        <Abschnitt titel="Prüfungstermine">
          {daten.pruefungen.length === 0 && <Leer satz="Zurzeit keine öffentlichen Termine." />}
          {daten.pruefungen.map((p) => (
            <Zeile key={p.datum + p.ort} abgesagt={p.abgesagt}>
              <p className={`font-semibold ${p.abgesagt ? "line-through" : ""}`}>
                {datumKurz.format(new Date(`${p.datum}T00:00:00Z`))}
                {p.beginn ? `, ${p.beginn.slice(0, 5)} Uhr` : ""}
              </p>
              <p className="text-sm">{p.ort}</p>
              {p.ordnungen.length > 0 && <p className="text-sm">{p.ordnungen.join(", ")}</p>}
              {p.meldeschluss && (
                <p className="text-sm">Meldeschluss: {datumKurz.format(new Date(`${p.meldeschluss}T00:00:00Z`))}</p>
              )}
              {p.abgesagt && <p className="text-sm">fällt aus</p>}
            </Zeile>
          ))}
        </Abschnitt>
      )}
    </div>
  );
}
