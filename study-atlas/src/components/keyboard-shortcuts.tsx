"use client";

import { Keyboard, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const destinations = [
  ["Today", "/"],
  ["Cards", "/study/flashcards"],
  ["Questions", "/study/questions"],
  ["Notes", "/study/notes"],
  ["Focus", "/study/focus"],
  ["Library", "/study/files"],
  ["Calendar", "/calendar"],
  ["Course Track", "/course-track"],
  ["Ask AI", "/ai-studio/ask"],
  ["Analysis", "/analysis"],
  ["Settings", "/account"],
] as const;

export function KeyboardShortcuts({ onSearch }: { onSearch: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        document.querySelector('dialog[open], [aria-modal="true"], [data-ink-busy="true"]')
      )
        return;
      // Include custom controls, rich editors and targets inside a shadow root.
      if (e.composedPath().some(node => node instanceof HTMLElement &&
          (node.isContentEditable || node.matches(
            'input, textarea, select, [role="textbox"], [role="combobox"], [role="searchbox"], [role="spinbutton"]'
          )))) return;
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (plain && e.key === "?") {
        e.preventDefault();
        dialog.current?.showModal();
        return;
      }
      if (
        !e.shiftKey &&
        !e.altKey &&
        ((plain && e.key === "/") ||
          ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))
      ) {
        e.preventDefault();
        onSearch();
        return;
      }
      if (
        !e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        !/^Digit[1-9]$/.test(e.code)
      )
        return;
      if (document.querySelector('[contenteditable="true"]')) return;
      e.preventDefault();
      router.push(destinations[Number(e.code.slice(-1)) - 1]?.[1] ?? "/");
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [onSearch, router]);
  return (
    <>
      <button
        type="button"
        className="shortcut-trigger size-11 place-items-center rounded-full bg-white/48 dark:bg-white/8"
        title="Keyboard shortcuts (?)"
        aria-label="Keyboard shortcuts"
        aria-haspopup="dialog"
        aria-keyshortcuts="?"
        onClick={() => dialog.current?.showModal()}
      >
        <Keyboard size={20} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="keys-title"
        className="m-auto max-h-[86dvh] w-[min(32rem,92vw)] overflow-y-auto rounded-3xl border border-[var(--border-soft)] bg-[var(--panel-strong)] p-5 text-[var(--foreground)] shadow-2xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between">
          <h2 id="keys-title" className="text-xl font-bold">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full bg-[var(--panel)]"
            aria-label="Close shortcuts"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p className="subtle my-3">
          On Mac, use Option for Alt and ⌘ for Ctrl. Reordering navigation doesn’t change the shortcuts.
        </p>
        <dl>
          {[
            ["Show shortcuts", "?"],
            ["Quick find", "⌘K, Ctrl K or /"],
            ["Choose a result, then open", "↑ ↓ Enter"],
            ...destinations.slice(0, 9).map(([name], i) => [name, "Alt " + (i + 1)]),
            ["Reveal flashcard", "Space or Enter"],
            ["Again, Hard, Good, Easy", "1 2 3 4"],
            ["Previous or next PDF page", "← →"],
            ["Undo PDF stroke", "Ctrl Z"],
            ["Close this guide", "Esc"],
          ].map(([label, key]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2 border-t border-[var(--border-soft)] py-2 text-sm"
            >
              <dt>{label}</dt>
              <dd>
                <kbd className="rounded-md bg-[var(--panel)] px-2 py-1 text-xs">
                  {key}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </dialog>
    </>
  );
}
