# Curated content + FSRS progress setup

Two migrations add the tables for curated CA Final content (and later other courses) with per-student progress.

## Apply

Run these in the SQL Editor, in order:

1. `supabase/migrations/202612110001_curated_catalog_and_fsrs.sql` (tables, RLS; installs `vector` into the `extensions` schema)
2. `supabase/migrations/202612140001_study_queue_functions.sql` (card order, stable deck keys, and the server-only functions that build each student's queue)

Both are safe to re-run. Applied to the Study Atlas Supabase project on 2026-12-11 and 2026-12-14.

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

## Legacy cards

Old user-generated cards are not copied over; official decks replace them. The `legacy_*` columns and `card_reviews.is_legacy` stay in case anything needs importing later.

## Uploading official decks

1. Set `STUDY_ATLAS_ADMIN_EMAILS` (comma-separated) in the deployment's environment variables and redeploy.
2. Sign in with one of those emails and open `/admin/decks`. Anyone else gets a 404.
3. Create the course (e.g. name `CA Final`, slug `ca-final`). New courses are hidden from students.
4. Download the template, fill one row per card, then **Check file** and **Import deck**.
5. When the decks look right, press **Publish**.

Columns: `subject_code`, `subject_name`, `chapter_number`, `chapter_title`, `question`, `answer` are required. `card_key` is strongly recommended: it is the card's permanent ID, so fixing a typo and re-uploading updates the card in place and keeps every student's progress. Rows without a `card_key` get one made from subject + chapter + question, so editing the question of such a card later creates a new card. Optional: `topic`, `explanation` (shown under the answer), `source_page`.

Uploads never delete cards. To remove one later, set its `status` to `retired` in the database.

## How studying works

- Each day's queue is due reviews first, then up to 20 new cards (`NEW_CARDS_PER_DAY` in `src/lib/study-cards.ts`). Days start at midnight IST.
- Scheduling is FSRS via `ts-fsrs`. Ratings: Again, Hard, Good, Easy (keys 1–4); the answer must be revealed before rating.
- Students can tag any card S/A/B/C and create, edit or delete only their own cards.

## Not done yet

- Ask Library on `content_chunks`.
- A setting for the daily new-card limit, and filtering decks by a student's target exam attempt.
