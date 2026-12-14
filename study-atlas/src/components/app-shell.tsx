"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Settings, UserCircle } from "lucide-react";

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
  return (
    <div className="relative z-10 min-h-screen atlas-workspace text-[color:var(--foreground)]">
      <NavigationProgress />
      <header className="atlas-header px-4 py-3 sm:px-6 lg:px-8">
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

          <div className="flex items-center gap-2">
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
