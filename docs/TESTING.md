# Testing

Baseline: 9 original Node tests and TypeScript checking passed before changes. Current commands:

```sh
npm run build
npm test
npm run test:runtime
npm run typecheck
npx playwright install chromium
npm run test:browser
```

Node suite covers original APIs, calibration, trust weights, missing evidence, governance, all five baseline financial amounts, 50 benchmark fixtures, reliability, protected inference authentication and cost limits. Runtime suite covers upstream-shaped graphs, invalid manifests, duplicate agents, front mismatch, cycles, URL rules, zero-contact denied consent, credential-free transport, exact-network selection, budgets, private context and sanitized audit exports.

Chromium starts four local origins and checks legacy UI preservation, consent denial, actual external discovery, worker benchmark execution, comparison, governance exclusion, eligible alternative execution, £2,000 shortfall, report download, history/replay, invalid manifests and mobile overflow. Real provider inference is not called. TLS preview tests and third-party runtime cross-loading are tracked separately.

Initial browser attempt could not launch Chromium inside the process sandbox. With process permissions enabled, two tests passed and one exposed an accessible-name mismatch caused by decorative navigation icons. Explicit navigation aria-labels corrected that issue. Final results belong in SESSION-REPORT.md; no attempted test is treated as passed.

Dependency audit initially failed TLS certificate verification at npm's advisory endpoint; this is not a clean audit result. Recheck with the operating system trust store without disabling TLS validation.

Dependency audit rerun with NODE_USE_SYSTEM_CA=1 succeeded: npm audit --omit=dev reported zero known vulnerabilities on 14 December 2026. No TLS checks were disabled.
