import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/lib/auth-context";
import { PreferencesProvider } from "@/lib/preferences-context";
import { SprachProvider } from "@/lib/i18n/provider";
import { Toaster } from "@/components/ui/sonner";
import { RueckfrageProvider } from "@/components/ui/rueckfrage";
import { PwaRegister } from "@/components/pwa-register";
import { PwaInstallPrompt } from "@/components/pwa-install-prompt";
import { ChunkErrorReloader } from "@/components/chunk-error-reloader";
import { SITE } from "@/lib/seo";
import {
  SCHRIFTGROESSEN,
  SCHRIFT_ATTRIBUT,
  SCHRIFT_SPEICHER,
  VORGABE_SCHRIFT,
} from "@/lib/schriftgroesse";
import { FARBEN_ATTRIBUT, FARBEN_SICHER, FARBEN_SPEICHER } from "@/lib/farbsicher";

// "Premium Sleek Modern"-Markenschrift; als CSS-Variable --font-jakarta
// bereitgestellt und in globals.css an --font-sans/--font-heading gebunden.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  // Pflicht, sobald relative Bild-/Canonical-Pfade verwendet werden - ohne
  // metadataBase bricht der Build (siehe Next-Doku, generate-metadata).
  metadataBase: new URL(SITE.url),

  title: {
    // Unterseiten setzen nur ihren eigenen Titel, die Marke hängt sich an.
    default: SITE.title,
    template: "%s | Dogity",
  },
  description: SITE.description,
  applicationName: SITE.name,

  // Nach diesen Begriffen wird tatsächlich gesucht. Keywords wiegen bei Google
  // seit Jahren nichts mehr; sie stehen hier für die übrigen Suchmaschinen und
  // kosten nichts.
  keywords: [
    "Hundesport App",
    "Hundesport Tagebuch App",
    "Trainingstagebuch App",
    "Trainingstagebuch Hund",
    "Fährtenarbeit",
    "Fährte aufzeichnen GPS",
    "IGP Training",
    "Begleithundeprüfung",
    "IBGH",
    "Prüfungsordnung Hundesport",
    "Hundeverein Software",
    "Trainingsplan Hund",
  ],

  alternates: { canonical: "/" },

  openGraph: {
    type: "website",
    locale: SITE.locale,
    url: SITE.url,
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE.title,
    description: SITE.description,
  },

  manifest: "/manifest.webmanifest",
  icons: {
    // iOS liest apple-touch-icon für "Zum Home-Bildschirm" - SVG wird von
    // Safari ab iOS 16 unterstützt. Für ältere iOS-Versionen wäre ein
    // 180×180 PNG besser, aber SVG ist ausreichend für aktuelle Geräte.
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#5146ee",
  width: "device-width",
  initialScale: 1,
  // Ohne "cover" meldet iOS keine Safe Area (env(...) = 0): In der installierten App lag die Leiste
  // unten unter dem Home-Balken. Oben beginnt die Seite dort ohnehin unter der Statusleiste.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${jakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {/* Läuft, während der Browser die Seite liest - also VOR dem ersten
            Bild. Die Schriftgröße kommt vom Server, dessen Antwort aber erst
            einige hundert Millisekunden später eintrifft; ohne diese Zeilen
            wüchse die Schrift bei jedem Seitenaufbau sichtbar nach. Die
            Einstellungen überschreiben den Wert gleich darauf, sobald sie da
            sind (siehe preferences-context). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              `try{var s=localStorage.getItem(${JSON.stringify(SCHRIFT_SPEICHER)});` +
              `if(${JSON.stringify(SCHRIFTGROESSEN.filter((g) => g !== VORGABE_SCHRIFT))}.indexOf(s)>-1)` +
              `document.documentElement.setAttribute(${JSON.stringify(SCHRIFT_ATTRIBUT)},s)}catch(e){}` +
              // Ebenso die farbsichere Darstellung (lib/farbsicher.ts).
              `try{if(localStorage.getItem(${JSON.stringify(FARBEN_SPEICHER)})===${JSON.stringify(FARBEN_SICHER)})` +
              `document.documentElement.setAttribute(${JSON.stringify(FARBEN_ATTRIBUT)},${JSON.stringify(FARBEN_SICHER)})}catch(e){}`,
          }}
        />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <AuthProvider>
            <PreferencesProvider>
              {/* Innerhalb der Einstellungen, weil die Sprache von dort
                  kommt - und um alles herum, weil sie überall gilt. */}
              <SprachProvider>
                <RueckfrageProvider>{children}</RueckfrageProvider>
                <Toaster />
                <PwaRegister />
                <PwaInstallPrompt />
                <ChunkErrorReloader />
              </SprachProvider>
            </PreferencesProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
