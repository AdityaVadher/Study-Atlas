"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--page-bg)] px-5 py-10 text-[color:var(--foreground)]">
      <section className="atlas-card w-full max-w-xl rounded-[1.25rem] p-8 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[color:var(--muted)]">500</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Something went wrong</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[color:var(--foreground-soft)]">
          The issue has been reported. You can try the page again or return to account access.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-[color:var(--accent)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_34px_var(--shadow-color)]"
          >
            Try again
          </button>
          <Link
            href="/account"
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-5 py-3 text-sm font-bold"
          >
            Go to account
          </Link>
        </div>
      </section>
    </main>
  );
}
