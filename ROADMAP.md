# Study Atlas roadmap

The first beta is for friends. Keep personal notes, planning and revision useful without preloaded material. Defer native Android, AI Studio changes, payments, other courses and public launch.

## Shipped foundations

| Phase | Delivered | Commit |
|---|---|---|
| 1 | Focus recovery, ink drafts and concurrent progress | abb6c10 |
| 2 | Account onboarding and personal study goals | 6933378 |
| 3 | Calendar, Focus and collapsed overdue tasks | 5920e38, 17c1797 |
| 4 | PDF ink toolbar, presets, undo, redo and production PDF registration | 88d151c, 9df681c |

## A · Phase 5 · Notes workspace — release 15 December 2026

- [x] 5.1 Consolidate the duplicate upload panels into one compact Add Note menu. Keep PDF import working. Remove Live Activity, Generated and Lecture Files UI. Preserve access to existing files and marks.
- [x] 5.2 Use one full-height reader/editor with a compact toolbar. Remove wasted headers and footers.
- [x] 5.3 Add a searchable, collapsible folder and subfolder pane. Use a drawer on phones. Preserve file identity across moves.
- [x] 5.4 Add New Note for immediate handwriting alongside Upload PDF. Save in the selected folder. Verify reload and undo.
- [x] 5.5 Support blank, ruled, dotted and grid backgrounds without changing ink coordinates.
- [x] 5.6 Open multiple documents in tabs. Keep drafts separate during switches.
- [x] 5.7 Library PDF reader: add blank pages, scroll and two-page layouts, full screen, and download with annotations.
- [x] 5.7 Offer the last document and page per account via Continue in the Notes browser.
- [x] 5.8 Verify existing and new notes, import, save, undo and reload across phone, tablet and laptop, both themes. Check folder collapse and keyboard navigation.

## A · Phase 6 · Handwriting

- [x] 6.1 Erase continuously across strokes. Undo a whole gesture. Add precision erasing.
- [x] 6.2 Cycle three saved pen colours and eraser. Confirmed on Galaxy Tab S9 FE+ in Chrome. Toolbar fallback available.
- [x] 6.3 Lasso to move, resize, copy and delete. Test persistence and undo.
- [x] 6.4 Per-stroke pressure, smoothing, favourite preset pairs, shapes, palm rejection and two-finger navigation. Legacy marks retested. Physical tablet tuning remains unverified.
- [x] 6.5 Flexcil-style reading: vertical/horizontal scroll, two-page view, focus mode, the module's own handwritten note in a resizable split sharing one toolbar, rectangle clips placed on its pages and linked both ways, a "+" tab picker and tab rename. Notes has a Handwritten-only filter.

## Design pass · 16 December 2026

- Remove Past Year Mapping, simplify navigation and Settings, introduce neutral light and charcoal themes and tighten daily workflows. See [design review](DESIGN.md).
- [x] Open Notes in a folder browser. Put daily study actions, due cards, the monthly calendar and subject lists before optional setup and analytics.

- [x] Anchor the legal footer and consolidate Settings into the profile.

- [x] Make Home the daily planner and move detailed review and focus charts into Analysis.

- [x] Link Focus to planner tasks, share the timer with Notes, and log whole minutes separately from task completion.

- [x] Simplify signed-out navigation and show a sample Notes workspace on the sign-in page.

- [x] On the local polish branch, prioritise active focus and share exact-page Continue between Home and Notes. Distinguish the all-folder filter from Library search.

- [x] Separate exam PDFs and material uploads, scope Library results and return from the reader to the file’s folder or paper search.

- [x] Separate upcoming revision, today’s progress and study history in Calendar. Restore the previous timer state on cancelling End session and support pause/resume in Notes.

- [x] On the local polish branch, replace the decorative Reading Room with the flat Study Desk, responsive navigation rail, one continuous Today agenda and a keyboard-friendly Notes index.

- [x] Local review only: Folio ties the week planner, Quick find, Notes preview, Read/Markup, Focus and review progress together. Flashcards now remembers each subject’s chapter and revealed card during a visit. No production changes.

- [x] Folio local preview: add Paper and Plain backgrounds, reduced-motion-aware highlights, stable short-card reveals, long-form review, equal-weight grades and mobile Notes details. Pending physical-device review before merge.

- [x] Folio local preview: use the same grey-periwinkle paper on all neutral pages in both themes. Use cards for Today and the month calendar, with completed tasks, revision and exam markers. Keep Focus open with a centered timer and inline presets. Use compact floating controls and match view and preference switches to the navigation pill.

## B · Phase 7 · Offline · On hold

- [ ] Installable PWA, downloaded PDFs, offline notes and reviews. Test offline restart, reconnect, duplicate replay, conflicting edits and account switching.

## C · Phases 8–9 · Content and connections

- [ ] 8. **In progress.** CA Final kit imported live on 17 December 2026 (1,675 cards, 76 linked ICAI PDFs, 3,513 questions and MCQs). Still to do: Check every answer, attempt and question link against source pages. Verify scheduling, analytics and automatic/manual paper progress. Offer one optional complete CA Final kit, now or later from Settings. Repeated setup must preserve personal work and avoid duplicates.
- [ ] 9. Connect selected handwriting to flashcards and source pages. Add split-screen answers, mistake review and subject-level Calendar, Focus and Course Track insights.

## D · Phases 10–11 · Release readiness

- [ ] 10. Review shared controls, subtle glass, neutral dark mode, shortcuts, gestures, navigation speed and large PDFs.
- [ ] 11. Review authentication, account isolation, storage, uploads, database policies, advisories, backups, recovery and concurrent edits. Check privacy and autosave throughout earlier phases too.

## E · Phase 12 · Friends beta

- [x] Local first visit with optional name and focus goal, five-step tour and Settings replay. Email verification and optional Google login tested with a fixture.
- [ ] Check real email delivery, Google consent and repeat sign-in in staging. Check kit acceptance and dismissal. Trial daily use with friends, monitor errors and storage, resolve feedback.
