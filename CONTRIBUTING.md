# Contributing

Use Node.js 24 and npm ci. Work on a feature branch and preserve the legacy dashboard. Run `npm run build`, `npm test`, `npm run test:runtime`, `npm run typecheck` and `npm run test:browser` before opening a PR. Install Chromium with `npx playwright install chromium`. Browser tests start four local ports and need process-launch permissions.

Edit TypeScript/JavaScript sources in src/ and generators in scripts/. Rebuild committed static bundles and the independent agent sites. Never edit generated graphs or bundled tool files by hand. Protocol changes must cite the pinned official specification and update COMPETITION-COMPLIANCE.md with test evidence. A visually plausible simulation is not interoperability evidence.

New tests should target observable behavior: consent before contact, fail-closed governance, exact monetary calculations and actual browser execution. Keep paid tests opt-in and obtain explicit permission before consuming credits. Use synthetic input exclusively.

Include a focused description, validation results and remaining limitations in each PR. Do not merge or alter existing production domains without the owner's release decision. Contributions must respect the scoped licence and upstream Apache notices.
