// Prüft die laufende App mit axe auf Bedienhilfen (WCAG 2.2 AA und die üblichen
// Regeln darüber hinaus) und auf seitliches Scrollen bei 375 px, je Ansicht hell
// und dunkel.
//
//   npm run bedienhilfen                                   # http://localhost:3000
//   BASIS=https://test.dogity.net npm run bedienhilfen     # die Test-Umgebung
//
// Braucht einen Build mit NEXT_PUBLIC_ENV_LABEL=TEST (Knöpfe "Demo-Login") und
// ein Backend mit Demo-Daten; liest nur, ändert nichts. In der CI startet beides
// der Job "Bedienhilfen" (.github/workflows/ci.yml).
//
// Eine neue Ansicht gehört in ANSICHTEN. Ein ">" öffnet danach etwas: Getippt
// wird auf den ersten sichtbaren Knopf, dessen Name den Text enthält.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import puppeteer from "puppeteer-core";

const BASIS = process.env.BASIS ?? "http://localhost:3000";
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const REGELN = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

// Bewusst so. "html" ist ein Stück aus dem Element.
const AUSNAHMEN = [
  // Der Ko-fi-Knopf trägt die Markenfarbe (DESIGN.md).
  { regel: "color-contrast", html: 'href="https://ko-fi.com/' },
  // Die Zahl am Knopf (9+, 0/3) ist ein Zähler, keine Beschriftung - der Name sagt sie in Worten.
  { regel: "label-content-name-mismatch", html: 'aria-label="Benachrichtigungen, ' },
  { regel: "label-content-name-mismatch", html: "× erledigt" },
  // Eine Schalterzeile ist 52 px hoch. axe misst nur, was die feste Leiste unten davon gerade frei lässt.
  { regel: "target-size", html: "min-h-[3.25rem]" },
];

// Konto (Beschriftung des Demo-Login-Knopfs) → Ansichten; "" ist ohne Anmeldung.
// /dogs leitet auf den zuletzt gewählten Hund weiter. Geführtes Training und Probeprüfung merken sich den Stand:
// Die Ansicht danach macht dort weiter.
const ANSICHTEN = {
  "": ["/", "/login", "/register", "/datenschutz", "/impressum", "/neuerungen", "/laufschema", "/laufschema/bh", "/pruefungstag/bh", "/pruefungsordnungen/neu-2027", "/vierkampf-rechner"],
  "Mitglied 1": [
    "/dashboard", "/dashboard>Training eintragen", "/dashboard>Benachrichtigungen", "/dogs", "/dogs>Plan", "/dogs>Tagebuch",
    "/dogs>Gesundheit", "/dogs>Training starten", "/dogs>Training starten>Los geht's", "/dogs>Training starten>Los mit den Übungen>Mäßig", "/dogs>Plan>Probeprüfung>Mit Helfer:in", "/dogs>Plan>Probeprüfung>Los geht’s", "/lernen/vierkampf-rechner", "/lernen/laufschema/bh", "/lernen/laufschema/bh>Auf dem Platz ablaufen", "/lernen/pruefungstag/igp", "/stats", "/profile", "/clubs", "/verein", "/verein/kalender", "/lernen", "/sports",
  ],
  Trainer: [
    "/dashboard", "/trainer", "/trainer>Welpengruppe Dienstag>Mitglieder", "/trainer>Welpengruppe Dienstag>Anmeldungen",
    "/trainer/bewerten", "/trainer/group-training", "/trainer/group-training>Neu", "/trainer/schedule",
    "/trainer/schedule>Neuer Termin", "/trainer/schedule>Neuer Termin>Wöchentliche", "/trainer/pruefungen",
    "/trainer/verein", "/trainer/verein/mitglieder", "/trainer/anfragen", "/trainer/arbeitseinsaetze",
  ],
};

const befunde = new Map();
let geprueft = 0;

function melde(was, wo) {
  if (!befunde.has(was)) befunde.set(was, new Set());
  befunde.get(was).add(wo);
}

/** Tippt auf den ersten sichtbaren Knopf mit diesem Text; wartet, bis es ihn gibt. */
async function tippe(seite, text, auswahl) {
  const knopf = await seite.waitForFunction(
    (t, a) =>
      [...document.querySelectorAll(a)].find(
        (e) => e.checkVisibility() && `${e.getAttribute("aria-label") ?? ""} ${e.textContent}`.includes(t),
      ),
    { timeout: 15_000 },
    text,
    auswahl,
  );
  await knopf.evaluate((e) => e.click());
}

