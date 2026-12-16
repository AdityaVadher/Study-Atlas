"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

export function DayDialog({
  day,
  title,
  closeHref,
  children,
}: {
  day: string;
  title: string;
  closeHref: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const fromCalendar = useRef(false);
  const closing = useRef(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    const opener = document.activeElement;
    const openedHere = opener instanceof HTMLAnchorElement && opener.href === location.href;
    fromCalendar.current = openedHere;
    closing.current = false;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (location.pathname !== "/calendar") return;
      const link = openedHere && opener.isConnected ? opener : document.getElementById("day-" + day);
      link?.focus({ preventScroll: true });
    };
  }, [day]);

  function close() {
    if (closing.current) return;
    closing.current = true;
    // A copied link or a return from Focus has no Calendar entry to go back to.
    if (fromCalendar.current) router.back();
    else router.replace(closeHref, { scroll: false });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="day-title"
      aria-modal="true"
      className="m-auto max-h-[min(44rem,92dvh)] w-[min(40rem,94vw)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border-soft)] bg-[var(--panel-strong)] text-[var(--foreground)] shadow-2xl backdrop:bg-black/45"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>(
          "button:enabled, input:enabled, a[href]",
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && event.target === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && event.target === last) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <article>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--border-soft)] bg-[var(--panel-strong)] py-2 pl-4 pr-2 sm:pl-6">
          <h2 id="day-title" className="text-lg font-semibold">{title}</h2>
          <button
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-[var(--accent-soft)]"
            aria-label="Close day"
            onClick={close}
          >
            <X size={20} />
          </button>
        </header>
        <div className="grid min-w-0 gap-4 p-4 [overflow-wrap:anywhere] sm:p-6">{children}</div>
      </article>
    </dialog>
  );
}
