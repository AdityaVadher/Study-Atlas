"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCallback, useRef } from "react";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { Search, UserCircle } from "lucide-react";

import { AppNav, AppTabBar } from "@/components/app-nav";
import { GlobalSearch } from "@/components/global-search";
import { LegalFooter } from "@/components/legal-footer";
import { NavigationProgress } from "@/components/navigation-progress";
import { MiniFocus } from "./mini-focus";
import { ThemeToggle } from "@/components/theme-toggle";
import { useEdgePullback } from "@/components/use-edge-pullback";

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
  const showGlobalTimer = !props.signedOut && !fullHeight && pathname !== "/study/focus" && pathname !== "/";
  const timerAboveStudy = pathname === "/study/notes" || pathname === "/study/flashcards";
  useEdgePullback(!fullHeight && pathname !== "/study/notes");
  const searchToggle = useRef<HTMLButtonElement>(null);
  // Quick find lives in GlobalSearch's own dialog; the button and Cmd/Ctrl+K just ask it to open.
  const openSearch = useCallback(() => {
    window.dispatchEvent(new Event("study-atlas:quick-find"));
  }, []);
  return (
    <div className={`relative z-10 atlas-workspace ${!props.signedOut && !fullHeight ? "atlas-desk" : ""} text-[color:var(--foreground)] ${fullHeight ? "flex h-dvh flex-col" : "flex min-h-dvh flex-col"}`}>
      <NavigationProgress />
      {!fullHeight && (
        <a href="#atlas-main" className="atlas-skip no-control-motion">Skip to content</a>
      )}
      <header
        id={fullHeight ? "atlas-navigation" : undefined}
        popover={fullHeight ? "auto" : undefined}
        className={`atlas-header shrink-0 px-4 py-3 sm:px-6 lg:px-8 ${!props.signedOut ? "folio-header" : ""} ${fullHeight ? "!py-1.5" : ""}`}
      >
        <div className={props.signedOut ? "mx-auto flex max-w-[1140px] items-center justify-between" : "mx-auto atlas-top folio-top"}>
          <Link
            href="/"
            prefetch
            className="folio-brand no-control-motion flex min-h-12 items-center gap-3"
          >
            <span
              aria-hidden="true"
              className="study-atlas-logo size-8 shrink-0"
            />
            <span className="atlas-wordmark">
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
              <div className="folio-pages">
                <AppNav />
              </div>

              <div className="atlas-actions flex items-center gap-2">
                <button
                  type="button"
                  ref={searchToggle}
                  className="folio-search-toggle size-11 place-items-center rounded-full"
                  aria-label="Open Library search"
                  onClick={openSearch}
                >
                  <Search size={19} />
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
              <div className="folio-search-layer" hidden>
                <GlobalSearch key={props.searchQuery ?? ""} initialQuery={props.searchQuery} />
              </div>
            </>
          )}
        </div>
      </header>
      {showGlobalTimer && timerAboveStudy && <MiniFocus hideIdle />}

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
      {!props.signedOut && !fullHeight && <AppTabBar />}
      {showGlobalTimer && !timerAboveStudy && <MiniFocus hideIdle={pathname === "/account"} />}
    </div>
  );
}