async function pruefe(seite, konto, ansicht, farbe, sprache) {
  const wo = `${konto || "ohne Anmeldung"} ${ansicht} (${farbe}, ${sprache})`;
  const [pfad, ...tipps] = ansicht.split(">");
  await seite.goto(BASIS + pfad, { waitUntil: "networkidle2" });
  for (const text of tipps) {
    await tippe(seite, text, "main button, main a, header button, [role=tab], [role=dialog] button");
    // Feste Zeit: waitForNetworkIdle zählt vom Seitenwechsel abgebrochene Vorablader mit und wird nie fertig.
    await new Promise((weiter) => setTimeout(weiter, 1000));
  }

  await seite.evaluate(AXE);
  const { ueberlauf, verstoesse } = await seite.evaluate(async (regeln) => {
    const { violations } = await window.axe.run(document, { resultTypes: ["violations"], runOnly: regeln });
    return {
      ueberlauf: document.documentElement.scrollWidth - window.innerWidth,
      verstoesse: violations.flatMap((v) =>
        v.nodes.map((n) => ({
          regel: v.id,
          html: n.html,
          grund: [...n.any, ...n.all, ...n.none][0]?.message ?? v.help,
        })),
      ),
    };
  }, REGELN);

  geprueft++;
  if (ueberlauf > 0) melde(`Seite scrollt bei 375 px seitlich (${ueberlauf} px zu breit)`, wo);
  for (const { regel, html, grund } of verstoesse) {
    if (AUSNAHMEN.some((a) => a.regel === regel && html.includes(a.html))) continue;
    // Erzeugte Kennungen wechseln je Seitenaufruf - ohne sie zählt derselbe Befund nur einmal.
    melde(`${regel}: ${grund}\n    ${html.replace(/(base-ui-|_r_)[^"\s]*/g, "…").slice(0, 300)}`, wo);
  }
}

async function durchgang(browser, konto, ansichten, farbe, sprache = "de") {
  const kontext = await browser.createBrowserContext();
  const seite = await kontext.newPage();
  await seite.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await seite.setBypassCSP(true); // axe wird in die Seite geladen
  await seite.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: farbe },
    { name: "prefers-reduced-motion", value: "reduce" },
  ]);
  await seite.evaluateOnNewDocument(
    (f, s) => {
      localStorage.setItem("theme", f);
      // Die App folgt der Gerätesprache; auf dem CI-Rechner wäre das Englisch.
      Object.defineProperty(navigator, "languages", { get: () => [s] });
    },
    farbe,
    sprache,
  );

  const meldeFehler = (fehler, ansicht) => melde(`Ansicht ließ sich nicht prüfen: ${fehler.message}`, `${konto} ${ansicht} (${farbe}, ${sprache})`);
  try {
    if (konto) {
      await seite.goto(`${BASIS}/login`, { waitUntil: "networkidle2" });
      await tippe(seite, konto, "button");
      await seite.waitForFunction(() => location.pathname !== "/login", { timeout: 15_000 });
    }
    for (const ansicht of ansichten) {
      await pruefe(seite, konto, ansicht, farbe, sprache).catch((fehler) => meldeFehler(fehler, ansicht));
    }
  } catch (fehler) {
    meldeFehler(fehler, "Demo-Login");
  }
  await kontext.close();
}

const browser = await puppeteer.launch({ channel: "chrome", args: ["--no-first-run"] });
try {
  await Promise.all(
    ["light", "dark"].flatMap((farbe) => [
      ...Object.entries(ANSICHTEN).map(([konto, ansichten]) => durchgang(browser, konto, ansichten, farbe)),
      durchgang(browser, "", ANSICHTEN[""], farbe, "en"), // eigene Texte, z. B. die Datenschutzerklärung
    ]),
  );
} finally {
  await browser.close();
}

for (const [was, wo] of befunde) console.log(`\n✖ ${was}\n    in: ${[...wo].join(", ")}`);
console.log(`\n${geprueft} Ansichten geprüft, ${befunde.size} Befunde.`);
if (befunde.size > 0) process.exit(1);
