<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Local Web Port

Use port `3000` for this project's web app. Prefer `http://localhost:3000` when running or opening the site in Codex.

When showing temporary example pages, visual comparisons, prototypes, or companion/demo pages during development, use ports `3001`, `3002`, or `3003`.

## Project Scope & Verification

This repository is a self-hosted Next.js + Prisma + PostgreSQL personal finance web app (mobile access via browser/PWA). The earlier store publishing kit and Capacitor native mobile wrappers are archived at git tag `archive/store-and-mobile-2026-12`.

- Keep changes focused within `src/`, `prisma/`, and minimal operational scripts in `scripts/`.
- Standard checks: `npm run typecheck`, `npm test`, `npm run lint`, and `npm run build`.
- Local production hosting and database boundaries are documented in `docs/operations/local-service.md`.
