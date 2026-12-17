"use client";

import { useFolioIndicator } from "./use-folio-indicator";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarRange, GraduationCap,
  House, ChartColumn,
  Brain, CircleHelp, NotebookTabs, TimerReset, FolderOpen, ChevronDown,
  WandSparkles, Ellipsis,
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
  { id: "home", href: "/", label: "Today", icon: House },
  { id: "calendar", href: "/calendar", label: "Calendar", icon: CalendarRange },
  { id: "notes", href: "/study/notes", label: "Notes", icon: NotebookTabs },
  { id: "library", href: "/study/files", label: "Library", icon: FolderOpen },
  { id: "flashcards", href: "/study/flashcards", label: "Cards", icon: Brain },
  { id: "questions", href: "/study/questions", label: "Questions", icon: CircleHelp },
  { id: "focus", href: "/study/focus", label: "Focus", icon: TimerReset },
  { id: "course-track", href: "/course-track", label: "Course Track", icon: GraduationCap },
  { id: "analysis", href: "/analysis", label: "Analysis", icon: ChartColumn },
  { id: "ai-studio", href: "/ai-studio", label: "Ask AI", icon: WandSparkles },
];

const topCount = 5;
const defaultNavOrder = ["home", "notes", "calendar", "focus", "flashcards", "questions", "library", "course-track", "analysis", "ai-studio"];

function readNavOrder() {
  if (typeof window === "undefined") return defaultNavOrder;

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
    const missing = defaultNavOrder.filter((id) => !saved.includes(id));
    return [...saved, ...missing];
  } catch {
    return defaultNavOrder;
  }
}

export function saveNavOrder(order: string[]) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(order));
  window.dispatchEvent(new Event(NAV_ORDER_EVENT));
}

export function useOrderedNavItems() {
  const [order, setOrder] = useState(defaultNavOrder);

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

export function AppNav() {
  const pathname = usePathname();
  const items = useOrderedNavItems();
  const disclosure = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const primary = items.slice(0, topCount);
  const secondary = items.slice(topCount);
  const active = items.filter(item => isActivePath(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const indicator = useFolioIndicator(active?.id);
  const fromMore = active && secondary.some(item => item.id === active.id);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function link({ id, href, label, icon: Icon }: NavItem, extra = false) {
    const text = label;
    return <Link key={id} data-page={id} href={href} title={id === "home" ? "Today’s study plan" : label}
      aria-current={active?.id === id ? "page" : undefined}
      className="no-control-motion"
      onClick={() => {
        setOpen(false);
        trackStudyAtlasEvent("navigation_click", { section: id, variant: extra ? "more" : "top" });
      }}>
      {extra && <Icon size={17} aria-hidden />}
      <span>{text}</span>
    </Link>;
  }
  return (
    <nav className="atlas-nav" aria-label="Primary navigation">
      <div className="atlas-links" ref={indicator}>{primary.map(item => link(item))}</div>
      <div className="folio-more" ref={disclosure}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={event => {
          if (!open || event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }}>
        <button type="button" className="folio-more-trigger" ref={trigger}
          aria-label={fromMore ? "More destinations, current page: " + active.label : "More destinations"}
          aria-expanded={open} aria-controls="folio-more-destinations" data-active={Boolean(fromMore)}
          onClick={() => setOpen(value => !value)}>
          More <ChevronDown size={13} aria-hidden />
        </button>
        <div id="folio-more-destinations" className="folio-more-panel" hidden={!open}>
          {secondary.map(item => link(item, true))}
        </div>
      </div>
    </nav>
  );
}

const tabIds = ["home", "notes", "focus", "flashcards"];

/** Phone-only bottom tab bar; hidden by CSS from 640px up, where AppNav shows. */
export function AppTabBar() {
  const pathname = usePathname();
  const disclosure = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const ordered = useOrderedNavItems();
  const tabs = ordered.filter(item => tabIds.includes(item.id));
  const more = ordered.filter(item => !tabIds.includes(item.id));
  const active = ordered.filter(item => isActivePath(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const fromMore = active && more.some(item => item.id === active.id);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function link({ id, href, label, icon: Icon }: NavItem, extra = false) {
    return <Link key={id} data-page={id} href={href} title={id === "home" ? "Today’s study plan" : label}
      aria-current={active?.id === id ? "page" : undefined}
      className="no-control-motion"
      onClick={() => {
        setOpen(false);
        trackStudyAtlasEvent("navigation_click", { section: id, variant: extra ? "more" : "tab" });
      }}>
      <Icon size={extra ? 17 : 20} aria-hidden />
      <span>{label}</span>
    </Link>;
  }

  return (
    <nav className="folio-tabbar" aria-label="Primary navigation">
      {tabs.map(item => link(item))}
      <div className="folio-tabbar-more" ref={disclosure}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={event => {
          if (!open || event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }}>
        <button type="button" className="folio-tabbar-trigger" ref={trigger}
          aria-label={fromMore ? "More destinations, current page: " + active.label : "More destinations"}
          aria-expanded={open} aria-controls="folio-tabbar-destinations" data-active={Boolean(fromMore)}
          onClick={() => setOpen(value => !value)}>
          <Ellipsis size={20} aria-hidden />
          <span>More</span>
        </button>
        <div id="folio-tabbar-destinations" className="folio-tabbar-panel" hidden={!open}>
          {more.map(item => link(item, true))}
        </div>
      </div>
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
    saveNavOrder(defaultNavOrder);
  }

  return (
    <div className="order-list">
      <p className="subtle">The first five destinations are in the top bar. The rest are under More.</p>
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
