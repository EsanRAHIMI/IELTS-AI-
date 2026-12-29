"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  BookText,
  Quote,
  Layers,
  GraduationCap,
  CalendarDays,
  BookOpen,
  ListChecks,
  TrendingUp,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import packageInfo from "../package.json";

const builtAt = process.env.NEXT_PUBLIC_BUILD_TIMESTAMP;

const nav = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/import", label: "Sources", icon: Upload },
  { href: "/vocabulary", label: "Words", icon: BookText },
  { href: "/phrases", label: "Phrases", icon: Quote },
  { href: "/patterns", label: "Patterns", icon: Layers },
  { href: "/study", label: "Study", icon: GraduationCap },
  { href: "/daily-plan", label: "Daily plan", icon: CalendarDays },
  { href: "/academic", label: "IELTS Academic", icon: BookOpen },
  { href: "/quiz", label: "Quiz", icon: ListChecks },
  { href: "/progress", label: "Stats", icon: TrendingUp },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-2 border-b px-6 text-base font-semibold">
        <GraduationCap className="h-6 w-6 text-accent" />
        <span>IELTS Mastery</span>
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
        {nav.map((item) => {
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors lg:min-h-0",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <footer className="shrink-0 border-t px-6 py-3 text-left text-xs tabular-nums text-muted-foreground">
        <span className="font-medium">v{packageInfo.version}</span>
        {builtAt && (
          <time dateTime={builtAt} className="mt-1 block" title="Build time in UTC">
            {builtAt.slice(0, 10)} · {builtAt.slice(11, 16)} UTC
          </time>
        )}
      </footer>
    </div>
  );
}
