# Study Atlas · 18 December 2026

Cards has a Source filter in Today's review: All, Textbook, Past papers / RTP / MTP, and MCQs. Migration `202612180001` is applied live and the 1,675 kit cards are tagged (1,119 textbook, 556 exam). MCQs are answered on the card, then graded. Their schedule lives in `exam_question_progress`, so they don't count in the daily queue, streak or Analysis.

Cards show S/A/B/C tags on the card face (`card-tags.tsx`), with an on/off switch in Today's review kept per device. MCQs have no tags.

The link preview is now `src/app/opengraph-image.png`, and `icon1.png` (192px) joins the favicon. `/` no longer carries noindex, because Google reads the search icon from the home page.

The Library PDF reader update (c2b2473) is on main.

Evidence on Node 24: tsc, build, lint (one known warning), 52 unit tests, and card-sources, subject-canvas, folio-sessions and folio-refinements specs. One Notes preview test failed once and passed on rerun.

Gaps: notes.spec:560 and :603 still fail on nav count. The Redmi pen, iPad full screen and rotated-PDF ink downloads are unchecked on real devices. Google sign-in status: see Supabase and Vercel.

Next action: ask Google Search Console to re-crawl https://studyatlas.online/ so the new icon replaces the cached one.
