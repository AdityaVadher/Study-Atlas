# Study Atlas · 16 December 2026

Local review only: `codex/atlas-folio`, based on Study Desk `3fee763`. No push, deployment or production writes.

From `study-atlas/` with Node 24 and Chrome, run `npm run preview:folio`. This launches a temporary browser with a synthetic account and local servers on 3276/3277. Use sample data only; close the preview to discard changes.

Try planning tomorrow without leaving Today, editing a task, starting Focus and opening the current page. Quick find (Cmd/Ctrl+K) opens titles or sections with arrows and Enter. Notes inspects a selected PDF and its saved ink on request. Read disables markup, retains the prior brush and offers a page-return control after a jump. Flashcards tracks the current queue and keyboard focus.

24 unit tests, TypeScript, lint and local production build passed. All 50 browser scenarios passed across the initial and focused runs, including six successful reruns. The separate preview smoke test passed headless.

Next: review the design, then check rotation, large documents and S Pen behavior on a real tablet. Live auth, AI and assistive technology remain unverified. Keep generated AGENTS.md and next-env.d.ts unstaged.
