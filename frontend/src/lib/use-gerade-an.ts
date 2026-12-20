import { useState } from "react";

/**
 * Wahr nur, wenn `an` nach dem ersten Rendern von aus auf an gewechselt hat (Tipp der Person) - nicht für
 * Zustände, die schon beim Öffnen gelten. Dafür das Häkchen-Plopp (`animate-abhaken`): Beim Öffnen eines
 * Plans oder einer Liste sollen nicht viele Haken auf einmal aufpoppen. Nach einem Aus darf es erneut plopp
 * machen. (Zustand beim Rendern angleichen statt per Effekt.)
 */
export function useGeradeAn(an: boolean): boolean {
  const [warAus, setWarAus] = useState(!an);
  if (!an && !warAus) setWarAus(true);
  return an && warAus;
}
