import { useCallback, useEffect, useRef } from "react";

/**
 * Ob ein Schließen-Wunsch verworfen wird: Mit dem Daumen am Rand ist der Tipp daneben schnell passiert.
 * Mit Entwurf schließen deshalb nur noch das X und die Knöpfe, nicht Tipp daneben oder Escape.
 */
export function schliessenBlockiert(offen: boolean, entwurf: boolean, grund: string): boolean {
  return !offen && entwurf && (grund === "outside-press" || grund === "escape-key");
}

/**
 * Schutz ungespeicherter Eingaben für ein Fenster. Ein Ref statt Zustand: Der Inhalt meldet, ohne dass die Hülle
 * neu rendert. Entweder meldet der Inhalt selbst (`meldeEntwurf`), oder das Fenster hängt `onEingabe` an
 * `onChange` seines Inhalts - dann zählt jede Eingabe außer in Suchfeldern.
 */
export function useEingabeSchutz(open: boolean, onOpenChange: (offen: boolean) => void) {
  const entwurf = useRef(false);
  useEffect(() => {
    // Beim nächsten Öffnen ist das Formular wieder leer.
    if (!open) entwurf.current = false;
  }, [open]);
  const meldeEntwurf = useCallback((vorhanden: boolean) => {
    entwurf.current = vorhanden;
  }, []);
  return {
    meldeEntwurf,
    onEingabe: (e: { target: EventTarget }) => {
      if ((e.target as HTMLInputElement).type !== "search") entwurf.current = true;
    },
    onOpenChange: (offen: boolean, details: { reason: string }) => {
      if (!schliessenBlockiert(offen, entwurf.current, details.reason)) onOpenChange(offen);
    },
  };
}
