import { ViewTransition } from "react";

/**
 * Überblendet beim Tippen auf einen Reiter der Leiste (Link mit `transitionTypes={["reiter"]}`) die Seite.
 *
 * Eine Vorlage statt eines Wrappers in jeder Seite: Sie bekommt für das erste Segment unter (app) einen
 * eigenen Schlüssel und baut sich nur beim Wechsel zwischen den Bereichen neu auf - genau dann feuern
 * enter/exit. Das Layout (Kopfleiste, Leiste) bleibt stehen und flackert nicht. Ohne Typ (Zurück-Geste,
 * Verweise in Seiten, router.refresh) bleibt es bei `none`; Unterseiten desselben Bereichs bauen nichts neu.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={{ reiter: "reiter-ein", default: "none" }} exit={{ reiter: "reiter-aus", default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}
