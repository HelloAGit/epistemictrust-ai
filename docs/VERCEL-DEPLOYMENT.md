# Preview deployment

Keep the existing EpistemicTrust AI production project, domains and main branch untouched. Use four separate projects, Node 24, Other framework. Root project: repository root, npm ci, npm run build, output public/. Independent projects: agent-sites/accounting, agent-sites/invoices, agent-sites/cashflow; static prebuilt public/ directories with no install or build command.

Before independent deployment, run npm run build at repository root and commit the generated self-contained site trees. Each site has its own package.json and vercel.json. Dependencies resolve from copied public runtime and bundle assets, not an unavailable parent node_modules directory. Site config supplies CORS for public artifacts and the sandbox worker's restrictive CSP.

Use feature/agenttrust-nexus for previews. Do not create Git-linked projects using an unintended main-branch production build. Verify team, project, commit and preview target before every deploy. Do not use --prod, promote, assign existing aliases, alter production branches or purchase services.

After deployment verify HTTPS GET manifest and network JSON, CORS headers, worker CSP and a complete browser workflow across the actual preview origins. Add preview URLs through Settings. Deployment protection may prevent public cross-origin fetches; report that boundary instead of bypassing it or claiming conformance. Owner review is needed before removing protection or publishing a final competition URL.

Model-backed APIs remain disabled by default. Static agent projects require no credentials. Main preview serves the deterministic explanation path without credentials; protected live APIs need the documented server controls. Final verified deployment IDs and URLs are recorded in SESSION-REPORT.md when available.

On 14 December 2026, the connected Vercel API returned HTTP 403 (no permission to create project) for all four requested new projects in the connected team. No project or deployment URL was returned and no production project was changed. The authenticated CLI fallback subsequently succeeded in creating the four projects. The first preview was then rejected with first_deployment_production: Vercel requires the initial deployment of each new project to be Production. This is pending explicit user approval; no deployment URL exists yet.


## Configured projects

| Project | Project ID | Root | Node |
|---|---|---|---|
| agenttrust-nexus | prj_h9LMNI9Ov3aUIpprZip5c8oSDSVa | repository root | 24.x |
| nexus-accounting | prj_gX5WKvN3uA244F5MFzy7P2gD59sO | agent-sites/accounting | 24.x |
| nexus-invoices | prj_Ww7yixFgUpW3Kyo3FQFBajnSVaML | agent-sites/invoices | 24.x |
| nexus-cashflow | prj_JJIEiAyi1taIlFqRU2E90OnspEoJ | agent-sites/cashflow | 24.x |

All belong to team_vq3VxBsyEbVGSQ3sQWA6y2La, the verified connected team. No Git repository is automatically linked and no existing production project is selected. Use explicit project IDs and scope; future source deployment must use the matching root settings. Do not follow the CLI's suggested --prod command until the user approves initial deployment to these new projects.
