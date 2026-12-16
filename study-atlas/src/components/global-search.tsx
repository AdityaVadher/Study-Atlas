"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { trackStudyAtlasEvent } from "@/lib/client-analytics";

export function GlobalSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    const nextQuery = String(formData.get("search") ?? "").trim();
    const href = nextQuery ? `/study/files?search=${encodeURIComponent(nextQuery)}` : "/study/files";

    trackStudyAtlasEvent("global_search", {
      hasQuery: Boolean(nextQuery),
      queryLength: nextQuery.length,
    });

    setQuery(nextQuery);
    startTransition(() => {
      router.push(href);
    });
  }

  return (
    <form
      action={submit}
      id="library-search" role="search"
      aria-label="Library search"
      aria-busy={isPending}
      className="flex min-h-12 min-w-0 items-center gap-2 rounded-full bg-[color:var(--nav-bg)] pl-4 pr-1 text-[color:var(--foreground)] ring-1 ring-[color:var(--border-soft)] backdrop-blur"
    >
      <input
        name="search" aria-keyshortcuts="Control+k Meta+k /"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search Library"
        aria-describedby="library-search-scope"
        className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-sm font-semibold placeholder:text-[color:var(--muted)]"
        aria-label="Search study materials"
      />
      <span className="sr-only" id="library-search-scope">
        Searches materials in Library. To filter notes and folders, use Notes.
      </span>
      <button
        type="submit"
        disabled={isPending}
        aria-label="Search"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[color:var(--foreground-soft)] hover:bg-[color:var(--nav-active-bg)] disabled:opacity-50"
      >
        <Search className="size-5" strokeWidth={2.25} aria-hidden="true" />
      </button>
      <span role="status" className="sr-only">{isPending ? "Searching study materials…" : ""}</span>
    </form>
  );
}
