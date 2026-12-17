# Study Atlas · 17 December 2026

Local only on `codex/atlas-folio`, based on 261dec8, all work uncommitted. No push, merge, deployment or production writes. Run `npm run preview:folio` from study-atlas/ with Node 24 and Chrome (ports 3276/3277, sample data only).

Folio is the root design system (palette, DM Sans, Source Serif) on every page; one primary fill and one progress colour; study plan form deduplicated; card grades preview intervals; one name per page (Today, Cards, Focus, Light).

Second pass: phone bottom tab bar (hidden in the reader), centred ⌘K palette with Go to and Actions, reader one-row phone toolbar with saved zoom, Library rows with chevrons and a quiet Delete, Course Track "Start revision 1", Analysis empty state, one date formatter (`src/lib/format-date.ts`), "Plan done for today", 44px phone tap targets, larger phone Focus timer.

Evidence: tsc, lint, 28 unit tests and the full Playwright suite (tests updated only for intentional renames and the tab bar). Two specs (notes :61, folio-navigation :101) are occasionally flaky under dev load. 24 captures, no overflow or page errors.

Gaps: Audit icon still matches search; typography scale, Settings sections and Notes previews not started.

Next action — Aditya reviews with `npm run preview:folio`.
