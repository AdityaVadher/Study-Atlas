"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";

export type SectionTab = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export function SectionTabs({ tabs }: { tabs: SectionTab[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Section navigation">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            prefetch
            aria-current={active ? "page" : undefined}
            className={`no-control-motion inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold ${
              active
                ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                : "border-[color:var(--border-soft)] bg-[color:var(--nav-bg)] text-[color:var(--foreground-soft)] hover:bg-[color:var(--nav-active-bg)] hover:text-[color:var(--foreground)]"
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={2.2} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
