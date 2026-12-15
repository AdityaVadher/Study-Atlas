# Study Atlas

Start with [HANDOFF.md](HANDOFF.md) and the relevant section of [ROADMAP.md](ROADMAP.md). Check git status and HEAD. The Next.js app is in `study-atlas/`. Read its AGENTS.md before editing it. Use [ARCHITECTURE.md](ARCHITECTURE.md) as a lookup.

- Build a personal study workspace for students. CA Final is the first optional complete kit for friends. Keep setup dismissible. No partial imports or course picker.
- Follow the current request. Work on one scoped change at a time. Use targeted search, small diffs and nearby patterns. Keep TypeScript types, shared theme variables, accessibility and existing data formats intact.
- Run npm commands from `study-atlas/` with Node 24. Start with focused tests. Read failure details only. Use `npm test` and relevant browser checks before handoff. For release work also run lint, build and verify affected workflows after deployment.
- Protect user data. Keep credentials, private PDFs, session state and raw logs out of Git. Exercise writes with isolated test data. Keep seeds and load tests outside normal checks.
- Preserve unrelated edits. A roadmap entry alone does not authorize publishing, production writes or deployment.
- After a task, replace stale HANDOFF details with current state, evidence, gaps and one next action. Keep it under 200 words. Update the roadmap when status changes and the architecture map when paths or contracts change. Use Git history for detail.
