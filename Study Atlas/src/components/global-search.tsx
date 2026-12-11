"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { trackStudyAtlasEvent } from "@/lib/client-analytics";

export function GlobalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    const nextQuery = String(formData.get("search") ?? "").trim();
    const href = nextQuery ? `/study/files?search=${encodeURIComponent(nextQuery)}` : "/study/files";

    trackStudyAtlasEvent("global_search", {
      hasQuery: Boolean(nextQuery),
      queryLength: nextQuery.length,
    });

    startTransition(() => {
      router.push(href);
    });
  }

  return (
    <form
      action={submit}
      role="search"
      className="hidden min-h-12 items-center gap-3 rounded-full bg-white/42 px-5 text-[#566664] ring-1 ring-white/55 backdrop-blur md:flex dark:bg-white/8 dark:text-[color:var(--foreground-soft)] dark:ring-white/10"
    >
      <Search className="h-5 w-5" strokeWidth={2.25} />
      <input
        name="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search notes, PDFs, cards"
        className="min-w-0 flex-1 bg-transparent text-sm font-semibold placeholder:text-[#6a7976] dark:placeholder:text-[#7f918d]"
        aria-label="Search notes, PDFs, and cards"
      />
      {isPending ? (
        <span className="text-xs font-black uppercase tracking-[0.16em] text-[color:var(--muted)]">Searching</span>
      ) : null}
    </form>
  );
}
