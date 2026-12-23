import { uebersetzbar } from "@/lib/i18n/sprachen";

/**
 * "Wenn es hakt": je Übung drei kurze Schritte, mit denen sie leichter wird. Allgemein anerkanntes Vorgehen ohne
 * Druck (in Teile zerlegen, nur eine Schwierigkeit auf einmal steigern, belohnen, was klappt) - bewusst keine
 * Ferndiagnose und kein Ersatz für die Trainer:in. "steigern" ist das Gegenstück: je Schritt genau eine
 * Schwierigkeit mehr, nie höhere Sprünge. Zugeordnet nach dem deutschen Katalognamen, der erste Treffer gilt.
 */
const TIPPS: readonly { muster: RegExp; tipps: readonly string[]; steigern: readonly string[] }[] = [
  {
    // Vor "Bringen": Beim Bringen über die Hürde hakt es meist am Sprung.
    muster: /hürde|schrägwand|sprung|sprünge|a-wand|reifen|mauer/i,
    tipps: [
      uebersetzbar("Fangt niedrig an. Die Höhe kommt zuletzt, erst sitzt der Weg."),
      uebersetzbar("Stell dich so hin, dass der gerade Weg über das Hindernis der kürzeste ist."),
      uebersetzbar("Wenige Sprünge, gut aufgewärmt und auf griffigem Boden."),
    ],
    steigern: [
      uebersetzbar("Stell dich einen Schritt weiter weg vom Hindernis."),
      uebersetzbar("Schick ihn aus einem leicht schrägen Winkel."),
      uebersetzbar("Geht die Übung im Ganzen durch, mit Grundstellung davor und danach."),
    ],
  },
  {
    muster: /gegenstände/i,
    tipps: [
      uebersetzbar("Übt es erst ohne Fährte: ein Gegenstand vor ihm, er legt sich davor, das Futter gibt es direkt am Gegenstand."),
      uebersetzbar("Belohne zwischen den Pfoten, nicht aus der Hand von oben. So bleibt er mit der Nase am Gegenstand."),
      uebersetzbar("Schiebt er ihn weg oder nimmt er ihn auf? Dann früher belohnen, solange er ruhig davor liegt."),
    ],
    steigern: [
      uebersetzbar("Leg drei Gegenstände hintereinander aus und führ ihn an der Leine von einem zum nächsten."),
      uebersetzbar("Nimm anderes Material: Holz, Leder, Stoff oder Teppich."),
      uebersetzbar("Leg den Gegenstand ins höhere Gras, sodass er ihn riecht, bevor er ihn sieht."),
    ],
  },
  {
    muster: /bringen|apport/i,
    tipps: [
      uebersetzbar("Zerlegt die Übung: ruhig halten, abgeben, holen. Übt jedes Teil für sich."),
      uebersetzbar("Kaut er auf dem Holz? Dann kürzer halten lassen und das ruhige Halten belohnen."),
      uebersetzbar("Räum das Holz danach weg, damit es etwas Besonderes bleibt."),
    ],
    steigern: [
      uebersetzbar("Wart nach dem Werfen kurz, bevor du ihn schickst."),
      uebersetzbar("Lass ihn das Holz drei Sekunden ruhig halten, bevor du es nimmst."),
      uebersetzbar("Wirf ein Stück weiter oder an einem anderen Ort."),
    ],
  },
  {
    muster: /unter ablenkung|bleib|liegen in|sitzen in|ablage|warten|zurücklassen/i,
    tipps: [
      uebersetzbar("Steigert nur eines auf einmal: Dauer, Abstand oder Ablenkung."),
      uebersetzbar("Geh zurück und belohne, solange er noch liegt. Steht er auf, war es zu lang oder zu weit."),
      uebersetzbar("Hol ihn ab, statt ihn zu rufen. So lernt er, dass sich das Bleiben lohnt."),
    ],
    steigern: [
      uebersetzbar("Ein paar Schritte weiter weg, die Dauer bleibt gleich."),
      uebersetzbar("Länger warten lassen, dafür näher dranbleiben."),
      uebersetzbar("Gleich lang und gleich weit weg, dafür geht jemand in der Nähe vorbei."),
    ],
  },
  {
    muster: /herankommen|heranrufen|abruf|rückruf/i,
    tipps: [
      uebersetzbar("Ruf aus wenigen Schritten, solange er schon zu dir schaut."),
      uebersetzbar("Ruf nur einmal. Zögert er, geh ein paar Schritte rückwärts, statt noch einmal zu rufen."),
      uebersetzbar("Belohne das schnelle Kommen sofort. Das genaue Vorsitzen übt ihr getrennt."),
    ],
    steigern: [
      uebersetzbar("Ruf aus größerer Entfernung."),
      uebersetzbar("Ruf, wenn er gerade woanders hinschaut. Einmal, dann abwarten."),
      uebersetzbar("Ruf, während in der Nähe etwas los ist."),
    ],
  },
  {
    muster: /voraus|voran|quadrat|distanz|herumschicken|richtung/i,
    tipps: [
      uebersetzbar("Leg das Ziel sichtbar aus und schick ihn aus wenigen Metern. Dann Stück für Stück weiter weg."),
      uebersetzbar("Übt das Hinlegen oder Anhalten getrennt und setzt es erst zusammen, wenn beides klappt."),
      uebersetzbar("Bleibt bei einer Richtung, bis er gerade läuft."),
    ],
    steigern: [
      uebersetzbar("Ein paar Meter mehr als beim letzten Mal."),
      uebersetzbar("Leg das Ziel so aus, dass er es vom Start aus nicht sieht."),
      uebersetzbar("An einem anderen Platz oder in die andere Richtung."),
    ],
  },
  {
    muster: /begegnung|personengruppe|verhalten|verkehr|verleitung/i,
    tipps: [
      uebersetzbar("Mehr Abstand: so weit weg, dass er noch frisst und dich anschauen kann."),
      uebersetzbar("Erst an stehenden Menschen und Hunden vorbei, dann kommt Bewegung dazu."),
      uebersetzbar("Belohne schon den Blick zu dir, nicht erst das Ende."),
    ],
    steigern: [
      uebersetzbar("Etwas näher vorbei als beim letzten Mal."),
      uebersetzbar("Bleibt kurz stehen, während jemand vorbeigeht."),
      uebersetzbar("An einem Ort, den er noch nicht kennt."),
    ],
  },
  {
    muster: /sitz|ablegen|absitzen|steh|position|platz|stellung/i,
    tipps: [
      uebersetzbar("Übt die Position erst im Stehen neben dir, bis sie beim ersten Hörzeichen kommt."),
      uebersetzbar("Dann aus einem einzigen langsamen Schritt heraus, nicht gleich aus vollem Tempo."),
      uebersetzbar("Belohne ihn dort, wo er sitzt, liegt oder steht. Dann rückt er nicht nach."),
    ],
    steigern: [
      uebersetzbar("Aus dem normalen Schritt statt aus dem langsamen."),
      uebersetzbar("Geh nach dem Hörzeichen ein paar Schritte weiter, ohne dich umzudrehen."),
      uebersetzbar("An einem anderen Ort oder mit etwas Ablenkung."),
    ],
  },
  {
    muster: /fußarbeit|freifolge|leinenführigkeit|bei fuß|an der leine|wendung|tempo|seite|slalom/i,
    tipps: [
      uebersetzbar("Kurze Stücke: drei bis fünf gute Schritte, belohnen, Pause. Erst dann ein paar mehr."),
      uebersetzbar("Belohne genau dort, wo er laufen soll: eng an deinem Bein."),
      uebersetzbar("Fällt er zurück, geh flotter und such dir eine ruhigere Ecke."),
    ],
    steigern: [
      uebersetzbar("Ein paar Schritte mehr, bevor du belohnst."),
      uebersetzbar("Bau eine Wendung oder einen Tempowechsel ein."),
      uebersetzbar("Geht an etwas Interessantem vorbei."),
      uebersetzbar("Einmal die Strecke wie in der Prüfung, belohnt wird erst am Ende."),
    ],
  },
  {
    muster: /blickkontakt/i,
    tipps: [
      uebersetzbar("Warte still, bis er dich von selbst anschaut, und belohne genau das."),
      uebersetzbar("Fangt drinnen an, dann im Garten, erst danach auf dem Platz."),
      uebersetzbar("Eine Sekunde reicht am Anfang. Zähl innerlich mit und belohne, bevor er wegschaut."),
    ],
    steigern: [
      uebersetzbar("Zwei Sekunden länger, bevor du belohnst."),
      uebersetzbar("Mit Futter oder Spielzeug in der anderen Hand."),
      uebersetzbar("Während jemand vorbeigeht."),
    ],
  },
];

