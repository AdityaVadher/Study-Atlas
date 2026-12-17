# Study Atlas · 17 December 2026

On `main` at 99d63c8 (pushed from `codex/atlas-folio`). Production (studyatlas.online) still serves the previous build; deploy only on Aditya's go. Preview with `npm run preview:folio` from study-atlas/ with Node 24 and Chrome (ports 3276/3277, sample data only).

Folio is the root design system (palette, DM Sans, Source Serif) on every page; one primary fill and one progress colour; study plan form deduplicated; card grades preview intervals; one name per page (Today, Cards, Focus, Light).


Evidence: Folio passed tsc, lint, unit and Playwright suites; two specs are occasionally flaky under dev load. Import branch: 32 unit tests, lint, live query check of Questions and card source links.

Gaps: Audit icon still matches search; typography scale, Settings sections and Notes previews not started.

CA Final data (17 Dec, live DB): approved reset deleted 41 load-test accounts, the sample course and all study data of the 4 real accounts (logins kept). Backup: ~/Documents/Codex/Study-Atlas-backups/. Imported with `scripts/import-ca-final.mjs`: published course `ca-final`, 6 papers, 1,675 cards, 76 ICAI PDFs as published reader documents linking 458 FR/Audit cards to cited pages, 3,513 questions/MCQs in new `exam_questions`/`exam_cases`. Questions page `/study/questions` is on branch `claude/project-thread-1usrfs`, not yet rendered in a browser. `scripts/host-chapter-modules.mjs` hosts 75 AFM/DT/IDT chapter PDFs (cached in ~/Claude/Audit Theory/icai-modules), each card linked to its chapter start. Every card except IBS (no study material) opens a source in-app.

Live check 17 Dec (signed in): Questions, MCQ checking and card source links work; Cards now skips the 2 MB data cache (deck payload is 7 MB). Cards loads slowly because the whole deck goes to the browser.

Notes home (17 Dec, unreleased, branch claude/project-thread-1usrfs): published course PDFs (title "CODE · …") now sit in a collapsible per-paper tree (Study material, Past papers, RTPs, MTPs) via `src/lib/course-notes.ts` and `notes-course-tree.tsx`; open state is kept per account in localStorage. Checked with the fixture at desktop and phone width, not against live data.

Question papers: `scripts/host-question-papers.mjs` hosted 140 papers (8 reused); all 3,513 questions open in the reader, 1,719 at their exact page. Notes files 291 course PDFs in collapsible per-paper branches. Subject switcher defaults to all six papers when no plan exists.

Next action — Aditya to review Notes, Questions and Cards on his tablet.

Course Track (17 Dec, unreleased, branch claude/project-thread-1usrfs): first visit seeds six CA Final papers and 119 chapters per account once; paper rows show lectures, R1-R3, difficult flags and Studied Xh Ym (total and this week), with a total at the top. Focus sessions now store the paper in `pomodoro_sessions.subject`; older sessions count by paper named in the title.

Evidence: tsc, lint, 51 unit tests and build pass. Probe with a throwaway user (deleted) confirmed saves and reads fall back cleanly while the column is missing. Not rendered in a browser against live data.

Next action — apply `supabase/migrations/202612170003_focus_session_subject.sql` to production before deploying, then check Course Track with a real session.

Notes reader (17 Dec, PR #5): View menu offers one page, two pages, vertical or horizontal scroll and focus mode (Esc leaves). The Note button opens the module's own handwritten note in a resizable split (left/right) that uses the module's toolbar; rename and add pages from its header. The Clip tool drops a rectangle onto a note page as a movable, resizable image linked both ways. Linked notes use `side_notes.note_id` and `note_clips` (migration 202612170005, needs applying to production before deploy). Notes tabs have "+" to open another note, and double-click/F2 renames a tab. Handwritten-only filter in Notes and the folder pane. Evidence: `tests/browser/reader-layouts.spec.mjs`, Notes specs, 52 unit tests, lint, tsc, build. Gap: no real-pen iPad check. Next action: Aditya to try clipping on his tablet.
