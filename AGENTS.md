# Scorpio working agreement
Applies to Claude Code, Codex and anyone changing this project. Before changing application code, read this file, PRD.md, ARCHITECTURE.md, DESIGN.md, RULES.md, TASKS.md and PROGRESS.md, plus the entire private/Serial_Hackathon_Winner_Playbook_Expanded_2026.pdf. If PDF reading is unavailable, use a local PDF reader or pdftotext. The seven documents supplement the complete playbook. Official event rules and security constraints take precedence. Preserve user work. Re-read affected sections when scope or evidence changes.

Start from the foundation milestone. Score using the playbook rubric with cited evidence and explicit unknowns. Use the owner's minimum 90/100 for a full build and 95/100 as a target, never an invented result. If evidence is weak, run the smallest useful test or record the actual blocker. No feature coding before the seven documents exist. Keep paired implementation and verification steps small. Read official current docs before using provider APIs, record versions actually installed and check the normal browser workflow. Do not hardcode the example filename, transcript, timestamp or result.

Update TASKS and PROGRESS after each meaningful step. Record test inputs, commands, observed outcomes and outstanding risks with redacted evidence. Keep the public hackathon.md factual from day one. Write all user-visible copy according to DESIGN.md. No backdating, fake users, fake benchmarks, speculative testimonials, fake integration or claims of sponsor approval. Never publish private playbook, source media or private logs.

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
