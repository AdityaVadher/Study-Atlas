import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--page-bg)] px-5 py-10 text-[color:var(--foreground)]">
      <section className="atlas-card w-full max-w-xl rounded-[1.25rem] p-8 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[color:var(--muted)]">404</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[color:var(--foreground-soft)]">
          This Study Atlas page is not available, or it may require you to sign in again.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            href="/account"
            className="rounded-xl bg-[color:var(--accent)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_34px_var(--shadow-color)]"
          >
            Go to account
          </Link>
          <Link
            href="/study/focus"
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-5 py-3 text-sm font-bold"
          >
            Open Pomodoro
          </Link>
        </div>
      </section>
    </main>
  );
}
