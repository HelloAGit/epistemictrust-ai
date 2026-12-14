# Governance

Defaults: minimum trust 85, accuracy 90%, no personal data, no external retention, no financial transactions, external consent required, maximum £0.10/task, maximum 30 seconds, no publisher origin allowlist. An empty approvedOrigins list allows user-reviewed destinations; a populated list requires exact matches. Transport consent is always required even if the organisational preference is relaxed.

assessPolicy returns agentId, allow/review/deny, reasons, violatedRules and timestamp. Mandatory violations produce deny regardless of trust. Missing mandatory claims or evaluations produce review. Both prevent business workflow execution. The UI reassesses on every policy change. The runtime rechecks at resolveRemote, including cached network access; UI eligibility alone is never sufficient.

Synthetic benchmarking is an explicit separate evaluation operation: unrated or denied demonstration profiles can be tested in an isolated worker, after origin approval, to observe behavior. This does not grant permission to join a business workflow or perform a transaction. Unknown/non-synthetic agents cannot use this shortcut. No paid benchmarks run.

ExternalForecastAgent declares external retention; the default policy denies it even with perfect synthetic fixture scores. CashFlowAgent is the eligible alternative. Policy reasons are persisted in the audit and included in decision reports. Claims remain publisher declarations, not verified evidence of real data practices.

Approval is scoped to an exact origin for the page session. Settings revokes approvals and cache. AbortController stops pending fetches; worker disposal rejects pending tool invocations. Completed effects cannot be reversed. This demonstration ships no banking, write or irreversible business capabilities.
