"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { sportartenCacheLeeren } from "@/lib/sportarten";
import { abmeldungNachholen, abmeldungSenden, api, ApiError, REFRESH_KEY, TOKEN_KEY, USER_KEY, ZUGRIFF_BIS_KEY } from "@/lib/api";
import { alleSicherungenLoeschen } from "@/lib/aufzeichnung-sicherung";
import { loescheGesehen } from "@/lib/feedback-gesehen";
import { abrufFaellig } from "@/lib/glocke";
import { leseCacheLeeren } from "@/lib/read-cache";
import { pushBeimAbmeldenEntfernen, setzeAppBadge } from "@/lib/push";
import { sitzungSpeichern, type AuthUser } from "@/lib/sitzung";
import { loescheStartPo } from "@/lib/start-po";
import type { AuthResponse } from "@/lib/types";

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  // null = noch nicht ermittelt (z.B. während des ersten Requests nach
  // Login). "Trainer-Sein" ist bewusst rein datengetrieben (mind. eine
  // geleitete Gruppe oder Vereins-Trainer-Zuweisung, siehe TODO.md
  // "Rollenswitch") statt über eine eigene Identity-Rolle abgebildet.
  isTrainer: boolean | null;
  // Ob die Person in einem Verein Mitglieder verwaltet (Mitgliederverwaltung,
  // Verwaltung) - auch ohne Trainer-Rolle. null = noch nicht ermittelt.
  managesMembers: boolean | null;
  // Mitglied in mindestens einem Verein (Mitgliedschaft angenommen) - für den Reiter "Verein". null = noch nicht ermittelt.
  clubMember: boolean | null;
  unreadNotificationCount: number;
  refreshUnreadNotificationCount: () => void;
  // Trainer-/Mitgliedsstatus neu holen, z. B. nach dem Beitritt zu einer Gruppe.
  refreshTrainerStatus: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    firstName: string,
    lastName: string,
    emailBenachrichtigungen?: boolean,
    locale?: string,
    vonGast?: boolean,
  ) => Promise<void>;
  // Gastzugang zum Ausprobieren: legt serverseitig ein Konto mit Beispieldaten an (siehe docs/GASTZUGANG.md).
  loginAlsGast: (locale?: string) => Promise<void>;
  updateUser: (patch: Partial<Pick<AuthUser, "firstName" | "lastName" | "email">>) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type TrainerStatus = { isTrainer: boolean; managesMembers: boolean; clubMember: boolean };
