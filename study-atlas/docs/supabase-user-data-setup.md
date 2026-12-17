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

## Current implementation

The app now reads and writes user-owned study data through Supabase only. The old local database fallback has been removed from the app runtime.

## First sign-in and the welcome tour

Use a separate staging project and a disposable inbox to check delivery before rollout.
Set the public project URL, publishable key, server-only service key and canonical
`NEXT_PUBLIC_SITE_URL` (including scheme and port). Turn on email signups and confirmation.
Include `{{ .Token }}` in both the confirmation and recovery [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
Check that a new account receives a code, wrong and reused codes fail, resend works,
reset invalidates the old password and a subsequent login reaches Today.

Google login is independent of Google Drive. Configure a web OAuth client following
[Supabase’s Google guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
In Google, authorize the app origin and the callback supplied by Supabase
(`https://<project-ref>.supabase.co/auth/v1/callback`). Set the Google client ID and secret
in Supabase Auth and enable the provider. Allow the exact app URL
`<NEXT_PUBLIC_SITE_URL>/api/auth/google/callback` in Supabase redirect URLs.
Then set `GOOGLE_SIGN_IN_ENABLED=true` server-side and restart. Use the configured origin
throughout. Check cancellation, first sign-in, returning sign-in, and the same verified
email across both providers. Confirm saved settings and notes still belong to the same user.
Disable the flag to hide the button and close both routes.

`npm run test:local -- welcome.spec` exercises the app with a loopback provider.
The dummy code is 123456. These tests neither deliver mail nor visit Google.
