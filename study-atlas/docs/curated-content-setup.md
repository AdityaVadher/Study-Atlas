# Curated content + FSRS progress setup

Two migrations add the tables for curated CA Final content (and later other courses) with per-student progress.

## Apply

1. Supabase Dashboard → `Database` → `Extensions`: enable `vector` (pgvector).
2. `SQL Editor`: run `supabase/migrations/202612110001_curated_catalog_and_fsrs.sql`.
3. `SQL Editor`: run `supabase/migrations/202612110002_backfill_legacy_cards.sql`.

Both are safe to re-run. Neither changes or deletes the existing tables, so the current app keeps working until the code is switched over.

## What it creates

Shared catalog (students can read published courses only; only server code with the service-role key writes):

- `courses`, `exam_attempts`, `catalog_subjects`, `catalog_chapters`
- `study_modules` (one row per module edition, with the exam attempts it applies to), `module_chapters`
- `content_chunks` (module text with page numbers and a `vector(768)` embedding, for Ask Library)
- `study_cards` (official cards have `owner_id = null`; students' own cards have `owner_id` set)

Per student:

- `enrollments` (course + target exam attempt)
- `card_progress` (FSRS state per card: `due`, `stability`, `difficulty`, `state`, `reps`, `lapses`, ...; plus `rank` and `suspended`)
- `card_reviews` (append-only review history)
- `annotations`, `qa_threads`, `qa_messages`

Views: `user_review_days` (reviews per day, for streaks) and `user_chapter_mastery` (cards started / mastered / due per chapter).

## Rules for publishing content

- Never delete an official card. Edit it in place and bump `content_version`, or set `status = 'retired'`. Deleting a card deletes every student's progress on it.
- Set `courses.is_published = true` only when a course is ready; until then students can't see any of it.
- The embedding column is `vector(768)`. If you use an embedding model with a different output size, change the dimension before loading chunks.

## Backfill

- Every existing card becomes a personal card for its owner (`origin` `ai` or `human`, `legacy_material_id` set, no chapter).
- FSRS starts fresh: copied cards are `state = 0` (New) but keep their old due date.
- Old reviews are kept in `card_reviews` with `is_legacy = true`. Ratings are mapped to FSRS's scale: 1–2 → Again, 3 → Hard, 4 → Good, 5 → Easy.

## Not done yet

The app code still reads and writes `cards` / `review_logs`. Next steps: switch the study screen and `/api/review` to `study_cards` + `card_progress` + `card_reviews` using `ts-fsrs`, then build Ask Library on `content_chunks`.
