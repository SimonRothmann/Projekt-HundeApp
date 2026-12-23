import { uebersetzbar } from "@/lib/i18n/sprachen";
import { laufschemaZu } from "@/lib/laufschema";

/**
 * Der Prüfungstag für BH/VT, IBGH und IGP: was mitkommt, wie er abläuft, was ein Fehler kostet.
 * Quelle: FCI-Prüfungsordnung 2025, in eigenen Worten; die Seiten stehen jeweils dabei. Doku: docs/LAUFSCHEMA.md.
 */

export type Pruefungstag = {
  art: "bh" | "ibgh" | "igp";
  titel: string;
  /** Wie viel schiefgehen darf, ohne dass die Prüfung verloren ist. */
  luft: string;
  einpacken: string[];
  ablauf: string[];
  /** Je Missgeschick die Folge. */
  fehler: { was: string; folge: string }[];
  loben: string;
  gutZuWissen: string[];
};

// ---- Für alle drei gleich ----

const PAPIERE = [
  uebersetzbar("Impfpass. Den musst du vorzeigen."), // S. 9, 11
  uebersetzbar("Leistungsurkunde des Hundes. Dort wird das Ergebnis eingetragen. Vor der ersten Prüfung frag früh im Verein, wie ihr sie bekommt."), // S. 14
  uebersetzbar("Ahnentafel, falls dein Hund eine hat, und der Nachweis der Hundehaftpflicht."), // S. 8, 12
];
// S. 9 (Bauchtaschen), S. 15 (Futter und Spielzeug)
const BELOHNUNG = uebersetzbar("Futter und Spielzeug für hinterher. Mit auf den Platz dürfen sie nicht, auch nicht in der Jackentasche: Das führt zur Disqualifikation. Schau am Abend vorher in alle Taschen.");

const UNTERLAGEN = uebersetzbar("Du gibst die Unterlagen ab, die Prüfungsleitung sieht nach, ob alles da ist."); // S. 8
const CHIP = uebersetzbar("Die Richter:in liest den Chip aus und sieht, wie dein Hund auf Menschen und Hunde reagiert. Er geht dabei an kurzer, lockerer Leine. Gereizt wird er nicht."); // S. 16-17
const WECHSEL = uebersetzbar("Ein Hund arbeitet, der andere liegt so lange in der Ablage. Danach tauscht ihr."); // S. 22, 35, 53
const ANWEISUNG = uebersetzbar("Den Beginn jeder Übung sagt die Richter:in an. Wendungen, Tempo und Halten kommen von dir."); // S. 21, 27, 45
const SIEGEREHRUNG = uebersetzbar("Zur Siegerehrung kommt dein Hund mit, ohne Spielzeug im Fang. Sie gehört zur Prüfung, erst danach bekommst du die Unterlagen zurück."); // S. 12-13

