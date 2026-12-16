# Study Atlas · 16 December 2026

Local review only: `codex/atlas-folio`, based on Study Desk `3fee763`. No push, deployment or production writes.

From `study-atlas/` with Node 24 and Chrome, run `npm run preview:folio`. This launches a temporary browser with a synthetic account and local servers on 3276/3277. Use sample data only; close the preview to discard changes.

Open Flashcards. Choose AFM, reveal an answer, switch to Audit, then return to AFM. The same answer should remain visible. Good advances the AFM queue. A selected chapter also follows its subject. Practice stays separate. Review uses local artwork and the existing filters, tag editor and scheduling endpoint. Subject and reveal state last for the current visit, not across reloads.

For this change: 24 unit tests, TypeScript, targeted eslint, five focused Chrome tests and the headless preview smoke passed. Verified one rating through the real review route against a disposable backend. Inspected phone, tablet and desktop captures. No release build or full browser suite rerun.

Next: try long answers and swipe controls on a real tablet. Production auth, live scheduling and assistive technology remain unverified. Keep generated AGENTS.md and next-env.d.ts unstaged.
