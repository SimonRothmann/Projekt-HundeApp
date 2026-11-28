import Link from "next/link";
import type { ComponentType } from "react";
import { ChevronRight } from "lucide-react";

/** Eine Zeile der Werkzeugliste (Trainer-Übersicht und "Für dein Amt" auf der Vereinsseite): Symbol, Titel, eine Zeile Erklärung. */
export function Werkzeug({
  href,
  icon: Icon,
  titel,
  zeile,
}: {
  href: string;
  icon: ComponentType<{ className?: string }>;
  titel: string;
  zeile: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/30 coarse:min-h-14"
      >
        <Icon className="size-5 shrink-0 text-primary-text" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{titel}</span>
          <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{zeile}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
