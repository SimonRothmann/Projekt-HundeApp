"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { TEXTLAENGE } from "@/lib/textlaengen";
import { bezahltBisPlusEinJahr, testzeitEnde, type Vereinspaket } from "@/lib/vereinspaket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, BottomSheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const textareaClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/85 dark:focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/**
 * Vereinspaket eines Vereins bearbeiten (nur Admin): Testzeit, Bezahlt bis, Rechnungsdaten und eine Notiz nur für den
 * Betreiber. Es sperrt nichts - der Stand ist eine Auskunft.
 */
export function VereinspaketSheet({
  paket,
  onOpenChange,
  onGespeichert,
}: {
  paket: Vereinspaket | null;
  onOpenChange: (offen: boolean) => void;
  onGespeichert: () => void;
}) {
  const t = useT();
  return (
    <Sheet open={paket !== null} onOpenChange={onOpenChange}>
      <BottomSheetContent>
        <SheetHeader>
          <SheetTitle>{t("Vereinspaket")}</SheetTitle>
          <SheetDescription className="[overflow-wrap:anywhere]">{paket?.clubName}</SheetDescription>
        </SheetHeader>
        {/* Erst beim Öffnen aufgebaut: Das Formular startet mit den Werten des gewählten Vereins. */}
        {paket && <Formular key={paket.clubId} paket={paket} onGespeichert={onGespeichert} />}
      </BottomSheetContent>
    </Sheet>
  );
}

function Formular({ paket, onGespeichert }: { paket: Vereinspaket; onGespeichert: () => void }) {
  const t = useT();
  const [testBis, setTestBis] = useState(paket.testBis ?? "");
  const [bezahltBis, setBezahltBis] = useState(paket.bezahltBis ?? "");
  const [name, setName] = useState(paket.rechnungsname ?? "");
  const [anschrift, setAnschrift] = useState(paket.rechnungsanschrift ?? "");
  const [email, setEmail] = useState(paket.rechnungsEmail ?? "");
  const [notiz, setNotiz] = useState(paket.notiz ?? "");
  const [speichert, setSpeichert] = useState(false);

  async function speichern(e: FormEvent) {
    e.preventDefault();
    setSpeichert(true);
    try {
      await api.put(`/api/admin/clubs/${paket.clubId}/paket`, {
        testBis: testBis || null,
        bezahltBis: bezahltBis || null,
        rechnungsname: name,
        rechnungsanschrift: anschrift,
        rechnungsEmail: email,
        notiz,
      });
      toast.success(t("Vereinspaket gespeichert."));
      onGespeichert();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Vereinspaket konnte nicht gespeichert werden."));
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <form onSubmit={speichern} className="flex min-w-0 flex-col gap-4 overflow-y-auto p-4 pt-0">
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-test">{t("Testzeit bis (einschließlich)")}</Label>
        <Input id="vp-test" type="date" value={testBis} onChange={(e) => setTestBis(e.target.value)} className="min-w-0" />
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setTestBis(testzeitEnde())}>
            {t("3 Monate Testzeit")}
          </Button>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-bezahlt">{t("Bezahlt bis (einschließlich)")}</Label>
        <Input id="vp-bezahlt" type="date" value={bezahltBis} onChange={(e) => setBezahltBis(e.target.value)} className="min-w-0" />
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setBezahltBis(bezahltBisPlusEinJahr(bezahltBis || null))}>
            {t("+1 Jahr")}
          </Button>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-name">{t("Rechnungsname")}</Label>
        <Input
          id="vp-name"
          value={name}
          maxLength={TEXTLAENGE.paketRechnungsname}
          placeholder={t("z. B. Hundesportverein Musterstadt e.V., z. Hd. Kassenwart")}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-anschrift">{t("Rechnungsanschrift")}</Label>
        <textarea
          id="vp-anschrift"
          rows={3}
          className={textareaClass}
          value={anschrift}
          maxLength={TEXTLAENGE.paketRechnungsanschrift}
          onChange={(e) => setAnschrift(e.target.value)}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-email">{t("E-Mail für die Rechnung")}</Label>
        <Input id="vp-email" type="email" value={email} maxLength={TEXTLAENGE.paketRechnungsEmail} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="vp-notiz">{t("Notiz (nur für dich)")}</Label>
        <textarea
          id="vp-notiz"
          rows={3}
          className={textareaClass}
          value={notiz}
          maxLength={TEXTLAENGE.paketNotiz}
          onChange={(e) => setNotiz(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={speichert} className="coarse:min-h-11">
        {speichert ? t("Speichert…") : t("Speichern")}
      </Button>
    </form>
  );
}