const FEHLER = {
  nochmal: { was: uebersetzbar("Du brauchst ein zweites Hörzeichen"), folge: uebersetzbar("1,5 Punkte. Mit einem dritten sind es zusammen 2,5. Klappt es auch dann nicht, zählt die Übung 0 Punkte.") }, // S. 20, 27
  name: { was: uebersetzbar("Du sagst Name und Hörzeichen zusammen"), folge: uebersetzbar("Das zählt als zwei Hörzeichen. Zum Abrufen nimmst du den Namen oder das Hörzeichen, nicht beides.") }, // S. 14, 21
  position: { was: uebersetzbar("Dein Hund legt sich, statt zu sitzen"), folge: uebersetzbar("Für diese Übung gibt es höchstens noch die Hälfte der Punkte.") }, // S. 20, 27, 45
  abruf: { was: uebersetzbar("Dein Hund kommt beim Abrufen auch nach dem dritten Mal nicht"), folge: uebersetzbar("Diese Übung zählt 0 Punkte. Du holst ihn ab, und es geht mit der nächsten weiter.") }, // S. 23, 32, 48
  entgegen: { was: uebersetzbar("Dein Hund kommt dir beim Abholen aus der Ablage entgegen"), folge: uebersetzbar("Bis zu 3 Punkte.") }, // S. 23, 35, 54
  vergessen: { was: uebersetzbar("Du vergisst eine Übung"), folge: uebersetzbar("Nichts. Die Richter:in sagt es dir, und ihr zeigt sie noch. Lässt du nur einen Teil weg, zum Beispiel den Laufschritt, kostet das Punkte.") }, // S. 21, 27, 45
  weg: { was: uebersetzbar("Dein Hund läuft weg"), folge: uebersetzbar("Ruf ihn. Kommt er auch nach dem dritten Mal nicht zurück, werdet ihr disqualifiziert, und alle Punkte sind weg.") }, // S. 15
  holz: { was: uebersetzbar("Dein Hund gibt das Bringholz nicht her"), folge: uebersetzbar("Du hast drei Hörzeichen. Gibt er es dann immer noch nicht ab, werdet ihr disqualifiziert.") }, // S. 28, 46
  krank: { was: uebersetzbar("Dein Hund wird krank oder verletzt sich"), folge: uebersetzbar("Sag es der Richter:in. Die Punkte, die ihr bis dahin habt, bleiben stehen.") }, // S. 16
};
// S. 35, 53-54
const ABLAGE_STUFEN = {
  was: uebersetzbar("Dein Hund steht in der Ablage auf"),
  folge: uebersetzbar("Bleibt er im Umkreis von 3 Metern, kostet es höchstens die Hälfte der Punkte. Geht er weiter weg, ist mindestens die Hälfte weg, und Punkte gibt es nur, wenn das andere Team schon weit genug ist: drei fertige Übungen in Stufe 1, vier in Stufe 2, fünf in Stufe 3."),
};

const LOBEN_STUFEN = uebersetzbar("In Stufe 1 darfst du nach jeder Übung höchstens 5 Sekunden loben und auflockern, dann kommt eine neue Grundstellung. In Stufe 2 und 3 lobst du nur in der Grundstellung. Davor und danach wartet ihr jeweils etwa 3 Sekunden."); // S. 27, 45

const ABSAGE = uebersetzbar("Könnt ihr doch nicht kommen, sag es gleich der Prüfungsleitung."); // S. 9
const HANDICAP = uebersetzbar("Kannst du körperlich etwas nicht so ausführen, zum Beispiel den Hund links führen? Sag es vor Beginn, dann geht es auch anders."); // S. 12
const LAEUFIG = uebersetzbar("Läufige Hündinnen dürfen starten, sie kommen zuletzt dran. Sag es der Prüfungsleitung vorher."); // S. 11
const KEIN_SCHUSS = uebersetzbar("Geschossen wird in dieser Prüfung nicht. Laufen am selben Tag IGP-Hunde, sind Schüsse aber zu hören."); // S. 17

