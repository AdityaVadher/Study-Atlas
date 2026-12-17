# Study Atlas · 17 December 2026

`codex/welcome` merged into `main` at 790d434 and live on studyatlas.online (/welcome responds; Google sign-in stays off until GOOGLE_SIGN_IN_ENABLED=true). No provider changes or production data writes.

Email verification leads to /welcome. Optional name and daily focus goal feed Profile and Today. Skip setup leaves both untouched. Settings → Replay tutorial opens /?tour=1. The five illustrated steps use desktop navigation or phone tabs. The existing study plan stays at /onboarding.

Google login uses Supabase PKCE with the existing session cookies. The project’s read-only settings showed email signup and confirmation enabled and Google disabled. See study-atlas/docs/supabase-user-data-setup.md for staging configuration. Real mail delivery, Google consent and physical phones remain unverified.

Evidence on Node 24 after merging main: tsc, lint (one expected warning on the Google redirect), build, 52 unit tests and welcome.spec (4 passed) covering for email, Google simulation, goals, skipping and replay. Use npm run test:local -- welcome.spec from study-atlas/ with ports 3276/3277 free.

Prior release dependencies remain. Check migrations 202612170003 and 202612170005 before deploying Course Track and reader changes. Physical pen review remains open.

Next action — sign up on production with a disposable email to confirm the code arrives, then enable Google in Supabase and Vercel when ready.
