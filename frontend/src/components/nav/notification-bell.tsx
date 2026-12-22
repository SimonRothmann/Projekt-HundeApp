"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Notification } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { usePush } from "@/lib/use-push";
import { istTouchGeraet } from "@/lib/geraet";

import { useSprache, useT } from "@/lib/i18n";
import { ortsformat } from "@/lib/ortsformat";
export function NotificationBell() {
  const t = useT();
  const ort = ortsformat(useSprache());
  const { unreadNotificationCount, refreshUnreadNotificationCount } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  // Erst beim Öffnen lesen: Die Glocke steht auf jeder Seite. Nur auf Handy
  // und Tablet ("aufs Handy"); am Rechner bleibt Push im Profil.
  const [mobil] = useState(() => typeof window !== "undefined" && istTouchGeraet());
  const push = usePush(open && mobil);

  async function loadNotifications() {
    try {
      const data = await api.get<Notification[]>("/api/notifications");
      setNotifications(data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Benachrichtigungen konnten nicht geladen werden."));
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) loadNotifications();
  }

  async function handleClick(notification: Notification) {
    if (!notification.isRead) {
      try {
        await api.post(`/api/notifications/${notification.id}/read`);
        setNotifications((prev) => prev?.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)) ?? null);
        refreshUnreadNotificationCount();
      } catch {
        // Stiller Fehlschlag - Navigation soll trotzdem funktionieren.
      }
    }
    if (notification.linkPath) {
      setOpen(false);
      router.push(notification.linkPath);
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.post("/api/notifications/read-all");
      setNotifications((prev) => prev?.map((n) => ({ ...n, isRead: true })) ?? null);
      refreshUnreadNotificationCount();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Aktion fehlgeschlagen."));
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            // Sonst liest ein Screenreader nur die Zahl am Symbol vor - oder gar nichts.
            aria-label={
              unreadNotificationCount > 0
                ? t("Benachrichtigungen, {n} ungelesen", { n: unreadNotificationCount })
                : t("Benachrichtigungen")
            }
          >
            <Bell className="size-5" />
            {unreadNotificationCount > 0 && (
              <Badge variant="destructive" className="absolute -right-1 -top-1 h-4 min-w-4 px-1 text-[10px]">
                {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
              </Badge>
            )}
          </Button>
        }
      />
      <PopoverContent aria-label={t("Benachrichtigungen")}>
        <div className="flex items-center justify-between border-b p-3">
          <span className="text-sm font-medium">{t("Benachrichtigungen")}</span>
          {notifications && notifications.some((n) => !n.isRead) && (
            <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
{t("Alle gelesen")}
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {notifications === null ? (
            <p className="p-3 text-sm text-muted-foreground">{t("Lädt…")}</p>
          ) : notifications.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">{t("Keine Benachrichtigungen.")}</p>
          ) : (
            <ul>
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleClick(n)}
                    className="flex w-full flex-col gap-0.5 border-b px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-accent/40"
                  >
                    <span className={n.isRead ? "text-muted-foreground" : "font-medium"}>{n.message}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(n.createdAt).toLocaleDateString(ort, { day: "2-digit", month: "2-digit", year: "numeric" })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* Wer hier nachsieht, will Meldungen - genau der richtige Moment, sie
            auch aufs Handy anzubieten. Bleibt, solange Push aus ist. */}
        {mobil && push.zustand === "aus" && (
          <div className="flex items-center gap-2 border-t p-3">
            <BellRing className="size-4 shrink-0 text-primary-text" aria-hidden />
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">{t("Auch als Mitteilung aufs Handy")}</span>
            <Button size="sm" disabled={push.arbeitet} onClick={() => void push.einschalten()}>
              {t("Einschalten")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
