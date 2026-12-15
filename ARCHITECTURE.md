# Study Atlas code map

Paths below start in `study-atlas/`. Next.js App Router, React, TypeScript and Supabase. See `docs/` for setup and rollout notes. Check migrations against the target environment before assuming a schema is deployed.

| Area | Start here |
|---|---|
| Layout | `src/components/app-shell.tsx`, `app-nav.tsx`, `study-tabs.tsx`, `keyboard-shortcuts.tsx` and `src/app/globals.css` |
| Notes | `src/app/study/notes/page.tsx` composes Bookshelf, NotesWorkspace and LectureNoteForm. The latter two use guides, lecture notes and folders from `src/lib/materials.ts`. Preserve legacy data when unifying the UI. |
| PDFs | `src/app/study/notes/[id]/page.tsx` re-exports `study/files/[id]/page.tsx`. See `src/components/reader.tsx`, `ink-bar.tsx` and `reader-controls.tsx`. |
| Persistence | `src/app/api/reader/route.ts` handles upload, registration, opening, page marks and completion. `src/lib/reader.ts` filters by owner or published status. Private bucket `atlas-reader`, tables `reader_documents` and `reader_marks`. Inspect `supabase/migrations/*reader*.sql`. |
| Ink | `src/lib/reader-types.ts` stores normalized points and optional style. `ink-tools.ts` handles drawing styles and hit testing. `ink-draft.ts` merges compatible additions. Preserve conflicting erasures for resolution. Keep PDF runtime tracing in `next.config.ts` and assets in `scripts/reader-assets.mjs`. |
| Cards | `src/components/flashcards-studio.tsx`, `deck-admin.tsx`, `src/lib/official-decks.ts`, `study-cards.ts`, `recall.ts` and `src/app/api/review/`. Question links use card IDs and page positions. |
| Planning | `src/lib/study-plan.ts`, `planner.ts`, `focus-clock.ts`, `analysis.ts`, `src/components/day-planner.tsx` and `focus-sync.tsx`. Check IST date boundaries. |
| Identity | `src/lib/auth.ts`, `admin.ts` and `supabase.ts`. Validate ownership server-side. Keep service keys server-only. |
