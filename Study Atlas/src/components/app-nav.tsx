"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarRange,
  LayoutDashboard,
  PanelsTopLeft,
  Settings,
  UserCircle,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { trackStudyAtlasEvent } from "@/lib/client-analytics";

const NAV_ORDER_KEY = "study-atlas-nav-order";
const NAV_ORDER_EVENT = "study-atlas-nav-order-change";

export type NavItem = {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  { id: "analysis", href: "/analysis", label: "Analysis", icon: LayoutDashboard },
  { id: "study", href: "/study", label: "Study", icon: PanelsTopLeft },
  { id: "calendar", href: "/calendar", label: "Calendar", icon: CalendarRange },
  { id: "ai-studio", href: "/ai-studio", label: "AI Studio", icon: WandSparkles },
  { id: "settings", href: "/settings", label: "Settings", icon: Settings },
  { id: "account", href: "/account", label: "Account", icon: UserCircle },
];

const topNavItemIds = new Set([
  "analysis",
  "study",
  "calendar",
  "ai-studio",
]);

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
  if (href === "/analysis") {
    return pathname === "/" || pathname === "/analysis";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav({
  variant = "desktop",
  collapsed = false,
}: {
  variant?: "desktop" | "mobile" | "top";
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const orderedItems = useOrderedNavItems();
  const visibleItems = variant === "top" ? orderedItems.filter((item) => topNavItemIds.has(item.id)) : orderedItems;

  return (
    <nav
      className={
        variant === "top"
          ? "inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-white/42 p-1 ring-1 ring-white/55 backdrop-blur dark:bg-white/7 dark:ring-white/10"
          : variant === "mobile"
            ? "flex flex-wrap gap-2 pb-1"
          : "grid gap-2"
      }
      aria-label="Primary navigation"
    >
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const active = isActivePath(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            title={collapsed && variant === "desktop" ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            onClick={() => trackStudyAtlasEvent("navigation_click", { section: item.id, variant })}
            className={`no-control-motion flex min-h-11 shrink-0 items-center rounded-full text-sm font-bold transition-colors duration-100 ${
              collapsed && variant === "desktop"
                ? "mx-auto h-12 w-12 justify-center px-0 py-0"
                : variant === "top"
                  ? "gap-2 px-4 py-2.5 text-sm"
                  : "gap-3 px-4 py-3"
            } ${
              active
                ? variant === "top"
                  ? "bg-white text-[color:var(--foreground)] shadow-[0_10px_24px_rgba(40,69,68,0.07)] dark:bg-white dark:text-black dark:shadow-none"
                  : "border border-white/65 bg-[var(--nav-active-bg)] text-[color:var(--foreground)] shadow-[0_10px_24px_rgba(40,69,68,0.08)] dark:border-white/12 dark:shadow-none"
                : variant === "mobile" || variant === "top"
                  ? variant === "top"
                    ? "text-[color:var(--foreground-soft)] hover:bg-white/45 hover:text-[color:var(--foreground)] dark:hover:bg-white/10"
                    : "border border-[color:var(--border-soft)] bg-[var(--nav-bg)] text-[color:var(--foreground-soft)] hover:bg-[var(--nav-active-bg)] hover:text-[color:var(--foreground)]"
                  : "bg-[var(--nav-bg)] text-[color:var(--foreground-soft)] hover:bg-[var(--nav-active-bg)] hover:text-[color:var(--foreground)]"
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={2.2} />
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
          <div key={item.id} className="flex items-center justify-between gap-3 rounded-[1.2rem] border border-[color:var(--border-soft)] bg-white/70 px-3 py-2">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="h-4 w-4 text-[color:var(--accent)]" strokeWidth={2.2} />
              {item.label}
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => move(item.id, -1)}
                disabled={index === 0}
                className="rounded-full border border-[color:var(--border-soft)] bg-white p-1.5 disabled:opacity-35"
                aria-label={`Move ${item.label} up`}
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => move(item.id, 1)}
                disabled={index === orderedItems.length - 1}
                className="rounded-full border border-[color:var(--border-soft)] bg-white p-1.5 disabled:opacity-35"
                aria-label={`Move ${item.label} down`}
              >
                <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
            </span>
          </div>
        );
      })}
      <button
        type="button"
        onClick={reset}
        className="mt-2 rounded-full bg-black px-4 py-3 text-sm font-bold text-white hover:bg-[#193532]"
      >
        Reset navigation order
      </button>
    </div>
  );
}
