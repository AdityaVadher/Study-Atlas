"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCallback, useRef, useState } from "react";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { Search, UserCircle, X } from "lucide-react";

import { AppNav } from "@/components/app-nav";
import { GlobalSearch } from "@/components/global-search";
import { LegalFooter } from "@/components/legal-footer";
import { NavigationProgress } from "@/components/navigation-progress";
import { MiniFocus } from "./mini-focus";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppShell(props: {
  title: string;
  description: string;
  badge?: string;
  fullHeight?: boolean;
  signedOut?: boolean;
  searchQuery?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const fullHeight = props.fullHeight && pathname !== "/study/notes";
  const [searchOpen, setSearchOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const priorFocus = useRef<HTMLElement | null>(null);
  const openSearch = useCallback(() => {
    const source = document.activeElement;
    priorFocus.current = source instanceof HTMLElement && source !== document.body ? source : null;
    if (header.current?.popover) header.current.showPopover();
    setSearchOpen(true);
    requestAnimationFrame(() => {
      const field =
        header.current?.querySelector<HTMLInputElement>("input[type=search]");
      field?.focus();
      field?.select();
    });
  }, []);
  return (
    <div className={`relative z-10 atlas-workspace text-[color:var(--foreground)] ${fullHeight ? "flex h-dvh flex-col" : "flex min-h-dvh flex-col"}`}>
      <NavigationProgress />
      {!fullHeight && (
        <a href="#atlas-main" className="atlas-skip no-control-motion">Skip to content</a>
      )}
      <header
        ref={header}
        id={fullHeight ? "atlas-navigation" : undefined}
        popover={fullHeight ? "auto" : undefined}
        data-search-open={searchOpen}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || e.nativeEvent.isComposing || e.defaultPrevented ||
              !(e.target instanceof HTMLInputElement) || e.target.type !== "search") return;
          e.preventDefault();
          setSearchOpen(false);
          const source = priorFocus.current;
          priorFocus.current = null;
          const fallback = searchToggle.current?.getClientRects().length
            ? searchToggle.current
            : e.currentTarget.querySelector<HTMLElement>("a[aria-current]") ??
              e.currentTarget.querySelector<HTMLElement>("a[href='/']");
          (source?.getClientRects().length ? source : fallback)?.focus();
        }}
        className={`atlas-header shrink-0 px-4 py-3 sm:px-6 lg:px-8 ${fullHeight ? "!py-1.5" : ""}`}
      >
        <div className={props.signedOut ? "mx-auto flex max-w-[1140px] items-center justify-between" : "mx-auto atlas-top max-w-[1800px]"}>
          <Link
            href="/"
            prefetch
            className="no-control-motion flex min-h-12 items-center gap-3"
          >
            <span
              aria-hidden="true"
              className="study-atlas-logo size-10 shrink-0 sm:size-11"
            />
            <span className="text-2xl font-semibold tracking-[-0.055em] sm:text-[1.7rem]">
              Study Atlas
            </span>
          </Link>

          {props.signedOut ? (
            <div className="flex items-center gap-4">
              {pathname !== "/account" && <Link href="/account" className="text-sm font-semibold">Sign in</Link>}
              <ThemeToggle compact />
            </div>
          ) : (
            <>
              <div className="min-w-0 max-w-full justify-self-center">
                <AppNav />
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
                  aria-label={searchOpen ? "Hide Library search" : "Open Library search"}
                  onClick={() => (searchOpen ? setSearchOpen(false) : openSearch())}
                >
                  {searchOpen ? <X size={19} /> : <Search size={19} />}
                </button>
                <KeyboardShortcuts onSearch={openSearch} />
                <ThemeToggle compact />
                <Link
                  href="/account"
                  aria-current={pathname === "/account" ? "page" : undefined}
                  title="Profile and settings"
                  aria-label="Profile and settings"
                  className="no-control-motion grid h-12 w-12 place-items-center rounded-full bg-white/48 text-[color:var(--foreground)] ring-1 ring-white/55 backdrop-blur dark:bg-white/8 dark:ring-white/10"
                >
                  <UserCircle className="h-5 w-5" strokeWidth={2.35} />
                </Link>
              </div>
            </>
          )}
        </div>
      </header>

      {fullHeight ? (
        <main className="flex w-full min-h-0 flex-1 flex-col !pt-0">
          {props.children}
        </main>
      ) : (
        <>
          <main id="atlas-main" tabIndex={-1} className="mx-auto grid w-full max-w-[1440px] flex-1 content-start gap-5 px-4 pb-5 pt-6 sm:px-6 lg:px-8">
            <section
              key={pathname}
              className="app-content route-transition grid min-w-0 content-start gap-6"
            >
              {props.children}
            </section>
          </main>
          <LegalFooter />
        </>
      )}
      {!props.signedOut && !fullHeight && pathname !== "/study/focus" && <MiniFocus hideIdle={pathname === "/" || pathname === "/account" || pathname === "/study/flashcards"} />}
    </div>
  );
}
