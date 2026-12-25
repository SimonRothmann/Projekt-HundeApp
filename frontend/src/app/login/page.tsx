"use client";

import { PasswortFeld } from "@/components/passwort-feld";
import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, ApiError } from "@/lib/auth-context";
import { beitrittMitMeldung, einladungscodeAus } from "@/lib/einladung";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PawPrint } from "lucide-react";
import { EnvBadge, isTestEnv } from "@/components/env-badge";
import { SupportButton } from "@/components/support-button";
import { AuthKopfzeile } from "@/components/auth-back-link";
import { WartungsBanner } from "@/components/wartungs-banner";
import { RechtlicheLinks } from "@/components/rechtliche-links";
import { GastZugangKnopf } from "@/components/gast-zugang-knopf";

// Nur für die Test-/Dev-Datenbank (DemoDataSeeder, siehe TODO.md) - existiert
// nicht in Production. Aktiv wenn NEXT_PUBLIC_ENV_LABEL=TEST beim Build war;
// NODE_ENV ist im produktiven Next.js-Build immer "production" (auch für die
// Test-Umgebung), reicht als Diskriminator also nicht aus.
// Die Klammer nennt die Besonderheit des Kontos (siehe docs/DEMO_DATEN.md) - kurz
// halten, die Knöpfe stehen zu zweit in einer Reihe (ein einzelner letzter füllt sie).
const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@dogity.test" },
  { label: "Trainer", email: "trainer@dogity.test" },
  { label: "Mitglied 1", email: "mitglied1@dogity.test" },
  { label: "Mitglied 2 (EN)", email: "mitglied2@dogity.test" },
  { label: "Interessent (AT)", email: "interessent@dogity.test" },
  { label: "Neuling (Hoopers)", email: "neuling@dogity.test" },
  { label: "Mitglied (CH)", email: "schweiz@dogity.test" },
  { label: "Ausbildungswart", email: "ausbildungswart@dogity.test" },
  { label: "Mitglieder-verwaltung", email: "mitgliederverwaltung@dogity.test" },
  { label: "Vorstand", email: "vorstand@dogity.test" },
  { label: "Training", email: "training@dogity.test" },
] as const;
const DEMO_PASSWORD = "Demo1234!";

/**
 * Formular samt Verweisen. Eigene Komponente, weil useSearchParams eine
 * Suspense-Grenze braucht - sonst ließe sich die Seite nicht vorab bauen.
 */
function LoginForm() {
  const t = useT();
  const { login } = useAuth();
  const router = useRouter();
  // Ein Einladungscode aus dem QR-Code des Vereins (/v/{code}). Nur in der
  // erwarteten Form, sonst wird er ignoriert - er landet nie in einer Adresse
  // oder einem Sprung, nur in genau einem API-Aufruf.
  const suchparameter = useSearchParams();
  const einladung = einladungscodeAus(suchparameter.get("einladung"));
  // Der persönliche Link einer Kursanmeldung (/kurs/{code}): Nach der Anmeldung geht es dorthin zurück.
  const kurs = einladungscodeAus(suchparameter.get("kurs"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function doLogin(loginEmail: string, loginPassword: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      await login(loginEmail, loginPassword);
      await weiter();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Anmeldung fehlgeschlagen."));
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Nach der Anmeldung: mit Einladungslink zur Beitrittsanfrage, sonst wie
   * bisher zur Startseite. Scheitert die Anfrage, ist das eine Meldung wert,
   * hält die Anmeldung aber nicht auf - das Konto steht ja.
   */
  async function weiter() {
    if (kurs) {
      router.push(`/kurs/${encodeURIComponent(kurs)}`);
      return;
    }
    if (einladung && (await beitrittMitMeldung(einladung, t))) {
      router.push("/clubs");
      return;
    }
    router.push("/dashboard");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await doLogin(email, password);
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{t("E-Mail")}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("Passwort")}</Label>
            <Link href="/forgot-password" className="text-xs text-primary-text underline-offset-4 hover:underline">
              {t("Passwort vergessen?")}
            </Link>
          </div>
          <PasswortFeld
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-11" disabled={isSubmitting}>
          {isSubmitting ? t("Anmelden…") : t("Anmelden")}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        {t("Noch kein Konto?")}{" "}
        <Link
          href={
            einladung
              ? `/register?einladung=${encodeURIComponent(einladung)}`
              : kurs
                ? `/register?kurs=${encodeURIComponent(kurs)}`
                : "/register"
          }
          className="text-primary-text underline underline-offset-4"
        >
          {t("Registrieren")}
        </Link>
      </p>
      <GastZugangKnopf className="mt-4 w-full" />
      {isTestEnv && (
        <div className="mt-6 border-t pt-4">
          <p className="mb-2 text-center text-xs text-muted-foreground">
            {t("Demo-Login (nur Test-Umgebung)")}
          </p>
          {/* Bei ungerader Zahl füllt der letzte Knopf die ganze Reihe, statt allein links zu stehen. */}
          <div className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.email}
                type="button"
                variant="outline"
                size="sm"
                // Notfalls umbrechen statt über den Rand ragen (320 px, andere Schriftart im Safari).
                className="h-auto min-h-7 whitespace-normal py-1 leading-tight"
                disabled={isSubmitting}
                onClick={() => doLogin(account.email, DEMO_PASSWORD)}
              >
                {account.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function LoginPage() {
  const t = useT();

  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-muted/40 p-4">
      <div className="flex w-full max-w-sm flex-col gap-3">
        <AuthKopfzeile />
        <WartungsBanner />
        <Card className="w-full">
          <CardHeader className="justify-items-center text-center">
            <PawPrint className="size-8 text-primary-text" />
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl"><h1>{t("Bei Dogity anmelden")}</h1></CardTitle>
              <EnvBadge />
            </div>
            <CardDescription>{t("Trainingstagebuch & Hundesport-Plattform")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense>
              <LoginForm />
            </Suspense>
            <div className="mt-6 flex justify-center">
              <SupportButton />
            </div>
          </CardContent>
        </Card>
        <RechtlicheLinks />
      </div>
    </main>
  );
}
