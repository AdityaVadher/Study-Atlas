import Link from "next/link";

export function LegalFooter() {
  return (
    <footer className="atlas-footer mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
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
