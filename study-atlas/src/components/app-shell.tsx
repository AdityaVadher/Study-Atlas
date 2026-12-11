"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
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

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfWeek(date: Date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return new Date(copy.getFullYear(), copy.getMonth(), copy.getDate());
}

function buildAnalysisWarmupRoutes() {
  const today = new Date();
  const monthStart = startOfMonth(today);
  const previousMonthStart = new Date(
    monthStart.getFullYear(),
    monthStart.getMonth() - 1,
    1,
  );
  const weekStart = startOfWeek(today);
  const previousWeekStart = new Date(weekStart);
  previousWeekStart.setDate(previousWeekStart.getDate() - 7);

  const currentMonth = formatDateKey(monthStart).slice(0, 7);
  const previousMonth = formatDateKey(previousMonthStart).slice(0, 7);
  const currentWeek = formatDateKey(weekStart);
  const previousWeek = formatDateKey(previousWeekStart);

  return [
    "/analysis",
    `/analysis?month=${currentMonth}&week=${currentWeek}`,
    `/analysis?month=${previousMonth}&week=${currentWeek}`,
    `/analysis?month=${currentMonth}&week=${previousWeek}`,
    `/analysis?month=${currentMonth}&week=${currentWeek}&hours=month`,
    `/analysis?month=${currentMonth}&week=${currentWeek}&pomodoro=month`,
    `/analysis?month=${currentMonth}&week=${currentWeek}&subject=month`,
  ];
}

export function AppShell(props: {
  title: string;
  description: string;
  badge?: string;
  searchQuery?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname === "/account") return;

    const warmupRoutes = [
      ...buildAnalysisWarmupRoutes(),
      "/study",
      "/calendar",
      "/ai-studio",
      "/study/flashcards",
      "/study/notes",
      "/study/course-track",
      "/study/files",
      "/settings",
    ].filter(
      (href, index, routes) => href !== pathname && routes.indexOf(href) === index,
    );
    const timeouts = warmupRoutes.map((href, index) =>
      window.setTimeout(() => {
        router.prefetch(href);
      }, 450 + index * 220),
    );

    return () => {
      timeouts.forEach((timeout) => window.clearTimeout(timeout));
    };
  }, [pathname, router]);

  return (
    <div className="relative z-10 min-h-screen bg-[var(--page-bg)] text-[color:var(--foreground)]">
      <NavigationProgress />
      <header className="px-4 pb-2 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <div className="mx-auto grid max-w-[1800px] gap-4 xl:grid-cols-[auto_minmax(460px,680px)_minmax(220px,320px)_auto] xl:items-center">
          <Link href="/analysis" prefetch className="no-control-motion flex min-h-12 items-center gap-3">
            <LogoMark />
            <span className="text-2xl font-semibold tracking-[-0.055em] sm:text-[1.7rem]">Study Atlas</span>
          </Link>

          <div className="min-w-0 xl:justify-self-center">
            <AppNav variant="top" />
          </div>

          <GlobalSearch key={props.searchQuery ?? ""} initialQuery={props.searchQuery} />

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

      <main className="mx-auto grid max-w-[1800px] content-start gap-5 px-4 pb-5 pt-4 sm:px-6 lg:px-8">
        <section key={pathname} className="app-content route-transition grid min-w-0 content-start gap-6">
          {props.children}
          <LegalFooter />
        </section>
      </main>
    </div>
  );
}
