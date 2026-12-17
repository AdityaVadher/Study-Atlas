# Study Atlas · 17 December 2026

Local work on `codex/welcome` from 1c14979. Claude’s concurrent edits are in separate checkouts. No merge, provider changes, production writes or deployment.

Email verification leads to /welcome. Optional name and daily focus goal feed Profile and Today. Skip setup leaves both untouched. Settings → Replay tutorial opens /?tour=1. The five illustrated steps use desktop navigation or phone tabs. The existing study plan stays at /onboarding.

Google login uses Supabase PKCE with the existing session cookies. The project’s read-only settings showed email signup and confirmation enabled and Google disabled. See study-atlas/docs/supabase-user-data-setup.md for staging configuration. Real mail delivery, Google consent and physical phones remain unverified.

Evidence on Node 24 includes 52 unit tests, TypeScript and isolated browser checks for email, Google simulation, goals, skipping and replay. Use npm run test:local -- welcome.spec from study-atlas/ with ports 3276/3277 free.

Prior release dependencies remain. Check migrations 202612170003 and 202612170005 before deploying Course Track and reader changes. Physical pen review remains open.

Next action — verify both sign-in paths with a disposable staging account.
