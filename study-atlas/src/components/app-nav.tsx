"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarRange, GraduationCap,
  House, ChartColumn,
  Brain, NotebookTabs, TimerReset, FolderOpen, ChevronLeft, ChevronRight,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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
  { id: "home", href: "/", label: "Home", icon: House },
  { id: "calendar", href: "/calendar", label: "Calendar", icon: CalendarRange },
  { id: "notes", href: "/study/notes", label: "Notes", icon: NotebookTabs },
  { id: "library", href: "/study/files", label: "Library", icon: FolderOpen },
  { id: "flashcards", href: "/study/flashcards", label: "Flashcards", icon: Brain },
  { id: "focus", href: "/study/focus", label: "Focus", icon: TimerReset },
  { id: "course-track", href: "/course-track", label: "Course Track", icon: GraduationCap },
  { id: "analysis", href: "/analysis", label: "Analysis", icon: ChartColumn },
  { id: "ai-studio", href: "/ai-studio", label: "Ask AI", icon: WandSparkles },
];

function readNavOrder() {
  if (typeof window === "undefined") return navItems.map((item) => item.id);

  try {
    const parsed = JSON.parse(window.localStorage.getItem(NAV_ORDER_KEY) ?? "[]") as string[];
    const known = new Set(navItems.map((item) => item.id));
    // Keep expanded destinations in the former Study position.
    const expanded = parsed.flatMap(id => {
      if (id === "analysis" && !parsed.includes("home")) return ["home", "analysis"];
      if (id === "study") return ["flashcards", "notes", "focus", "library"];
      return [id];
    });
    const saved = [...new Set(expanded.filter(id => known.has(id)))];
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
  if (href === "/") return pathname === "/";

  return pathname === href || pathname.startsWith(`${href}/`);
}

// Leave room for the edge fades and focus ring without scrolling the page.
function revealDestination(row: HTMLElement, link: HTMLElement) {
  const left = link.offsetLeft - row.scrollLeft;
  if (row.clientWidth && (left < 20 || left + link.offsetWidth > row.clientWidth - 20)) {
    row.scrollLeft = link.offsetLeft + (link.offsetWidth - row.clientWidth) / 2;
  }
}

export function AppNav() {
  const pathname = usePathname();
  const items = useOrderedNavItems();
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const active = items.filter(item => isActivePath(pathname, item.href))
    .sort((a,b) => b.href.length - a.href.length)[0];

  useEffect(() => {
    const row = strip.current!;
    function measure() {
      setEdges({ left: row.scrollLeft > 1, right: row.scrollWidth - row.clientWidth - row.scrollLeft > 1 });
    }
    function reveal() {
      const link = row.querySelector<HTMLElement>("a:focus-visible") ??
        row.querySelector<HTMLElement>("a[aria-current]");
      if (link) revealDestination(row, link);
      measure();
    }
    const resize = new ResizeObserver(reveal);
    resize.observe(row);
    row.addEventListener("scroll", measure);
    reveal();
    return () => {
      resize.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [active, items]);

  function scroll(direction: number) {
    const row = strip.current!;
    row.scrollBy({ left: direction * row.clientWidth * .8 });
  }
  return (
    <nav className="atlas-nav" aria-label="Primary navigation">
      <button type="button" aria-label="Earlier destinations" disabled={!edges.left}
        onClick={() => scroll(-1)}><ChevronLeft size={18}/></button>
      <div ref={strip} className="atlas-links">
        {items.map(({ id, href, label, icon: Icon }) => (
          <Link key={id} data-page={id} href={href} aria-current={active?.id === id ? "page" : undefined}
            onFocus={(event) => {
              if (strip.current && event.currentTarget.matches(":focus-visible")) {
                revealDestination(strip.current, event.currentTarget);
              }
            }}
            onClick={() => trackStudyAtlasEvent("navigation_click", { section: id, variant: "top" })}
            className="no-control-motion flex min-h-11 shrink-0 items-center justify-center gap-2 px-3 text-sm font-semibold transition-colors">
            <Icon size={17} aria-hidden />
            {label}
          </Link>
        ))}
      </div>
      <button type="button" aria-label="Later destinations" disabled={!edges.right}
        onClick={() => scroll(1)}><ChevronRight size={18}/></button>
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
    <div className="order-list">
      {orderedItems.map((item, index) => {
        const Icon = item.icon;
        return (
          <div key={item.id} className="preference-row">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="h-4 w-4 text-[color:var(--accent)]" strokeWidth={2.2} />
              {item.label}
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => move(item.id, -1)}
                disabled={index === 0}
                className="order-button"
                aria-label={`Move ${item.label} up`}
              >
                <ArrowUp className="size-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => move(item.id, 1)}
                disabled={index === orderedItems.length - 1}
                className="order-button"
                aria-label={`Move ${item.label} down`}
              >
                <ArrowDown className="size-4" strokeWidth={2.2} />
              </button>
            </span>
          </div>
        );
      })}
      <button
        type="button"
        onClick={reset}
        className="tool ghost mt-3 text-sm"
      >
        Reset navigation order
      </button>
    </div>
  );
}
