# Working on Scorpio

For anyone changing this project, including coding agents. Read [README.md](README.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first, and [docs/DESIGN.md](docs/DESIGN.md) before changing the page.

- **Run `npm run verify` before every commit,** and `npm run test:e2e` after changing the page or `convex/`.
- **The matching code is frozen** (`convex/lib/compare.ts`, `convex/lib/text.ts`, `convex/lib/match/`). The published accuracy belongs to exactly this code. Changing it means running the labelled test again and publishing the new numbers, whatever they are.
- **Say what was real.** Call a test simulated unless AssemblyAI answered. Keep failures and untested areas in `docs/EVIDENCE.md`.
- **Never hardcode an answer** for the sample or the test files.
- **Keep secrets out of Git.** The AssemblyAI key lives only in Convex's environment variables.
- **Keep `hackathon.md` factual** and based on what is in the repository.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
