"use client";

import {
  CornerDownLeft,
  FileText,
  Folder,
  Play,
  Plus,
  Search,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { navItems } from "./app-nav";
import { trackStudyAtlasEvent } from "@/lib/client-analytics";
import "./quick-find.css";

type Entry = { title: string; href: string; kind: string };
type Row = Entry & { group: string; icon: LucideIcon };

const goToOrder = [
  "home",
  "notes",
  "calendar",
  "focus",
  "flashcards",
  "questions",
  "library",
  "course-track",
  "analysis",
  "ai-studio",
];
const goTo: Row[] = [
  ...goToOrder.flatMap((id) => {
    const item = navItems.find((n) => n.id === id);
    return item
      ? [{ title: item.label, href: item.href, kind: "", group: "Go to", icon: item.icon }]
      : [];
  }),
  { title: "Settings", href: "/account", kind: "", group: "Go to", icon: Settings },
];
const actions: Row[] = [
  { title: "Start focus", href: "/study/focus", kind: "", group: "Actions", icon: Play },
  { title: "Add task", href: "/", kind: "", group: "Actions", icon: Plus },
];

const noopSubscribe = () => () => {};

export function GlobalSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [query, setQuery] = useState(initialQuery);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [index, setIndex] = useState<Entry[]>([]);
  const sentinel = useRef<HTMLSpanElement>(null);
  const priorFocus = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const term = query.trim().toLowerCase();
  const matches = (entry: Entry) => entry.title.toLowerCase().includes(term);

  const library: Row[] = [
    {
      title: term ? "Search Library for “" + query.trim() + "”" : "Browse Library",
      kind: "",
      href: term ? "/study/files?search=" + encodeURIComponent(query.trim()) : "/study/files",
      group: "Library",
      icon: Search,
    },
    ...index
      .filter(matches)
      .slice(0, term ? 6 : 3)
      .map((entry) => ({
        ...entry,
        group: "Library",
        icon: entry.kind === "Folder" ? Folder : FileText,
      })),
  ];
  const goToRows = goTo.filter(matches);
  const actionRows = actions.filter(matches);
  // A typed query puts Library first so Enter still searches it.
  const results: Row[] = term
    ? [...library, ...goToRows, ...actionRows]
    : [...goToRows, ...actionRows, ...library.slice(1)];
  const current = Math.min(active, results.length - 1);

  const openPalette = useCallback(() => {
    const source = document.activeElement;
    priorFocus.current = source instanceof HTMLElement && source !== document.body ? source : null;
    setQuery(initialQuery);
    setActive(0);
    setOpen(true);
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    fetch("/api/quick-find", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!controller.signal.aborted) setIndex(data);
      })
      .catch(() => {}); // Page and action results still work if the optional index fails.
  }, [initialQuery]);

  useEffect(() => {
    const field = dialog.current;
    if (!open || !field || field.open) return;
    field.showModal();
    const input = field.querySelector("input");
    input?.focus();
    input?.select();
  }, [open, mounted]);

  // The header's search button and Cmd/Ctrl+K dispatch this event.
  useEffect(() => {
    window.addEventListener("study-atlas:quick-find", openPalette);
    return () => window.removeEventListener("study-atlas:quick-find", openPalette);
  }, [openPalette]);

  useEffect(() => {
    const toggle = document.querySelector<HTMLElement>(".folio-search-toggle");
    if (!toggle) return;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    toggle.title = "Quick find (" + (mac ? "⌘K" : "Ctrl K") + ")";
    toggle.setAttribute("aria-haspopup", "dialog");
    toggle.setAttribute("aria-controls", "quick-find-dialog");
  }, [mounted]);

  function onClosed() {
    request.current?.abort();
    setOpen(false);
    setIndex([]);
    setActive(0);
    const toggle = document.querySelector<HTMLElement>(".folio-search-toggle");
    const source = priorFocus.current;
    priorFocus.current = null;
    requestAnimationFrame(() =>
      (source?.isConnected && source.getClientRects().length ? source : toggle)?.focus());
  }

  function navigate(entry: Entry) {
    trackStudyAtlasEvent("global_search", {
      hasQuery: Boolean(term),
      queryLength: term.length,
    });
    dialog.current?.close();
    startTransition(() => router.push(entry.href));
  }

  if (!mounted) return <span ref={sentinel} hidden />;

  let lastGroup = "";
  const panel = (
    <dialog
      ref={dialog}
      id="quick-find-dialog"
      className="quick-find"
      aria-label="Quick find"
      aria-busy={pending}
      onClose={onClosed}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="quick-find-field">
        <Search size={18} aria-hidden />
        <input
          name="search"
          type="search"
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder="Search pages, actions and your Library"
          aria-label="Search study materials"
          aria-controls="quick-find-results"
          aria-activedescendant={results.length ? "quick-result-" + current : undefined}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            // A search field clears its text on the first Escape; close the palette instead.
            if (e.key === "Escape") {
              e.preventDefault();
              dialog.current?.close();
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (results[current]) navigate(results[current]);
              return;
            }
            if (!["ArrowDown", "ArrowUp"].includes(e.key) || !results.length) return;
            e.preventDefault();
            const next = (current + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
            setActive(next);
            document.getElementById("quick-result-" + next)?.scrollIntoView({ block: "nearest" });
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div id="quick-find-results" role="listbox" aria-label="Quick find results" className="quick-find-list">
        {results.map((entry, i) => {
          const heading = entry.group !== lastGroup ? entry.group : null;
          lastGroup = entry.group;
          const Icon = entry.icon;
          return (
            <div key={entry.group + entry.href + i} role="presentation">
              {heading && <p className="quick-find-group" role="presentation">{heading}</p>}
              <div
                id={"quick-result-" + i}
                role="option"
                aria-selected={current === i}
                className="quick-find-row"
                onPointerMove={() => setActive(i)}
                onClick={() => navigate(entry)}
              >
                <Icon size={17} aria-hidden />
                <span>{entry.title}</span>
                {entry.kind && <small>{entry.kind}</small>}
                {current === i && <CornerDownLeft size={14} aria-hidden />}
              </div>
            </div>
          );
        })}
        {!results.length && <p className="quick-find-empty">No matches</p>}
      </div>
      <p className="quick-find-hint" aria-hidden>
        <kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> open <kbd>Esc</kbd> close
      </p>
    </dialog>
  );

  return (
    <>
      <span ref={sentinel} hidden />
      {createPortal(panel, document.body)}
    </>
  );
}
