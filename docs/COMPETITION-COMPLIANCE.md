# Competition compliance

Source of truth: [official specification](https://github.com/cognizant-ai-labs/agentic-web/blob/bbd9712293abd9cb47142a9da3a5a60f4d977c56/docs/worldwide_agentic_web_mvp_spec.md), MVP 0.3. Official Devpost competition/rules, worldwideagenticweb.org, otari.ai, MCP and Vercel documentation reviewed before implementation on 14 December 2026. nsDeploy commit 7c5b905aa347780515a13e5ed7f4dc979800149e is vendored with Apache notices.

This is a development evidence ledger, not certification. Initial status is pending until tests establish it.

| Requirement | Initial status | Evidence target |
|---|---|---|
| Public manifest and two-agent resolved Neuro SAN graph | Pending | public/agent-manifest.json, public/networks |
| Browser engine, internal delegation, grounded tool | Pending | src/nexus/runtime.js, public/runtime |
| Exact peer network loaded and run in caller browser | Pending | cross-origin browser tests |
| Consent before all third-party artifact contact | Pending | denied discovery test |
| Router inheritance and private-context exclusion | Pending | runtime tests |
| Invalid networks, cycles, budgets fail closed | Pending | runtime tests |
| Public HTTPS, CORS, independent websites | Partially implemented | deployment config; HTTPS verification pending |
| MCP baseline | Implemented but unverified | upstream mcp.js; hosted fixture test needed |
| Optional BYOK | Optional | omitted; credentials remain server side |
| Public site, screenshots, human narrated video under two minutes | Pending | submission requirements |
| Existing application improvements distinguished | Implemented and tested | baseline 9 tests; HACKATHON-CHANGES.md |

Official deadline: 11 January 2027 16:00 UTC. Internal target: 8 January. Existing projects must clearly distinguish new work. Entrant registration, eligibility confirmation, ownership of original code and video narration require the owner. No submission or terms acceptance is performed by this implementation.
