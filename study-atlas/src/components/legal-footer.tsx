import Link from "next/link";

export function LegalFooter() {
  return (
    <footer className="mt-2 rounded-[1.5rem] border border-black/10 bg-white/82 px-5 py-4 text-sm font-semibold text-black/70 backdrop-blur dark:border-white/14 dark:bg-[var(--panel-strong)] dark:text-white/72">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>© {new Date().getFullYear()} Study Atlas</p>
        <nav aria-label="Legal links" className="flex flex-wrap items-center gap-4">
          <Link className="text-black/78 transition-colors duration-100 hover:text-black dark:text-white/78 dark:hover:text-white" href="/privacy">
            Privacy
          </Link>
          <Link className="text-black/78 transition-colors duration-100 hover:text-black dark:text-white/78 dark:hover:text-white" href="/terms">
            Terms
          </Link>
          <Link className="text-black/78 transition-colors duration-100 hover:text-black dark:text-white/78 dark:hover:text-white" href="/accessibility">
            Accessibility
          </Link>
        </nav>
      </div>
    </footer>
  );
}
