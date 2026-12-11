"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

export const CONSENT_KEY = "study-atlas-cookie-consent";
export const CONSENT_EVENT = "study-atlas-cookie-consent-change";

type ConsentChoice = "accepted" | "necessary";
type ConsentSnapshot = ConsentChoice | "unknown" | null;

function readConsent(): ConsentChoice | null {
  if (typeof window === "undefined") return null;

  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "accepted" || value === "necessary" ? value : null;
  } catch {
    return null;
  }
}

function saveConsent(choice: ConsentChoice) {
  window.localStorage.setItem(CONSENT_KEY, choice);
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { choice } }));
  document.documentElement.dataset.cookieConsent = choice;
}

function subscribeConsent(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CONSENT_EVENT, listener);

  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CONSENT_EVENT, listener);
  };
}

export function hasOptionalCookieConsent() {
  return readConsent() === "accepted";
}

export function CookieConsent() {
  const choice = useSyncExternalStore<ConsentSnapshot>(
    subscribeConsent,
    readConsent,
    () => "unknown",
  );

  useEffect(() => {
    if (choice && choice !== "unknown") {
      document.documentElement.dataset.cookieConsent = choice;
    }
  }, [choice]);

  function choose(nextChoice: ConsentChoice) {
    saveConsent(nextChoice);
  }

  if (choice) return null;

  return (
    <section
      aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-5xl rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-4 text-[color:var(--foreground)] shadow-[0_24px_80px_rgba(8,11,11,0.24)] backdrop-blur sm:bottom-5 sm:p-5"
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div>
          <h2 className="text-lg font-black tracking-[-0.04em]">Cookie choices</h2>
          <p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-[color:var(--foreground-soft)]">
            Study Atlas uses essential cookies for sign-in and security. Optional analytics or product
            measurement stays off unless you accept it.
          </p>
          <p className="mt-2 text-xs font-semibold text-[color:var(--muted)]">
            Read the{" "}
            <Link className="underline underline-offset-4" href="/privacy">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link className="underline underline-offset-4" href="/terms">
              Terms
            </Link>
            .
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:min-w-[310px]">
          <button
            type="button"
            onClick={() => choose("necessary")}
            className="rounded-full border border-[color:var(--border-strong)] bg-transparent px-5 py-3 text-sm font-black text-[color:var(--foreground)]"
          >
            Necessary only
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="rounded-full bg-[color:var(--accent)] px-5 py-3 text-sm font-black text-white"
          >
            Accept optional
          </button>
        </div>
      </div>
    </section>
  );
}

export function CookiePreferences() {
  const choice = useSyncExternalStore<ConsentSnapshot>(
    subscribeConsent,
    readConsent,
    () => "unknown",
  );

  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
      <p className="text-sm font-black text-[color:var(--foreground)]">
        Current choice:{" "}
        <span className="text-[color:var(--foreground-soft)]">
          {choice === "accepted" ? "Optional cookies accepted" : choice === "necessary" ? "Necessary only" : "Not set"}
        </span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => saveConsent("necessary")}
          className="rounded-full border border-[color:var(--border-strong)] px-4 py-2 text-sm font-black"
        >
          Use necessary only
        </button>
        <button
          type="button"
          onClick={() => saveConsent("accepted")}
          className="rounded-full bg-[color:var(--accent)] px-4 py-2 text-sm font-black text-white"
        >
          Accept optional cookies
        </button>
      </div>
    </div>
  );
}
