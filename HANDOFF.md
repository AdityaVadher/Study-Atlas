# Study Atlas · 18 December 2026

Reader work is on `claude/project-thread-vvw7p9` (PR 5). The Redmi stylus fix (62adcce) is live on studyatlas.online. The Library PDF reader update is pushed but not merged yet. It adds blank pages after a PDF, page layouts, full screen and downloads with ink burned in (pdf-lib). In Notes, Add page and Download sit in View options so the toolbar stays on one row. No migration. Pages added after a PDF sync once they hold ink, and empty ones stay on the device.

Evidence on Node 24: tsc, build, lint (one known warning), 52 unit tests, and reader-layouts.spec (10 passed). The new library test was repeated 5 times. notes.spec and continuity.spec pass apart from two older nav-count failures (notes.spec:560, :603).

Gaps: the Redmi pen, Fullscreen on iPad and the downloaded ink alignment on rotated PDFs have not been checked on real devices. Welcome onboarding is live, and Google sign-in stays off until it's enabled in Supabase and Vercel.

Next action: merge PR 5 to main with approval, then check the Production deploy and run `npm run test:production`.
