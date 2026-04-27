"use client";

import { PanelLeft, Sparkles } from "lucide-react";
import { useSyncExternalStore } from "react";

import { AppNav } from "@/components/app-nav";
import { ThemeToggle } from "@/components/theme-toggle";

const SIDEBAR_PIN_KEY = "study-atlas-sidebar-pinned";
const SIDEBAR_PIN_EVENT = "study-atlas-sidebar-pin-change";

function getSidebarPinSnapshot() {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(SIDEBAR_PIN_KEY) === "true";
  } catch {
    return false;
  }
}

function subscribeToSidebarPin(listener: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  window.addEventListener("storage", listener);
  window.addEventListener(SIDEBAR_PIN_EVENT, listener);

  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(SIDEBAR_PIN_EVENT, listener);
  };
}

function saveSidebarPinPreference(isPinned: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_PIN_KEY, String(isPinned));
    window.dispatchEvent(new Event(SIDEBAR_PIN_EVENT));
  } catch {
    // If storage is unavailable, the compact sidebar remains usable.
  }
}

export function AppShell(props: {
  title: string;
  description: string;
  badge?: string;
  children: React.ReactNode;
}) {
  const isSidebarPinned = useSyncExternalStore(
    subscribeToSidebarPin,
    getSidebarPinSnapshot,
    () => false,
  );
  const isSidebarExpanded = isSidebarPinned;
  const header = (
    <header className="rounded-[1.1rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 shadow-[0_12px_34px_var(--shadow-color)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold leading-none tracking-tight text-[color:var(--foreground)]">
              {props.title}
            </h2>
            {props.badge ? (
              <span className="rounded-full border border-[color:var(--border-strong)] bg-[color:var(--panel)] px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
                {props.badge}
              </span>
            ) : null}
          </div>
          <p className="mt-1 max-w-4xl truncate text-xs leading-5 text-[color:var(--muted)] sm:whitespace-normal">
            {props.description}
          </p>
        </div>
      </div>
    </header>
  );

  return (
    <div className="min-h-screen bg-[var(--page-bg)] text-[color:var(--foreground)]">
      <div
        className={`mx-auto grid min-h-screen max-w-[1720px] gap-4 px-4 py-4 transition-[grid-template-columns] duration-300 lg:px-6 ${
          isSidebarExpanded ? "lg:grid-cols-[240px_minmax(0,1fr)]" : "lg:grid-cols-[72px_minmax(0,1fr)]"
        }`}
      >
        <div className="sticky top-0 z-20 -mx-4 border-b border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 backdrop-blur lg:hidden">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--muted)]">
                Study Atlas
              </p>
              <h1 className="font-display text-2xl leading-none">Study OS</h1>
            </div>
            <ThemeToggle />
          </div>
          <AppNav variant="mobile" />
        </div>

        <aside
          className="hidden overflow-hidden rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-3 shadow-[0_20px_60px_var(--shadow-color)] backdrop-blur lg:block"
        >
          <div className="flex items-center justify-between gap-3">
            <div className={isSidebarExpanded ? "min-w-0" : "sr-only"}>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[color:var(--muted)]">
                Study Atlas
              </p>
              <h1 className="mt-2 font-display text-3xl leading-none">Study OS</h1>
            </div>
            <div className={isSidebarExpanded ? "rounded-xl bg-[color:var(--accent-soft)] p-3 text-[color:var(--accent)]" : "mx-auto rounded-xl bg-[color:var(--accent-soft)] p-3 text-[color:var(--accent)]"}>
              <Sparkles className="h-5 w-5" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => saveSidebarPinPreference(!isSidebarPinned)}
            className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-sm font-semibold transition hover:border-[color:var(--accent)] ${
              isSidebarExpanded ? "" : "aspect-square px-0"
            }`}
            title={isSidebarPinned ? "Unpin Study Atlas pane" : "Pin Study Atlas pane"}
            aria-label={isSidebarPinned ? "Unpin Study Atlas pane" : "Pin Study Atlas pane"}
          >
            <PanelLeft className="h-4 w-4" />
            {isSidebarExpanded ? (isSidebarPinned ? "Unpin" : "Pin") : null}
          </button>

          <div className="mt-5">
            <AppNav collapsed={!isSidebarExpanded} />
          </div>

          <div className={isSidebarExpanded ? "mt-6" : "mt-5 grid place-items-center overflow-hidden"}>
            {isSidebarExpanded ? <ThemeToggle /> : null}
          </div>

          <div className={isSidebarExpanded ? "mt-8 h-1.5 overflow-hidden rounded-full bg-[color:var(--panel)]" : "mt-6 h-20 w-1.5 overflow-hidden rounded-full bg-[color:var(--panel)] mx-auto"}>
            <div className="h-full w-2/3 rounded-full bg-[color:var(--accent)]" />
          </div>
        </aside>

        <section className="app-content grid min-w-0 content-start gap-4">
          {props.children}
          {header}
        </section>
      </div>
    </div>
  );
}
