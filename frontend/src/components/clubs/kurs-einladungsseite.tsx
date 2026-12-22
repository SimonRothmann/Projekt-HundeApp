"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PawPrint } from "lucide-react";
import { toast } from "sonner";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { istGueltigerEinladungscode } from "@/lib/einladung";
import { useT } from "@/lib/i18n";
import { hundVorbelegungUrl } from "@/lib/kurs";
import type { KursEinladungAngenommen, KursEinladungVorschau } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RechtlicheLinks } from "@/components/rechtliche-links";

type Stand =
  | { art: "laedt" }
  | { art: "gueltig"; vorschau: KursEinladungVorschau }
  | { art: "ungueltig" }
  // Netz weg oder Server gerade nicht erreichbar - nicht dasselbe wie ein abgelaufener Link.
  | { art: "nichtErreichbar" };

/**
 * Öffentliche Seite zum persönlichen Link einer Kursanmeldung: erreichbar ohne Konto, zeigt nur Verein, Gruppe und
 * Rufname. Wer angemeldet ist, kann die Gruppe beitreten (und wahlweise auch dem Verein); sonst führt die Seite in
 * Anmeldung bzw. Registrierung und kommt danach hierher zurück.
 */
export function KursEinladungsseite({ code }: { code: string }) {
  const t = useT();
  const router = useRouter();
  const { user, isLoading, refreshTrainerStatus } = useAuth();
  const formatOk = istGueltigerEinladungscode(code);
  const [stand, setStand] = useState<Stand>({ art: "laedt" });
  const [versuch, setVersuch] = useState(0);
  const [sendet, setSendet] = useState(false);
  const [mitVerein, setMitVerein] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!formatOk) return;
    let abgebrochen = false;
    api
      .get<KursEinladungVorschau>(`/api/group-registrations/invites/${code}`)
      .then((vorschau) => {
        if (!abgebrochen) setStand({ art: "gueltig", vorschau });
      })
      .catch((err) => {
        if (abgebrochen) return;
        // Nur 404 heißt "gilt nicht (mehr)"; ein 429 oder Serverfehler sagt nichts über den Link.
        setStand(err instanceof ApiError && err.status === 404 ? { art: "ungueltig" } : { art: "nichtErreichbar" });
      });
    return () => {
      abgebrochen = true;
    };
  }, [code, formatOk, versuch]);

  async function beitreten() {
    setSendet(true);
    setFehler(null);
    try {
      const r = await api.post<KursEinladungAngenommen>(`/api/group-registrations/invites/${code}/accept`, { joinClub: mitVerein });
      toast.success(t("Du bist jetzt in der Gruppe {gruppe}.", { gruppe: r.groupName }));
      refreshTrainerStatus();
      // Hat sie den Hund schon, geht es direkt weiter; sonst öffnet "Hund anlegen" vorausgefüllt.
      router.replace(r.hatHundGleichenNamens ? "/dashboard" : hundVorbelegungUrl(r.hund));
    } catch (err) {
      // Ein zwischenzeitlich benutzter oder abgelaufener Link ist dieselbe Seite wie von Anfang an.
      if (err instanceof ApiError && err.status === 404) setStand({ art: "ungueltig" });
      else setFehler(err instanceof ApiError ? err.message : t("Der Beitritt hat nicht geklappt. Bitte versuche es noch einmal."));
      setSendet(false);
    }
  }

  const aktuell: Stand = formatOk ? stand : { art: "ungueltig" };
  const kurs = encodeURIComponent(code);

  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-muted/40 p-4">
      <div className="flex w-full max-w-sm min-w-0 flex-col gap-3">
        <Card className="w-full">
          <CardHeader className="justify-items-center text-center">
            <PawPrint className="size-8 text-primary-text" />
            {aktuell.art === "gueltig" ? (
              <CardTitle className="text-xl [overflow-wrap:anywhere]">
                <h1>
                  {aktuell.vorschau.clubName
                    ? t("{verein} lädt dich in die Gruppe {gruppe} ein", { verein: aktuell.vorschau.clubName, gruppe: aktuell.vorschau.groupName })
                    : t("Du bist eingeladen in die Gruppe {gruppe}", { gruppe: aktuell.vorschau.groupName })}
                </h1>
              </CardTitle>
            ) : (
              <CardTitle className="text-xl">
                <h1>Dogity</h1>
              </CardTitle>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {aktuell.art === "laedt" && <p className="text-center text-muted-foreground">{t("Lädt…")}</p>}

            {aktuell.art === "ungueltig" && (
              <>
                <p className="text-center">{t("Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte frag deine Trainer:in nach einem neuen.")}</p>
                <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
                  {t("Zur Startseite")}
                </Link>
              </>
            )}

            {aktuell.art === "nichtErreichbar" && (
              <>
                <p className="text-center">{t("Der Einladungslink konnte gerade nicht geprüft werden. Bitte versuche es gleich noch einmal.")}</p>
                <Button
                  variant="outline"
                  className="h-11"
                  onClick={() => {
                    setStand({ art: "laedt" });
                    setVersuch((v) => v + 1);
                  }}
                >
                  {t("Erneut versuchen")}
                </Button>
              </>
            )}

            {aktuell.art === "gueltig" && (
              <>
                <p className="text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {t("In Dogity siehst du die Termine und Neuigkeiten deiner Gruppe. Dein Hund {hund} kannst du danach gleich anlegen.", { hund: aktuell.vorschau.dogName })}
                </p>

                {isLoading ? null : user ? (
                  <>
                    {aktuell.vorschau.clubName && (
                      <label className="flex min-h-11 items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          className="size-5 shrink-0 accent-primary"
                          checked={mitVerein}
                          onChange={(e) => setMitVerein(e.target.checked)}
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {t("Ich möchte auch dem Verein {verein} beitreten", { verein: aktuell.vorschau.clubName })}
                        </span>
                      </label>
                    )}
                    {fehler && (
                      <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
                        {fehler}
                      </p>
                    )}
                    <Button className="h-11" disabled={sendet} onClick={beitreten}>
                      {sendet ? t("Wird gesendet…") : t("Gruppe beitreten")}
                    </Button>
                    {aktuell.vorschau.clubName && (
                      <p className="text-center text-xs text-muted-foreground">
                        {t("Über den Verein entscheidet die Vereinsverwaltung, bevor du Mitglied wirst.")}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Link href={`/register?kurs=${kurs}`} className={cn(buttonVariants(), "h-11")}>
                      {t("Konto erstellen und beitreten")}
                    </Link>
                    <Link href={`/login?kurs=${kurs}`} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
                      {t("Ich habe schon ein Konto")}
                    </Link>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
        <RechtlicheLinks />
      </div>
    </main>
  );
}