export const PRUEFUNGSTAGE: Pruefungstag[] = [
  {
    art: "bh",
    titel: "BH/VT",
    luft: uebersetzbar("Von 60 Punkten in Teil A braucht ihr 42. Selbst wenn eine Übung mit 10 Punkten ganz danebengeht, habt ihr noch 8 Punkte Luft."), // S. 18, 22-24
    einpacken: [
      ...PAPIERE,
      uebersetzbar("Nachweis der Sachkundeprüfung, wenn du sie nicht am selben Tag ablegst."), // S. 8, 20
      uebersetzbar("Leine und ein Halsband aus Leder, Stoff oder Metall. Ein Brustgeschirr ist hier auch erlaubt."), // S. 12
      BELOHNUNG,
    ],
    ablauf: [
      UNTERLAGEN,
      CHIP,
      uebersetzbar("Ihr meldet euch zu zweit an: Beide Teams stehen in der Grundstellung, die Hunde angeleint, und du nennst deinen Namen und den deines Hundes."), // S. 21
      WECHSEL,
      ANWEISUNG,
      uebersetzbar("Nach bestandenem Teil A geht es in den Verkehr. Dort begegnen euch zum Beispiel Radfahrer, Jogger, Autos und andere Hunde, und dein Hund wartet kurz allein angebunden. Punkte gibt es dafür keine, es zählt der Gesamteindruck."), // S. 24-25
      SIEGEREHRUNG,
    ],
    fehler: [
      FEHLER.nochmal,
      FEHLER.name,
      FEHLER.position,
      FEHLER.abruf,
      {
        was: ABLAGE_STUFEN.was,
        folge: uebersetzbar("Bis zu 5 von 10 Punkten gibt es trotzdem. 0 sind es nur, wenn er mehr als 3 Meter weggeht, bevor das andere Team mit der Leinenführigkeit fertig ist."), // S. 23
      },
      FEHLER.entgegen,
      FEHLER.vergessen,
      FEHLER.weg,
      FEHLER.krank,
    ],
    loben: uebersetzbar("Nach jeder Übung wartest du etwa 3 Sekunden, dann darfst du höchstens 5 Sekunden loben und auflockern. Danach kommt eine neue Grundstellung, ihr wartet wieder etwa 3 Sekunden, und es geht weiter."), // S. 21, 23
    gutZuWissen: [KEIN_SCHUSS, LAEUFIG, HANDICAP, ABSAGE],
  },
  {
    art: "ibgh",
    titel: "IBGH",
    luft: uebersetzbar("Von 100 Punkten braucht ihr 70. Selbst wenn eine Übung mit 10 Punkten ganz danebengeht, habt ihr noch 20 Punkte Luft."), // S. 18, 26
    einpacken: [
      ...PAPIERE,
      uebersetzbar("Leine und ein locker sitzendes Halsband aus Leder, Stoff oder Metall. Ein Brustgeschirr ist hier nicht erlaubt."), // S. 12
      BELOHNUNG,
    ],
    ablauf: [
      UNTERLAGEN,
      CHIP,
      uebersetzbar("Ihr meldet euch zu zweit an, in der Grundstellung: Name, Name des Hundes und Stufe. In IBGH 1 und 2 sind die Hunde angeleint, in IBGH 3 frei."), // S. 27
      WECHSEL,
      ANWEISUNG,
      uebersetzbar("In IBGH 3 wird ausgelost, in welcher Reihenfolge ihr die Übungen 2 bis 6 zeigt. Sie gilt dann für alle."), // S. 26
      SIEGEREHRUNG,
    ],
    fehler: [
      { was: FEHLER.nochmal.was, folge: uebersetzbar("1,5 Punkte. Mit einem dritten sind es zusammen 2,5. Klappt es auch dann nicht, zählt die Übung 0 Punkte. Beim Voraussenden kostet es mehr, wenn dein Hund nicht gleich stoppt.") }, // S. 27, 34-35
      FEHLER.name,
      FEHLER.position,
      FEHLER.abruf,
      FEHLER.holz,
      ABLAGE_STUFEN,
      FEHLER.entgegen,
      FEHLER.vergessen,
      FEHLER.weg,
      FEHLER.krank,
    ],
    loben: LOBEN_STUFEN,
    gutZuWissen: [KEIN_SCHUSS, LAEUFIG, HANDICAP, ABSAGE],
  },
  {
    art: "igp",
    titel: "IGP",
    luft: uebersetzbar("Fährte, Unterordnung und Schutzdienst zählen je 100 Punkte, in jedem Teil braucht ihr 70. In der Unterordnung darf also eine Übung mit 10 Punkten ganz danebengehen."), // S. 18, 36
    einpacken: [
      ...PAPIERE,
      uebersetzbar("Leine und ein einreihiges, locker sitzendes Halsband mit großen Gliedern. Das trägt dein Hund die ganze Prüfung."), // S. 12
      uebersetzbar("Fährtenleine: 5 Meter in IGP 1, 10 Meter in IGP 2 und 3. Eine Rollleine ist nicht erlaubt."), // S. 39
      uebersetzbar("In IGP 1 drei eigene Gegenstände für die Fährte aus verschiedenem Material, 10 cm lang, 2 bis 3 cm breit und höchstens 1 cm dick. Trag sie vorher mindestens 30 Minuten in der Tasche."), // S. 36-37
      BELOHNUNG,
    ],
    ablauf: [
      UNTERLAGEN,
      CHIP,
      uebersetzbar("In IGP 1 legst du deine Fährte selbst. In IGP 2 und 3 legt sie jemand anderes, und ihr wartet so lange außer Sicht."), // S. 36-37
      uebersetzbar("Zur Fährte meldest du dich mit suchfertigem Hund an, die Leine ist schon ausgelegt. Du sagst dabei, ob er Gegenstände aufnimmt, bringt oder verweist."), // S. 39
      uebersetzbar("Zur Unterordnung meldet ihr euch zu zweit an, in der Grundstellung: Name, Name des Hundes und Stufe. In IGP 1 sind die Hunde angeleint, in IGP 2 und 3 frei."), // S. 45
      WECHSEL,
      ANWEISUNG,
      uebersetzbar("Zum Schutzdienst meldest du dich in IGP 1 mit angeleintem Hund an. In IGP 2 und 3 geht ihr ohne Leine zum Ausgangspunkt, und du hebst den Arm. Los geht es, wenn die Richter:in das Zeichen gibt."), // S. 56
      SIEGEREHRUNG,
    ],
    fehler: [
      { was: FEHLER.nochmal.was, folge: uebersetzbar("In der Unterordnung 1,5 Punkte, mit einem dritten zusammen 2,5. Klappt es auch dann nicht, zählt die Übung 0 Punkte. Beim Voraussenden, auf der Fährte und im Schutzdienst sind die Abzüge anders.") }, // S. 39, 44, 53, 55
      { was: FEHLER.name.was, folge: uebersetzbar("Das zählt als zwei Hörzeichen, außer beim Revieren. Zum Abrufen nimmst du den Namen oder das Hörzeichen, nicht beides.") }, // S. 14, 57
      FEHLER.position,
      FEHLER.abruf,
      FEHLER.holz,
      ABLAGE_STUFEN,
      FEHLER.entgegen,
      FEHLER.vergessen,
      { was: FEHLER.weg.was, folge: uebersetzbar("Ruf ihn. Kommt er auch nach dem dritten Mal nicht zurück, werdet ihr disqualifiziert, und alle Punkte sind weg. Auf der Fährte und im Schutzdienst kann schon früher Schluss sein.") }, // S. 15-16
      { was: FEHLER.krank.was, folge: uebersetzbar("Sag es der Richter:in. Die Punkte aus fertigen Teilen bleiben stehen. Ein abgebrochener Schutzdienst zählt 0 Punkte.") }, // S. 15-16
    ],
    loben: uebersetzbar("In der Unterordnung darfst du in Stufe 1 nach jeder Übung höchstens 5 Sekunden loben und auflockern, dann kommt eine neue Grundstellung. In Stufe 2 und 3 lobst du nur in der Grundstellung. Davor und danach wartet ihr jeweils etwa 3 Sekunden. Auf der Fährte ist am Gegenstand ein kurzes Lob erlaubt."), // S. 40, 45
    gutZuWissen: [
      uebersetzbar("UPr und GPr laufen nach denselben Regeln, nur mit den Teilen, für die ihr gemeldet seid."), // S. 10
      uebersetzbar("In der Unterordnung fallen zwei Schüsse, während ihr geradeaus geht. Geht einfach weiter. In der Ablage hört dein Hund die Schüsse des anderen Teams auch."), // S. 47
      uebersetzbar("Läufige Hündinnen dürfen starten. Auf der Fährte laufen sie mit den anderen, danach kommen sie zuletzt dran. Sag es der Prüfungsleitung vorher."), // S. 11
      HANDICAP,
      ABSAGE,
    ],
  },
];

/** Der Prüfungstag zu einer Prüfungsordnung des Katalogs - für dieselben Prüfungen, zu denen es ein Laufschema gibt. */
export function pruefungstagZu(ordnung: string | null | undefined): Pruefungstag | undefined {
  const art = laufschemaZu(ordnung)?.slug.split("-")[0];
  return PRUEFUNGSTAGE.find((p) => p.art === art);
}

/** Ab so vielen Tagen vor der Prüfung bietet die Zielkarte der Startseite den Prüfungstag an. */
export const PRUEFUNGSTAG_AB_TAGEN = 14;
