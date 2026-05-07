# Supabase User Data Setup

This is the first Study Atlas migration for real per-user data isolation. It creates the app data tables in Supabase Postgres and enables Row Level Security on every table.

## Apply the migration

1. Open Supabase Dashboard.
2. Go to `SQL Editor`.
3. Open `supabase/migrations/202605050001_user_data_rls.sql` from this repo.
4. Paste the full SQL into Supabase.
5. Run it once.

If you later use Supabase CLI, this file is already in the standard `supabase/migrations` folder.

## What it creates

User-owned tables:

- `profiles`
- `folders`
- `materials`
- `lecture_notes`
- `course_subjects`
- `study_days`
- `pomodoro_sessions`
- `app_settings`

Tables that inherit ownership through user-owned parents:

- `analyses` through `materials`
- `cards` through `materials`
- `review_logs` through `cards` and `materials`
- `course_chapters` through `course_subjects`

Server-only table:

- `user_drive_connections`

`user_drive_connections` stores Google refresh tokens, so the migration enables RLS but intentionally does not add direct authenticated-user policies. The app should access that table only from trusted server routes using the service-role key.

## Important checks after running

In Supabase, go to `Table Editor` and confirm RLS is enabled for all Study Atlas tables.

Then go to `Authentication` -> `Users` and confirm new signup users have UUID ids. Those ids will become the `user_id` values for app rows.

## Next implementation step

The app currently keeps structured study data in local SQLite. After this migration is applied, the next code step is adding a Supabase data adapter that mirrors the existing `src/lib/db.ts` functions against these Postgres tables, then switching reads/writes per user from SQLite to Supabase.
