"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

function isLocalNavigation(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }

  const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(target instanceof HTMLAnchorElement)) return false;
  if (target.target && target.target !== "_self") return false;
  if (target.hasAttribute("download")) return false;

  const nextUrl = new URL(target.href, window.location.href);
  if (nextUrl.origin !== window.location.origin) return false;

  const current = window.location;
  const samePath = nextUrl.pathname === current.pathname && nextUrl.search === current.search;
  return !samePath || nextUrl.hash !== current.hash;
}

export function NavigationProgress() {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const start = (event: MouseEvent) => {
      if (!isLocalNavigation(event)) return;
      setPending(true);
    };

    document.addEventListener("click", start, { capture: true });
    return () => document.removeEventListener("click", start, { capture: true });
  }, []);

  useEffect(() => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }

    if (!pending) return undefined;

    timeoutRef.current = window.setTimeout(() => setPending(false), 4200);
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [pending]);

  useEffect(() => {
    if (!pending) return undefined;

    const clear = window.setTimeout(() => setPending(false), 180);
    return () => window.clearTimeout(clear);
  }, [pending, pathname]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-route-pending", pending);
    return () => document.documentElement.removeAttribute("data-route-pending");
  }, [pending]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden transition-opacity duration-100 ${
        pending ? "opacity-100" : "opacity-0"
      }`}
    >
      <span className="route-progress-bar block h-full origin-left bg-[color:var(--accent)]" />
    </div>
  );
}
