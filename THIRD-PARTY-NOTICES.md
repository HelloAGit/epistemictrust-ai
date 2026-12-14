# Third-party notices and ownership

The original EpistemicTrust AI repository had no licence at baseline 30c32b9. Its ownership and permission to relicense must be confirmed by the repository owner. The new Nexus implementation has an MIT licence scoped in LICENSE; it does not retroactively license original code.

`public/runtime/` is derived from Cognizant AI Lab's nsDeploy, Apache-2.0, commit `7c5b905aa347780515a13e5ed7f4dc979800149e`. The full licence is retained in `public/runtime/LICENSE.txt`, including all copied standalone distributions. Upstream source headers are retained. Local changes: remote.js and sandbox.js use a consent-gated transport; mcp.js uses that transport; sandbox.js rejects pending invocations on disposal. artifact-fetch.js is a new integration module. All other vendored modules are unchanged. Generated graph, validation and sly-data kernels retain their upstream notices.

Application guards use Ajv (MIT); TypeScript (Apache-2.0), esbuild (MIT), Playwright (Apache-2.0), Zod (MIT), Vercel AI SDK/provider packages (Apache-2.0), @vercel/firewall (Apache-2.0) and Node types (MIT). Exact resolved versions are pinned in package-lock.json. Dependency vulnerability verification is separately recorded in TESTING.md; licensing review is not a vulnerability scan.

No sponsor logos, external media, real financial data or proprietary datasets are bundled. All financial datasets are synthetic.
