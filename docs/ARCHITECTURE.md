# AgentTrust Nexus architecture

The original app remains at `/`. Nexus is a static browser workspace at `/nexus/`; it consumes a resolved Neuro SAN graph from `/agent-manifest.json`. Node 24 Vercel Functions keep inference secrets server side. There is no frontend framework migration.

```
Nexus browser UI → NexusRuntime adapter → pinned nsDeploy Engine
                   ↘ deterministic policy/trust/financial modules
                   ↘ consent-gated GET artifacts from independent origins
                   ↘ peer network instantiated locally in the caller Engine
                   ↘ integrity-checked coded tools in CSP-isolated Worker
                   ↘ sanitized metadata → origin-scoped IndexedDB
Optional explanation → protected Vercel Function → AI SDK → Claude/OpenAI
```

The browser owns delegation and execution. Peer websites host public files, not remote agent execution endpoints. accounting, invoices and cashflow run on independent local origins and can be deployed without a shared backend. The fourth profile shares the cashflow website while declaring a conflicting retention requirement.

src/trust and src/governance are reusable pure TypeScript modules. src/financial calculates integer pence, with bounded, nonnegative input assumptions. src/nexus/runtime.js is the upstream compatibility adapter. Application Ajv guards supplement the official runtime validator; no invented schema is described as an official JSON schema. The public documents preserve the official `networks[].name/front_man/hocon`, `tools`, `function`, `instructions`, `class`, peer policy and router fields.

Registry trust metadata is kept in a separate trust-metadata.json. Publisher claims, synthetic data origin, observed benchmark evidence and missing identity verification are separately displayed. A score of 100 on these public deterministic fixtures is not a real-world trust guarantee.

Current graph routing uses upstream's deterministic browser mock. Actual tools and peer graphs execute; LLM reasoning is not simulated as genuine inference. Protected model explanations are a separate optional path. Fully model-driven graph execution and broad third-party graph compatibility are pending.

Future persistence/authentication can replace storage.js and the protected API authentication boundary. External registries can populate the same internal record shape. No Supabase dependency or enterprise authentication barrier is imposed on the public demo.

A caller-owned read-only MCP financial_reference capability provides a grounded deterministic cross-check. It is discovered and called through the upstream browser MCP client during the main workflow; independent peer code still executes locally in the browser worker.
