"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Brain,
  CalendarRange,
  Files,
  LayoutDashboard,
  ListChecks,
  NotebookTabs,
  Settings,
  TimerReset,
  UserCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const NAV_ORDER_KEY = "study-atlas-nav-order";
const NAV_ORDER_EVENT = "study-atlas-nav-order-change";

export type NavItem = {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  { id: "overview", href: "/", label: "Overview", icon: LayoutDashboard },
  { id: "library", href: "/library", label: "Book Database", icon: Files },
  { id: "flashcards", href: "/flashcards", label: "Flashcards", icon: Brain },
  { id: "notes", href: "/notes", label: "Notes", icon: NotebookTabs },
  { id: "course-track", href: "/course-track", label: "Course Track", icon: ListChecks },
  { id: "calendar", href: "/calendar", label: "Calendar", icon: CalendarRange },
  { id: "pomodoro", href: "/pomodoro", label: "Pomodoro", icon: TimerReset },
  { id: "account", href: "/account", label: "Sign in", icon: UserCircle },
  { id: "settings", href: "/settings", label: "Settings", icon: Settings },
];

function readNavOrder() {
  if (typeof window === "undefined") return navItems.map((item) => item.id);

  try {
    const parsed = JSON.parse(window.localStorage.getItem(NAV_ORDER_KEY) ?? "[]") as string[];
    const known = new Set(navItems.map((item) => item.id));
    const saved = parsed.filter((id) => known.has(id));
    const missing = navItems.map((item) => item.id).filter((id) => !saved.includes(id));
    return [...saved, ...missing];
  } catch {
    return navItems.map((item) => item.id);
  }
}

export function saveNavOrder(order: string[]) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(order));
  window.dispatchEvent(new Event(NAV_ORDER_EVENT));
}

export function useOrderedNavItems() {
  const [order, setOrder] = useState(() => navItems.map((item) => item.id));

  useEffect(() => {
    const sync = () => setOrder(readNavOrder());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(NAV_ORDER_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(NAV_ORDER_EVENT, sync);
    };
  }, []);

  return useMemo(() => {
    const itemMap = new Map(navItems.map((item) => [item.id, item]));
    return order.map((id) => itemMap.get(id)).filter(Boolean) as NavItem[];
  }, [order]);
}

function isActivePath(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav({
  variant = "desktop",
  collapsed = false,
}: {
  variant?: "desktop" | "mobile";
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const orderedItems = useOrderedNavItems();

  return (
    <nav
      className={
        variant === "mobile"
          ? "flex gap-2 overflow-x-auto pb-1"
          : "grid gap-2"
      }
      aria-label="Primary navigation"
    >
      {orderedItems.map((item) => {
        const Icon = item.icon;
        const active = isActivePath(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            title={collapsed && variant === "desktop" ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center rounded-xl border text-sm font-medium transition ${
              collapsed && variant === "desktop"
                ? "justify-center px-3 py-3"
                : "gap-3 px-4 py-3"
            } ${
              active
                ? "border-[color:var(--accent)] bg-[color:var(--accent-soft)] text-[color:var(--foreground)] shadow-[0_10px_24px_var(--shadow-color)]"
                : "border-transparent text-[color:var(--foreground-soft)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--panel)] hover:text-[color:var(--foreground)]"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span className={collapsed && variant === "desktop" ? "sr-only" : ""}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function NavOrderManager() {
  const orderedItems = useOrderedNavItems();

  function move(id: string, direction: -1 | 1) {
    const order = orderedItems.map((item) => item.id);
    const index = order.indexOf(id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return;
    const next = [...order];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    saveNavOrder(next);
  }

  function reset() {
    saveNavOrder(navItems.map((item) => item.id));
  }

  return (
    <div className="grid gap-2">
      {orderedItems.map((item, index) => {
        const Icon = item.icon;
        return (
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="h-4 w-4 text-[color:var(--accent)]" />
              {item.label}
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => move(item.id, -1)}
                disabled={index === 0}
                className="rounded-full border border-[color:var(--border-soft)] p-1.5 disabled:opacity-35"
                aria-label={`Move ${item.label} up`}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => move(item.id, 1)}
                disabled={index === orderedItems.length - 1}
                className="rounded-full border border-[color:var(--border-soft)] p-1.5 disabled:opacity-35"
                aria-label={`Move ${item.label} down`}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </span>
          </div>
        );
      })}
      <button
        type="button"
        onClick={reset}
        className="mt-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold"
      >
        Reset navigation order
      </button>
    </div>
  );
}
