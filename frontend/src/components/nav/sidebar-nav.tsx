"use client";

import { ViewTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { coreNavItems, profileNavItem, trainerNavItem, adminNavItem, vereinNavItem } from "@/components/nav/nav-items";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/nav/notification-bell";
import { useAuth } from "@/lib/auth-context";
import { usePreferences } from "@/lib/preferences-context";
import { PawPrint } from "lucide-react";
import { EnvBadge } from "@/components/env-badge";
import { useT } from "@/lib/i18n";
import { useNeuerungenUngelesen } from "@/lib/neuerungen-gelesen";
import { useVorschauVereinsleben } from "@/lib/system-features";

export function SidebarNav() {
  const pathname = usePathname();
  const { user, isTrainer, clubMember } = useAuth();
  const vorschau = useVorschauVereinsleben();
  const { moduleEnabled } = usePreferences();
  const t = useT();
  const neuerungenUngelesen = useNeuerungenUngelesen();
  // Wie in der unteren Navigation: Ein ausgeblendetes Modul verschwindet auch
  // aus dem Menü.
  const items = [
    ...coreNavItems,
    // Vorschau Vereinsleben: "Verein" (das Zuhause der Mitglieder) steht zusätzlich zu "Vereine" (Liste, Beitritt).
    ...(vorschau && clubMember ? [vereinNavItem] : []),
    ...(isTrainer ? [trainerNavItem] : []),
    profileNavItem,
    ...(user?.roles.includes("ADMIN") ? [adminNavItem] : []),
  ].filter((item) => !item.module || moduleEnabled(item.module));

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border/60 bg-sidebar/80 p-4 backdrop-blur-xl md:flex print:hidden">
      <div className="mb-6 flex items-center justify-between gap-2 px-2">
        <div className="flex items-center gap-2">
          <PawPrint className="size-6 text-primary-text" />
          <span className="text-gradient text-lg font-bold tracking-tight">Dogity</span>
          <EnvBadge />
        </div>
        <NotificationBell />
      </div>
      <nav className="flex flex-1 flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const isActive = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              transitionTypes={["reiter"]}
              className={cn(
                "relative isolate flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150",
                isActive
                  ? "text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              {/* Die aktive Fläche gleitet beim Reiterwechsel zum neuen Reiter (hinter Symbol und Text, daher -z-10). */}
              {isActive && (
                <ViewTransition name="reiter-flaeche" share={{ reiter: "reiter-pille", default: "none" }} default="none">
                  <span
                    aria-hidden
                    className="absolute inset-0 -z-10 rounded-lg bg-sidebar-accent shadow-[var(--shadow-sm)] ring-1 ring-primary/15"
                  />
                </ViewTransition>
              )}
              <Icon className={cn("size-4", isActive && "text-primary-text")} />
              {t(label)}
              {href === profileNavItem.href && neuerungenUngelesen && (
                <span className="size-2 rounded-full bg-primary">
                  <span className="sr-only">{t("Neu")}</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center justify-between px-2">
        <span className="text-xs text-muted-foreground">{t("Darstellung")}</span>
        <ThemeToggle />
      </div>
    </aside>
  );
}
