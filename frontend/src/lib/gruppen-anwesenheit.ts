import type { Dog, TerminAnwesenheit } from "@/lib/types";

/**
 * Wer in der Anwesenheitsliste vorausgewählt ist: der gespeicherte Stand - und solange noch nie gespeichert
 * wurde, die Zusager:innen (die meisten, die zugesagt haben, kommen auch). Nur eine Vorauswahl in der
 * Oberfläche; gespeichert wird erst mit "Speichern".
 */
export function vorauswahl(liste: TerminAnwesenheit): Set<string> {
  return new Set(
    liste.members.filter((m) => (liste.saved ? m.present : m.attending === true)).map((m) => m.userId),
  );
}

/** Der Hund, der bei "Gruppentraining eintragen" vorgewählt ist: nur bei genau einem aktiven Hund, sonst keiner. */
export function vorgegebenerHund(hunde: readonly Dog[]): string | null {
  const aktiv = hunde.filter((h) => !h.archivedAt);
  return aktiv.length === 1 ? aktiv[0].id : null;
}
