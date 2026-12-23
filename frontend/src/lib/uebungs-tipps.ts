import { uebersetzbar } from "@/lib/i18n/sprachen";

/**
 * "Wenn es hakt": je Übung drei kurze Schritte, mit denen sie leichter wird. Allgemein anerkanntes Vorgehen ohne
 * Druck (in Teile zerlegen, nur eine Schwierigkeit auf einmal steigern, belohnen, was klappt) - bewusst keine
 * Ferndiagnose und kein Ersatz für die Trainer:in. Zugeordnet nach dem deutschen Katalognamen, der erste Treffer gilt.
 */
const TIPPS: readonly { muster: RegExp; tipps: readonly string[] }[] = [
  {
    // Vor "Bringen": Beim Bringen über die Hürde hakt es meist am Sprung.
    muster: /hürde|schrägwand|sprung|sprünge|a-wand|reifen|mauer/i,
    tipps: [
      uebersetzbar("Fangt niedrig an. Die Höhe kommt zuletzt, erst sitzt der Weg."),
      uebersetzbar("Stell dich so hin, dass der gerade Weg über das Hindernis der kürzeste ist."),
      uebersetzbar("Wenige Sprünge, gut aufgewärmt und auf griffigem Boden."),
    ],
  },
  {
    muster: /bringen|apport/i,
    tipps: [
      uebersetzbar("Zerlegt die Übung: ruhig halten, abgeben, holen. Übt jedes Teil für sich."),
      uebersetzbar("Kaut er auf dem Holz? Dann kürzer halten lassen und das ruhige Halten belohnen."),
      uebersetzbar("Räum das Holz danach weg, damit es etwas Besonderes bleibt."),
    ],
  },
  {
    muster: /unter ablenkung|bleib|liegen in|sitzen in|ablage|warten|zurücklassen/i,
    tipps: [
      uebersetzbar("Steigert nur eines auf einmal: Dauer, Abstand oder Ablenkung."),
      uebersetzbar("Geh zurück und belohne, solange er noch liegt. Steht er auf, war es zu lang oder zu weit."),
      uebersetzbar("Hol ihn ab, statt ihn zu rufen. So lernt er, dass sich das Bleiben lohnt."),
    ],
  },
  {
    muster: /herankommen|heranrufen|abruf|rückruf/i,
    tipps: [
      uebersetzbar("Ruf aus wenigen Schritten, solange er schon zu dir schaut."),
      uebersetzbar("Ruf nur einmal. Zögert er, geh ein paar Schritte rückwärts, statt noch einmal zu rufen."),
      uebersetzbar("Belohne das schnelle Kommen sofort. Das genaue Vorsitzen übt ihr getrennt."),
    ],
  },
  {
    muster: /voraus|voran|quadrat|distanz|herumschicken|richtung/i,
    tipps: [
      uebersetzbar("Leg das Ziel sichtbar aus und schick ihn aus wenigen Metern. Dann Stück für Stück weiter weg."),
      uebersetzbar("Übt das Hinlegen oder Anhalten getrennt und setzt es erst zusammen, wenn beides klappt."),
      uebersetzbar("Bleibt bei einer Richtung, bis er gerade läuft."),
    ],
  },
  {
    muster: /begegnung|personengruppe|verhalten|verkehr|verleitung/i,
    tipps: [
      uebersetzbar("Mehr Abstand: so weit weg, dass er noch frisst und dich anschauen kann."),
      uebersetzbar("Erst an stehenden Menschen und Hunden vorbei, dann kommt Bewegung dazu."),
      uebersetzbar("Belohne schon den Blick zu dir, nicht erst das Ende."),
    ],
  },
  {
    muster: /sitz|ablegen|absitzen|steh|position|platz|stellung/i,
    tipps: [
      uebersetzbar("Übt die Position erst im Stehen neben dir, bis sie beim ersten Hörzeichen kommt."),
      uebersetzbar("Dann aus einem einzigen langsamen Schritt heraus, nicht gleich aus vollem Tempo."),
      uebersetzbar("Belohne ihn dort, wo er sitzt, liegt oder steht. Dann rückt er nicht nach."),
    ],
  },
  {
    muster: /fußarbeit|freifolge|leinenführigkeit|bei fuß|an der leine|wendung|tempo|seite|slalom/i,
    tipps: [
      uebersetzbar("Kurze Stücke: drei bis fünf gute Schritte, belohnen, Pause. Erst dann ein paar mehr."),
      uebersetzbar("Belohne genau dort, wo er laufen soll: eng an deinem Bein."),
      uebersetzbar("Fällt er zurück, geh flotter und such dir eine ruhigere Ecke."),
    ],
  },
  {
    muster: /blickkontakt/i,
    tipps: [
      uebersetzbar("Warte still, bis er dich von selbst anschaut, und belohne genau das."),
      uebersetzbar("Fangt drinnen an, dann im Garten, erst danach auf dem Platz."),
      uebersetzbar("Eine Sekunde reicht am Anfang. Zähl innerlich mit und belohne, bevor er wegschaut."),
    ],
  },
];

const ALLGEMEIN = [
  uebersetzbar("Macht es leichter: kürzer, näher, weniger Ablenkung."),
  uebersetzbar("Zwei gute Versuche reichen. Dann Pause."),
  uebersetzbar("Klappt es zweimal hintereinander nicht, geht einen Schritt zurück zu etwas, das er kann."),
];

export function tippsZu(name: string): readonly string[] {
  return TIPPS.find((e) => e.muster.test(name))?.tipps ?? ALLGEMEIN;
}
