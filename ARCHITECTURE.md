# Study Atlas code map

Paths below start in `study-atlas/`. Next.js App Router, React, TypeScript and Supabase. See `docs/` for setup and rollout notes. Check migrations against the target environment before assuming a schema is deployed.

| Area | Start here |
|---|---|
| Layout | `src/components/app-shell.tsx`, `app-nav.tsx`, `study-tabs.tsx`, `keyboard-shortcuts.tsx` and `src/app/globals.css` |
| Notes | `src/app/study/notes/layout.tsx` loads the folder tree and files into `src/components/notes-library.tsx`, which owns the tab strip, folder pane, phone drawer and inline timer. The full-height AppShell exposes site navigation in a popover. Workspace layout rules start at `#atlas-navigation` in `globals.css`. `existing/[type]/[id]/page.tsx` keeps guides and attachments accessible through their original user-owned records. |
| Reader | `src/components/document-view.tsx` serves Notes and Exam Library routes. `reader.tsx` and `ink-bar.tsx` share the same annotation workflow for PDFs and handwriting. The reader and public `/pen-test` page share `src/lib/pen-button.ts`. View preferences and local draft keys use account and document IDs. |
| Persistence | `src/app/api/reader/route.ts` handles PDF import, notes, folders, ink and resume. `src/lib/reader.ts` filters PDFs by owner or publication. The private `atlas-reader` bucket serves PDFs. `reader_documents` stores file identity, placement and paper style, `reader_marks` stores ink, and `notes_position` stores the account’s last opened file and page. Apply `supabase/migrations/202612150001_notes_workspace.sql` before releasing Phase 5. |
| Ink | `src/lib/reader-types.ts` stores normalized points and optional style. `ink-tools.ts` handles drawing styles, tap hit testing and swept eraser geometry. The reader previews erasure until pointer-up, then records one history entry. Precision fragments use the original stroke format. `ink-draft.ts` merges compatible additions. Preserve conflicting erasures for resolution. Keep PDF runtime tracing in `next.config.ts` and assets in `scripts/reader-assets.mjs`. |
| Cards | `src/components/flashcards-studio.tsx`, `deck-admin.tsx`, `src/lib/official-decks.ts`, `study-cards.ts`, `recall.ts` and `src/app/api/review/`. Question links use card IDs and page positions. |
| Planning | `src/lib/study-plan.ts`, `planner.ts`, `focus-clock.ts`, `analysis.ts`, `src/components/day-planner.tsx` and `focus-sync.tsx`. Check IST date boundaries. |
| Identity | `src/lib/auth.ts`, `admin.ts` and `supabase.ts`. Validate ownership server-side. Keep service keys server-only. |
