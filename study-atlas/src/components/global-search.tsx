"use client";

import {
  ArrowRight,
  FileText,
  Folder,
  Search,
  CornerDownLeft,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { navItems } from "./app-nav";
import { trackStudyAtlasEvent } from "@/lib/client-analytics";

type Entry = { title: string; href: string; kind: string };

export function GlobalSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [index, setIndex] = useState<Entry[]>([]);
  const request = useRef<AbortController | null>(null);
  const term = query.trim().toLowerCase();
  const matches = (entry: Entry) => entry.title.toLowerCase().includes(term);
  const destinations = navItems
    .map(({ label, href }) => ({ title: label, href, kind: "Go to" }))
    .filter(matches);
  const results = [
    {
      title: term
        ? "Search Library for “" + query.trim() + "”"
        : "Browse Library",
      kind: "",
      href: term
        ? "/study/files?search=" + encodeURIComponent(query.trim())
        : "/study/files",
    },
    ...index.filter(matches).slice(0, term ? 6 : 3),
    ...destinations
      .filter((item) => term || item.href !== "/study/files")
      .slice(0, term ? 5 : 4),
  ];

  function show() {
    setOpen(true);
    setActive(0);
    const controller = new AbortController();
    request.current = controller;
    fetch("/api/quick-find", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!controller.signal.aborted) {
          setIndex(data);
          setActive(0);
        }
      })
      .catch(() => {}); // Full Library search still works if the optional index fails.
  }

  function close() {
    request.current?.abort();
    setOpen(false);
    setIndex([]);
    setActive(0);
  }

  function navigate(entry: Entry) {
    trackStudyAtlasEvent("global_search", {
      hasQuery: Boolean(term),
      queryLength: term.length,
    });
    close();
    if (document.activeElement instanceof HTMLInputElement)
      document.activeElement.blur();
    startTransition(() => router.push(entry.href));
  }

  return (
    <form
      id="library-search"
      role="search"
      aria-label="Library search"
      aria-busy={pending}
      className="flex min-w-0 items-center gap-2"
      data-open={open}
      onSubmit={(e) => {
        e.preventDefault();
        navigate(results[active] ?? results[0]);
      }}
    >
      <Search size={15} aria-hidden />
      <input
        name="search"
        type="search"
        autoComplete="off"
        value={query}
        onFocus={show}
        onBlur={close}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (
            e.nativeEvent.isComposing ||
            !["ArrowDown", "ArrowUp"].includes(e.key)
          )
            return;
          e.preventDefault();
          const next =
            (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
            results.length;
          setActive(next);
          document
            .getElementById("quick-result-" + next)
            ?.scrollIntoView({ block: "nearest" });
        }}
        placeholder="Quick find"
        className="min-w-0 flex-1 bg-transparent"
        aria-keyshortcuts="Control+k Meta+k /"
        aria-label="Search study materials"
        aria-controls={open ? "quick-results" : undefined}
        aria-activedescendant={open ? "quick-result-" + active : undefined}
        aria-autocomplete="list"
        aria-describedby="library-search-scope"
      />
      <span className="sr-only" id="library-search-scope">
        Enter searches Library. Use arrows to select a document, folder or
        workspace.
      </span>
      <button
        type="submit"
        disabled={pending}
        onMouseDown={(e) => e.preventDefault()}
        aria-label="Search"
      >
        {open || query ? <ArrowRight size={16} /> : <kbd>/</kbd>}
      </button>
      {open && (
        <ul id="quick-results" role="listbox" aria-label="Quick find">
          {results.map((entry, i) => {
            const Icon = !i
              ? Search
              : entry.kind === "Folder"
                ? Folder
                : (navItems.find((n) => n.href === entry.href)?.icon ??
                  FileText);
            return (
              <li
                key={entry.href + i}
                id={"quick-result-" + i}
                role="option"
                aria-selected={active === i}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => navigate(entry)}
              >
                <Icon size={16} />
                <span>{entry.title}</span>
                <small>{entry.kind}</small>
                {active === i && <CornerDownLeft size={14} />}
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}
