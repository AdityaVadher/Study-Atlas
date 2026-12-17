# Study Atlas · 17 December 2026

On `main` at 99d63c8 (pushed from `codex/atlas-folio`). Production (studyatlas.online) still serves the previous build; deploy only on Aditya's go. Preview with `npm run preview:folio` from study-atlas/ with Node 24 and Chrome (ports 3276/3277, sample data only).

Folio is the root design system (palette, DM Sans, Source Serif) on every page; one primary fill and one progress colour; study plan form deduplicated; card grades preview intervals; one name per page (Today, Cards, Focus, Light).

Second pass: phone bottom tab bar (hidden in the reader), centred ⌘K palette with Go to and Actions, reader one-row phone toolbar with saved zoom, Library rows with chevrons and a quiet Delete, Course Track "Start revision 1", Analysis empty state, one date formatter (`src/lib/format-date.ts`), "Plan done for today", 44px phone tap targets, larger phone Focus timer.

Evidence: tsc, lint, 28 unit tests and the full Playwright suite (tests updated only for intentional renames and the tab bar). Two specs (notes :61, folio-navigation :101) are occasionally flaky under dev load. 24 captures, no overflow or page errors.

Gaps: Audit icon still matches search; typography scale, Settings sections and Notes previews not started.

CA Final data (17 Dec, live DB): approved reset deleted 41 load-test accounts, the sample course and all study data of the 4 real accounts (logins kept). Backup: ~/Documents/Codex/Study-Atlas-backups/. Imported with `scripts/import-ca-final.mjs`: published course `ca-final`, 6 papers, 1,675 cards, 76 ICAI PDFs as published reader documents linking 458 FR/Audit cards to cited pages, 3,513 questions/MCQs in new `exam_questions`/`exam_cases`. Questions page `/study/questions` is on branch `claude/project-thread-1usrfs`, not yet rendered in a browser. AFM/DT/IDT module PDFs await approval.

Next action — Merge the branch, deploy on Aditya's go, then sign in and click through Cards source links and Questions on phone and desktop.
