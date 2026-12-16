# Study Atlas · 16 December 2026

Local polish branch based on c9c8972. No deployment or production writes. The roadmap’s offline and dataset work remains on hold.

The shared shell now exposes Ask AI under the existing route and saved ID, keeps keyboard focus visible in the reorderable navigation, clarifies Library search and restores focus on Escape. Shared heading, action, quiet button and view-switch styles use existing theme and density variables. DESIGN.md describes the intended flow; later modules are not complete.

Node 24: 23 unit tests, TypeScript, focused ESLint and five synthetic Chrome tests passed. Coverage includes mobile and desktop, 320–1728 px header checks, dark and compact settings, search, keyboard navigation and the editor navigation popover. Physical S Pen, screen-lock recovery and real sign-in remain unverified. Leave generated app AGENTS.md and next-env.d.ts changes unstaged.

Next action: share a safe, exact-page resume decision between Home and Notes, with separate cases for active focus, empty accounts and unavailable documents.
