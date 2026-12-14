# APIs and public artifacts

Legacy routes remain unchanged: GET /api/health and POST /api/agent/evaluate (see original README and evaluation-methodology.md). They preserve their original authentication and model enablement behavior.

POST /api/nexus/explain accepts application/json up to 8 KiB:

```json
{"mode":"demo","result":{"cashAfterPurchase":13000,"shortfall":2000}}
```

Demo is public, credential-free and explicitly labelled deterministic. Success returns mode, explanation, synthetic:true, verified:false. Paid modes claude/openai require server bearer authentication, DEMO_MODE=false, matching AI_PROVIDER, selected key/model, configured cost rates, production firewall and durable Redis budget reservation. Public browser calls cannot supply the privileged token. Missing configuration fails closed with 401/503. Unsupported content type, invalid input and oversized requests reject. No inference call retries.

Public GET resources: /agent-manifest.json, /links.json, /networks/agenttrust-nexus.json, /financial-tools.js and /runtime/*. Each independent site publishes its corresponding networks and /trust-metadata.json. Only the metadata file contains custom trust declarations. Public artifacts are fetched without credentials. Redirects are rejected; manually enter and authorise their final origin.

Browser adapter methods: loadTop(), fetchArtifact(url), resolveRemote(exactNetworkUrl, chain, parentSpan), run(requestString), revoke(), cancel(). Engine traces feed a sanitised local audit projection. The demonstration uses bounded JSON networks; raw HOCON authoring should be resolved to JSON before publication.

POST /api/nexus/mcp is a stateless read-only MCP 2025-06-18 endpoint used by the caller network for financial-reference checks. It supports initialize, notifications/initialized, tools/list and tools/call. The financial_reference tool accepts a request string, returns labelled synthetic calculations and exposes no transaction capability. The browser remains the orchestrator.
