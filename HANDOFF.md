# Study Atlas · 17 December 2026

Local only: `codex/atlas-folio`. No push, deployment or production writes. From `study-atlas/` with Node 24 and Chrome run `npm run preview:folio`; sample account on 3276/3277. Close the browser to discard test data.

One global page bar. Only Cards, Notes and Focus get the six subject shortcuts. Tap the active subject again to clear. On Cards, open the subject/count above the question for filters, tagging and Manage cards. Switch AFM → Audit → AFM to recover a revealed answer in this visit. In Notes, use the list's folder and + controls to create or upload. On Focus, expand beside Start/Pause. Running and paused clocks keep their subject.

Verified 27 unit tests, TypeScript, targeted lint, 23 selected browser tests and the headless preview smoke. Inspected local Chrome captures, including narrow phone, tablet and desktop. Added regression coverage for extra bars, dialogs, upload menus and subject resets. No release build, complete browser suite, physical device or production checks.

Next: try long answers and touch interactions on the real Galaxy tablet. Keep generated AGENTS.md and next-env.d.ts edits unstaged.
