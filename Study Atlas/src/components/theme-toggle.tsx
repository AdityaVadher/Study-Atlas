"use client";

import { MoonStar, SunMedium } from "lucide-react";
import { useSyncExternalStore } from "react";

import { trackStudyAtlasEvent } from "@/lib/client-analytics";

const THEME_CHANGE_EVENT = "study-atlas-theme-change";

function getThemeSnapshot() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getThemeServerSnapshot() {
  return "light";
}

function subscribeToTheme(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getThemeServerSnapshot);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    if (next === "dark") {
      document.documentElement.dataset.theme = "dark";
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    window.localStorage.setItem("study-atlas-theme", next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    trackStudyAtlasEvent("theme_changed", { theme: next });
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className={`no-control-motion inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white/48 text-sm font-bold text-[color:var(--foreground)] ring-1 ring-white/55 backdrop-blur transition-colors duration-100 hover:bg-[var(--nav-active-bg)] dark:bg-white/8 dark:ring-white/10 ${
        compact ? "h-12 w-12 px-0 py-0" : "px-4 py-2"
      }`}
    >
      {theme === "dark" ? (
        <MoonStar className="h-4 w-4" strokeWidth={1.5} />
      ) : (
        <SunMedium className="h-4 w-4" strokeWidth={1.5} />
      )}
      {compact ? <span className="sr-only">{theme === "dark" ? "Dark mode" : "Light mode"}</span> : theme === "dark" ? "Dark mode" : "Light mode"}
    </button>
  );
}