/** Der zuletzt bekannte Rollenstand mit der Person, zu der er gehört (siehe Start in AuthProvider). */
const STATUS_KEY = "dogity_trainer_status";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTrainer, setIsTrainer] = useState<boolean | null>(null);
  const [managesMembers, setManagesMembers] = useState<boolean | null>(null);
  const [clubMember, setClubMember] = useState<boolean | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  // Ob der Zähler schon einmal vom Server kam. Bis dahin ist die 0 nur der
  // Startwert - sie am App-Symbol anzuzeigen hieße, eine per Push gesetzte
  // Zahl beim Öffnen (oder bei fehlendem Netz) zu löschen.
  const [zaehlerBekannt, setZaehlerBekannt] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [statusTick, setStatusTick] = useState(0);

  useEffect(() => {
    // Eine offline begonnene Abmeldung geht dem Server zuerst zu: Sonst widerriefe sie später eine
    // neue Anmeldung. Angemeldet ist, wer seine Nutzerdaten hier hat (die Schlüssel liegen in Cookies).
    abmeldungNachholen().finally(() => {
      const storedUser = window.localStorage.getItem(USER_KEY);
      if (storedUser) {
        const gespeichert = JSON.parse(storedUser) as AuthUser;
        setUser(gespeichert);
        // Zuletzt bekannter Rollenstand derselben Person: Die untere Leiste steht beim Start gleich richtig,
        // statt "Verein"/"Trainer" nach der Antwort des Servers nachzuschieben. Der Server bleibt maßgeblich.
        try {
          const status = JSON.parse(window.localStorage.getItem(STATUS_KEY) ?? "null") as (TrainerStatus & { userId: string }) | null;
          if (status?.userId === gespeichert.userId) {
            setIsTrainer(status.isTrainer);
            setManagesMembers(status.managesMembers);
            // Ein gemerktes "nein" kann überholt sein (inzwischen aufgenommen); die Vereinsseiten leiteten sonst weg,
            // bevor der Server geantwortet hat. Bis dahin gilt "unbekannt".
            if (status.clubMember) setClubMember(true);
          }
        } catch {}
      }
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    // Reset bei Logout passiert direkt in logout(), nicht hier - sonst
    // synchrones setState im Effect-Body (siehe react-hooks/set-state-in-effect).
    if (!user) return;

    let cancelled = false;
    let wiederholung: ReturnType<typeof setTimeout> | undefined;
    const userId = user.userId;
    function ermittle(nochmal: boolean) {
      api
        .get<TrainerStatus>("/api/groups/my-trainer-status")
        .then((res) => {
          if (cancelled) return;
          setIsTrainer(res.isTrainer);
          setManagesMembers(res.managesMembers);
          setClubMember(res.clubMember);
          try {
            window.localStorage.setItem(STATUS_KEY, JSON.stringify({ userId, isTrainer: res.isTrainer, managesMembers: res.managesMembers, clubMember: res.clubMember }));
          } catch {}
        })
        .catch(() => {
          // Ein Fehler heißt "unbekannt" (null), nicht "kein Trainer": Sonst
          // verlöre eine Trainer:in bei einem Netzfehler das Trainer-Menü bis
          // zum Neuladen. Einmal nach kurzer Pause nachfragen, dann null lassen.
          if (!cancelled && nochmal) wiederholung = setTimeout(() => ermittle(false), 5_000);
        });
    }
    ermittle(true);
    return () => {
      cancelled = true;
      clearTimeout(wiederholung);
    };
  }, [user, statusTick]);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    let letzterAbruf = 0;
    function fetchUnreadCount() {
      letzterAbruf = Date.now();
      api
        .get<number>("/api/notifications/unread-count")
        .then((count) => {
          if (cancelled) return;
          setUnreadNotificationCount(count);
          setZaehlerBekannt(true);
        })
        .catch(() => {
          // Stiller Fehlschlag - die Glocke ist nur ein Komfort-Hinweis.
        });
    }

    fetchUnreadCount();
    // Kein WebSocket/SignalR (siehe Plan) - einfaches Polling reicht für die
    // Vereinsgröße dieser App, analog zum isTrainer-Abruf-Muster oben.
    // Im verdeckten Tab entfällt der Takt; beim Sichtbarwerden holt der
    // Listener unten den Stand nach.
    const interval = setInterval(() => {
      if (document.visibilityState !== "hidden") fetchUnreadCount();
    }, 60_000);

    // Zusätzlich beim Zurückkehren in die App: Im Hintergrund bremst der
    // Browser den Takt, und die Glocke zeigte sonst noch den alten Stand.
    // Höchstens alle 10 s - der Takt oben zählt als Abruf mit (siehe glocke.ts).
    function beiSichtbarwerden() {
      if (document.visibilityState === "visible" && abrufFaellig(letzterAbruf, Date.now())) fetchUnreadCount();
    }
    document.addEventListener("visibilitychange", beiSichtbarwerden);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", beiSichtbarwerden);
    };
  }, [user, refreshTick]);

  // Die Zahl am App-Symbol (Home-Bildschirm) folgt der Glocke: sobald der Zähler
  // vom Server da ist und bei jeder Änderung, beim Abmelden fällt sie auf 0. Ein
  // Push setzt sie ebenfalls (Service Worker) - das hier gleicht sie mit dem
  // tatsächlichen Stand ab, statt sie vorher mit dem Startwert 0 zu überschreiben.
  // Nicht überall unterstützt; ein Fehlschlag bleibt still (siehe setzeAppBadge).
  useEffect(() => {
    if (!user) {
      setzeAppBadge(0);
      return;
    }
    if (zaehlerBekannt) setzeAppBadge(unreadNotificationCount);
  }, [user, zaehlerBekannt, unreadNotificationCount]);

  function refreshUnreadNotificationCount() {
    setRefreshTick((t) => t + 1);
  }

  function refreshTrainerStatus() {
    setStatusTick((t) => t + 1);
  }

  function updateUser(patch: Partial<Pick<AuthUser, "firstName" | "lastName" | "email">>) {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      window.localStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function persist(response: AuthResponse) {
    sportartenCacheLeeren();
    setUser(await sitzungSpeichern(response));
  }

  async function login(email: string, password: string) {
    const response = await api.post<AuthResponse>("/api/auth/login", { email, password });
    await persist(response);
  }

  async function register(
    email: string,
    password: string,
    firstName: string,
    lastName: string,
    // "Wichtiges auch per E-Mail" aus dem Formular - vorausgewählt, daher "ja" als Vorgabe.
    emailBenachrichtigungen = true,
    // Die Oberflächensprache beim Registrieren: Der Server merkt sie sich und schreibt
    // Mails und Push von Anfang an in ihr (die Willkommensmail eingeschlossen).
    locale?: string,
    // Die Registrierung kam aus dem Gast-Banner; der Server zählt sie nur (Admin-Statistik "App ausprobieren").
    vonGast?: boolean,
  ) {
    const response = await api.post<AuthResponse>("/api/auth/register", {
      email,
      password,
      firstName,
      lastName,
      emailBenachrichtigungen,
      locale,
      fromGuest: vonGast || undefined,
    });
    await persist(response);
  }

  async function loginAlsGast(locale?: string) {
    const response = await api.post<AuthResponse>("/api/auth/guest", { locale });
    await persist(response);
  }

  function logout() {
    // Refresh-Token serverseitig widerrufen (nur dieses Gerät), damit ein
    // evtl. noch kopierter Token nach dem Logout wertlos ist. Fire-and-forget:
    // der lokale Logout darf nicht an einem Netzwerkfehler hängen.
    // Das Gerät gehört danach niemandem mehr: Push für diese Person hier beenden.
    // VOR dem Abmelden beim Server, die Anfrage braucht noch die Cookies (siehe
    // pushBeimAbmeldenEntfernen).
    pushBeimAbmeldenEntfernen();
    // Der Server widerruft den Token aus dem Cookie und löscht die Cookies. Offline bleibt ein Merker,
    // und der nächste Start holt es nach.
    void abmeldungSenden();
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
    window.localStorage.removeItem(ZUGRIFF_BIS_KEY);
    window.localStorage.removeItem(STATUS_KEY);
    alleSicherungenLoeschen();
    // Die gemerkte Prüfung vom Start gehört zur Person, nicht zum Gerät.
    loescheStartPo();
    // Ebenso der Merker, welches Trainer-Feedback schon gesehen wurde.
    loescheGesehen();
    // Hundeliste, Statistik, Tagebücher, Hundebilder - nichts davon bleibt
    // für die nächste Person am Gerät stehen. Noch nicht übertragene
    // Einträge bleiben dagegen: Sie gehören der Person (siehe
    // offline-queue.ts) und gehen hinaus, sobald sie sich wieder anmeldet.
    void leseCacheLeeren();
    sportartenCacheLeeren();
    setUser(null);
    setIsTrainer(null);
    setManagesMembers(null);
    setClubMember(null);
    setUnreadNotificationCount(0);
    setZaehlerBekannt(false);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isTrainer,
        managesMembers,
        clubMember,
        unreadNotificationCount,
        refreshUnreadNotificationCount,
        refreshTrainerStatus,
        login,
        register,
        loginAlsGast,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth muss innerhalb von <AuthProvider> verwendet werden.");
  return ctx;
}

export { ApiError };