const ALLGEMEIN = [
  uebersetzbar("Macht es leichter: kürzer, näher, weniger Ablenkung."),
  uebersetzbar("Zwei gute Versuche reichen. Dann Pause."),
  uebersetzbar("Klappt es zweimal hintereinander nicht, geht einen Schritt zurück zu etwas, das er kann."),
];

const ALLGEMEIN_STEIGERN = [
  uebersetzbar("Ein bisschen länger als beim letzten Mal."),
  uebersetzbar("An einem anderen Ort."),
  uebersetzbar("Mit etwas mehr Ablenkung in der Nähe."),
];

export function tippsZu(name: string): readonly string[] {
  return TIPPS.find((e) => e.muster.test(name))?.tipps ?? ALLGEMEIN;
}

/** So oft hintereinander muss es gut gelaufen sein, bevor die nächste Stufe kommt. */
export const STEIGERN_AB = 2;

/** Eine Stufe schwerer, wenn die Übung zuletzt mehrmals gut lief: mit jedem weiteren guten Mal der nächste Schritt. */
export function steigerungZu(name: string, gutInFolge: number): string | null {
  if (!(gutInFolge >= STEIGERN_AB)) return null;
  const schritte = TIPPS.find((e) => e.muster.test(name))?.steigern ?? ALLGEMEIN_STEIGERN;
  return schritte[(gutInFolge - STEIGERN_AB) % schritte.length];
}
