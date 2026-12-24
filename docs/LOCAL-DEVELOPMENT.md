# Local development

Requires Node.js 24, npm and Chromium for browser tests.

```sh
npm ci
npm run dev:nexus
```

Open http://127.0.0.1:3000/nexus/. Original application: http://127.0.0.1:3000/. Independent origins: accounting 3101, invoices 3102, cashflow 3103. `npm run dev` starts only the main application. Local HTTP is allowed only for loopback. Use 127.0.0.1 consistently; localhost has a different browser origin.

Build regenerates datasets, static browser bundles, integrity digests, public manifests, resolved graphs and standalone copies. Editing src/ requires restarting the server or rerunning npm run build. Keep ports free before running tests; Playwright starts its own server and does not reuse an arbitrary running process.

No .env is required. Copy .env.example only when configuring protected APIs, never place credentials in public/. Deployable agent site public/ trees have all browser dependencies copied in; no symlinks or out-of-root module imports are required at runtime.
