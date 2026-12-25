"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { useEffect, type ComponentProps } from "react";

/**
 * Safari färbt seine eigenen Leisten nach unserer Kopf- und Fußleiste, merkt einen Farbwechsel unter dem
 * Weichzeichner aber nicht: Im dunklen Modus blieben oben und unten weiße Streifen. Zwei Bilder ohne
 * Weichzeichner (globals.css), dann liest es die Farbe neu.
 */
function SafariLeistenAuffrischen() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.farbwechsel = "";
    let bild = requestAnimationFrame(() => {
      bild = requestAnimationFrame(() => delete html.dataset.farbwechsel);
    });
    return () => cancelAnimationFrame(bild);
  }, [resolvedTheme]);
  return null;
}

export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      <SafariLeistenAuffrischen />
      {children}
    </NextThemesProvider>
  );
}
