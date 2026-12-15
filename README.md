# Study Atlas

Start with [Handoff](HANDOFF.md) · [Roadmap](ROADMAP.md) · [Code map](ARCHITECTURE.md) · [Working conventions](AGENTS.md).

Open this repository root as the project. Use Node 24 and run npm commands inside `study-atlas/`. Install from the lockfile with `npm ci` on a fresh clone. For signed-in development configure a test environment using `.env.example` and the [app guide](study-atlas/README.md).

| Command | What it verifies |
|---|---|
| `npm test` | All local unit tests including planner, clock, ink, recall and linked questions |
| `npm run test:notes` | Ink, recovery and reader progress logic |
| `npm run test:annotations` | Ink styles, hit testing and conflicts |
| `npm run test:flashcards` | Recall and linked question coverage |
| `npm run test:responsive` | Account and privacy pages at phone, tablet and laptop widths |
| `npm run test:security` | Local signed-out Notes redirect and reader/admin access checks |
| `npm run test:local` | Both browser suites together |
| `npm run test:production` | Read-only live account and privacy page status and titles |

Browser suites start a temporary signed-out dev server on loopback port 3276. Keep that port free and stop any other Next dev process in this checkout. Use installed Chrome or run `npx playwright install chromium` and set `ATLAS_BROWSER=chromium`. Failure screenshots stay in ignored test-results. Next dev may regenerate app AGENTS.md and next-env.d.ts. Review generated diffs separately.

These checks do not cover authenticated persistence, hardware pens or cross-account isolation. For Notes changes use a disposable test account and PDF. Draw, reload, verify, undo, reload again and check that the mark stays removed. Verify touch and pen gestures on hardware.
