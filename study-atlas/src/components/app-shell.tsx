"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCallback, useRef, useState } from "react";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { Search, Settings, UserCircle, X } from "lucide-react";

import { AppNav } from "@/components/app-nav";
import { GlobalSearch } from "@/components/global-search";
import { LegalFooter } from "@/components/legal-footer";
import { NavigationProgress } from "@/components/navigation-progress";
import { ThemeToggle } from "@/components/theme-toggle";

function LogoMark() {
  return (
    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-black text-white dark:bg-white dark:text-black">
      <span className="h-6 w-6 rounded-full border-[5px] border-current" />
    </div>
  );
}

export function AppShell(props: {
  title: string;
  description: string;
  badge?: string;
  searchQuery?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const openSearch = useCallback(() => {
    setSearchOpen(true);
    requestAnimationFrame(() => {
      const field =
        header.current?.querySelector<HTMLInputElement>("input[type=search]");
      field?.focus();
      field?.select();
    });
  }, []);
  return (
    <div className="relative z-10 min-h-screen atlas-workspace text-[color:var(--foreground)]">
      <NavigationProgress />
      <header
        ref={header}
        data-search-open={searchOpen}
        onKeyDown={(e) => {
          if (e.key === "Escape" && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            setSearchOpen(false);
            e.target.blur();
            searchToggle.current?.focus();
          }
        }}
        className="atlas-header px-4 py-3 sm:px-6 lg:px-8"
      >
        <div className="mx-auto atlas-top max-w-[1800px]">
          <Link
            href="/analysis"
            prefetch
            className="no-control-motion flex min-h-12 items-center gap-3"
          >
            <LogoMark />
            <span className="text-2xl font-semibold tracking-[-0.055em] sm:text-[1.7rem]">
              Study Atlas
            </span>
          </Link>

          <div className="min-w-0 xl:justify-self-center">
            <AppNav variant="top" />
          </div>

          <GlobalSearch
            key={props.searchQuery ?? ""}
            initialQuery={props.searchQuery}
          />

          <div className="atlas-actions flex items-center gap-2">
            <button
              type="button"
              ref={searchToggle}
              aria-expanded={searchOpen}
              aria-controls="library-search"
              className="mobile-search size-11 place-items-center rounded-full bg-white/48 dark:bg-white/8"
              aria-label={searchOpen ? "Hide search" : "Open search"}
              onClick={() => (searchOpen ? setSearchOpen(false) : openSearch())}
            >
              {searchOpen ? <X size={19} /> : <Search size={19} />}
            </button>
            <KeyboardShortcuts onSearch={openSearch} />
            <Link
              href="/settings"
              title="Settings"
              aria-label="Settings"
              className="no-control-motion grid h-12 w-12 place-items-center rounded-full bg-white/48 text-[color:var(--foreground)] ring-1 ring-white/55 backdrop-blur dark:bg-white/8 dark:ring-white/10"
            >
              <Settings className="h-5 w-5" strokeWidth={2.35} />
            </Link>
            <ThemeToggle compact />
            <Link
              href="/account"
              title="Account"
              aria-label="Account"
              className="no-control-motion grid h-12 w-12 place-items-center rounded-full bg-white/48 text-[color:var(--foreground)] ring-1 ring-white/55 backdrop-blur dark:bg-white/8 dark:ring-white/10"
            >
              <UserCircle className="h-5 w-5" strokeWidth={2.35} />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1800px] content-start gap-5 px-4 pb-5 pt-6 sm:px-6 lg:px-8">
        <section
          key={pathname}
          className="app-content route-transition grid min-w-0 content-start gap-6"
        >
          {props.children}
          <LegalFooter />
        </section>
      </main>
    </div>
  );
}
