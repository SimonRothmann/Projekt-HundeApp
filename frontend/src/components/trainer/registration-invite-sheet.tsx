"use client";

import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useSprache, useT } from "@/lib/i18n";
import { kursUrl } from "@/lib/kurs";
import { ortsformat } from "@/lib/ortsformat";
import type { GroupRegistration, KursEinladung } from "@/lib/types";
import { kopiereText, teileLink } from "@/lib/zwischenablage";
import { Button } from "@/components/ui/button";
import { QrCode } from "@/components/ui/qr-code";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * "Zur App einladen": persönlicher, einmaliger Link einer Kursanmeldung (14 Tage gültig) mit QR-Code zum Zeigen und
 * Teilen. Beim Öffnen wird ein neuer Link erzeugt - ein früherer dieser Anmeldung ist damit ungültig.
 * Es geht nichts automatisch an die Person: Die Trainer:in verschickt den Link selbst.
 */
export function RegistrationInviteSheet({
  registrierung,
  groupName,
  onOffenChange,
  onErzeugt,
}: {
  /** null = Sheet geschlossen. */
  registrierung: GroupRegistration | null;
  groupName: string;
  onOffenChange: (offen: boolean) => void;
  /** Der Link steht - die Liste zeigt dann "Einladung offen bis ...". */
  onErzeugt: (id: string, gueltigBis: string) => void;
}) {
  const t = useT();
  return (
    <Sheet open={registrierung !== null} onOpenChange={onOffenChange}>
      <BottomSheetContent>
        {registrierung && <Inhalt key={registrierung.id} registrierung={registrierung} groupName={groupName} onErzeugt={onErzeugt} />}
        <SheetDescription className="sr-only">{t("Persönlicher Link zur Gruppe")}</SheetDescription>
      </BottomSheetContent>
    </Sheet>
  );
}

function Inhalt({
  registrierung,
  groupName,
  onErzeugt,
}: {
  registrierung: GroupRegistration;
  groupName: string;
  onErzeugt: (id: string, gueltigBis: string) => void;
}) {
  const t = useT();
  const ort = ortsformat(useSprache());
  const [einladung, setEinladung] = useState<KursEinladung | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let abgebrochen = false;
    api
      .post<KursEinladung>(`/api/group-registrations/${registrierung.id}/invite`)
      .then((e) => {
        if (abgebrochen) return;
        setEinladung(e);
        onErzeugt(registrierung.id, e.gueltigBis);
      })
      .catch((err) => {
        if (!abgebrochen) setFehler(err instanceof ApiError ? err.message : t("Der Link konnte nicht erzeugt werden."));
      });
    return () => {
      abgebrochen = true;
    };
    // t und onErzeugt nur für Fehlermeldung bzw. Rückmeldung; ein Wechsel soll keinen zweiten Link erzeugen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registrierung.id]);

  const link = einladung ? kursUrl(window.location.origin, einladung.pfad.replace(/^\/kurs\//, "")) : null;

  async function kopieren() {
    if (!link) return;
    if (await kopiereText(link)) toast.success(t("Link kopiert."));
    else toast.error(t("Link konnte nicht kopiert werden. Markiere ihn und kopiere ihn von Hand."));
  }

  async function teilen() {
    if (!link) return;
    const ausgang = await teileLink({
      title: t("Einladung zur Gruppe {gruppe}", { gruppe: groupName }),
      text: t("Hallo {vorname}, hier ist dein Zugang zur Gruppe {gruppe} in Dogity:", { vorname: registrierung.firstName, gruppe: groupName }),
      url: link,
    });
    if (ausgang === "nichtVerfuegbar") await kopieren();
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{t("Zur App einladen")}</SheetTitle>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {t("{name} kommt mit diesem Link in die Gruppe {gruppe}. Der Link gilt 14 Tage und lässt sich nur einmal verwenden.", {
            name: `${registrierung.firstName} ${registrierung.lastName}`.trim(),
            gruppe: groupName,
          })}
        </p>
      </SheetHeader>
      <div className="flex min-w-0 flex-col gap-4 px-4 pb-4">
        {!link && !fehler && (
          <div aria-busy="true">
            <span className="sr-only">{t("Lädt…")}</span>
            <div className="h-24 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
        )}
        {fehler && (
          <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
            {fehler}
          </p>
        )}
        {link && einladung && (
          <>
            <div className="flex justify-center">
              <QrCode wert={link} beschreibung={t("QR-Code mit dem persönlichen Link zur Gruppe {gruppe}", { gruppe: groupName })} className="w-44 border" />
            </div>
            <p className="min-w-0 rounded-md border border-surface-border bg-surface px-3 py-2 text-xs [overflow-wrap:anywhere]">{link}</p>
            <p className="text-xs text-muted-foreground">
              {t("Gültig bis {datum}", { datum: new Date(einladung.gueltigBis).toLocaleDateString(ort, { day: "2-digit", month: "2-digit", year: "numeric" }) })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button className="h-11" onClick={teilen}>
                <Share2 className="size-4" />
                {t("Link teilen")}
              </Button>
              <Button variant="ghost" className="h-11 text-primary-text" onClick={kopieren}>
                <Copy className="size-4" />
                {t("Link kopieren")}
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
