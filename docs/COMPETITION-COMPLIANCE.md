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

## Verified development evidence (14 December 2026)

| Requirement | Current status | Evidence |
|---|---|---|
| Manifest and two-agent portable JSON/HOCON data model | Implemented and tested | checkManifest/checkNetwork; runtime.test.mjs; root published graph |
| Browser engine and internal delegation | Implemented and tested | pinned nsDeploy Engine; Playwright cross-origin workflow |
| Grounded MCP capability | Implemented and tested | api/nexus/mcp.ts financial_reference; browser asserts tools/call |
| Second-origin exact network loading and local execution | Implemented and tested | ports 3101–3103; browser worker traces and external contributions |
| Consent denial prevents contact | Implemented and tested | browser zero-request assertion; runtime unit test |
| Invalid networks, cycles, budgets, fail-closed behavior | Implemented and tested | six runtime tests; duplicate, front mismatch, missing tool and cycle assertions |
| Router inheritance and private context | Implemented and tested | browser peer isolation test; empty sly_data and no authorization header |
| Public HTTPS execution and independently hosted projects | Implemented but unverified | configs ready; final deployment evidence recorded separately |
| General model streaming / arbitrary external network compatibility | Partially implemented | upstream supports it; Nexus adapter currently restricts to JSON and browser://mock |
| Claude/OpenAI inference | Implemented but unverified | protected server provider abstraction; no paid requests run |
| Authenticated public paid browser session | Pending | current browser demo has no privileged bearer token |
| Destination-scoped private context exceptions | Partially implemented | default-deny tested; positive allow exceptions not enabled by Nexus UI |
| Optional peer executable bundles | Implemented and tested | CSP worker, integrity hashing, real browser bundle execution; broader adversarial review pending |
| MCP auth, OAuth, action bridges, BYOK | Optional | omitted or disabled by adapter |
| Full public open-source release of original code | Pending | original repository had no licence; ownership confirmation needed |
| Human-narrated video, screenshots, registration and final submission | Pending | owner action; actual local screenshot captured |

Passing local tests demonstrates the supported deterministic profile, not complete general-purpose MVP conformance. The official specification remains the source of truth. No live AI reasoning, identity verification or production reliability is inferred from deterministic fixtures.

### Remaining product gaps

The UI provides structured scenario editing; free-form task interpretation and model-driven task decomposition are not wired into browser graph execution. Trust/policy modules are reusable but are not separate universally callable public agent networks. Benchmark histories can be inspected, but automated regression trend charts and general third-party benchmark adapters remain pending. Finance profiles share a deterministic operation module. The supported runtime rejects action modules and REST toolbox definitions, and resolves JSON only. Public HTTPS interoperability is unverified until separate previews can be created. These gaps mean the entire requested definition of done is not yet satisfied.
