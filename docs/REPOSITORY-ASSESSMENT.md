# Repository assessment

Assessed 14 December 2026 at main `30c32b99b1be2afc3d5708a55bdf9be861d506f3`.
Clean checkout; feature branch created without resetting history. Existing remote advanced-evaluation branch remains untouched.

The original application is static HTML/CSS/JavaScript (`public/index.html`, `analytics.js`) with seven dashboard sections, localStorage demo cases and JSON/CSV/print exports. TypeScript Node 24 Web Handler APIs provide health and five evaluation types. Calibration, decision and benchmark checks are deterministic; evidence and consistency use the Vercel AI SDK's protected Anthropic/OpenAI provider. Model-backed routes require authentication and Vercel Firewall controls. No database is connected. No framework migration is needed.

`package.json` used npm scripts, TypeScript 5.9, AI SDK 6, Zod 4 and Node's test runner. No lockfile, browser suite, CI or root licence was present. `tsconfig.json` uses strict NodeNext ES2024. `vercel.json` serves public/ and a 30-second evaluate function. Existing environment requirements: AGENT_ENABLED, EVALUATION_API_TOKEN, provider keys, EVALUATION_PROVIDER, EVALUATION_MODEL, RATE_LIMIT_SECRET and reserved DATABASE_URL.

Baseline: `npm install --ignore-scripts`, `npm test` (9 passed), `npm run typecheck` (passed). Existing source files and documentation were read; original public application and evaluators are preserved. New Nexus functionality is served at `/nexus/`.

Licensing: no original licence; do not silently relicense original code. New Nexus contributions are MIT; vendored nsDeploy remains Apache-2.0, with upstream notices retained. Dependency metadata and lockfile are retained for reproducibility. See THIRD-PARTY-NOTICES.md.
