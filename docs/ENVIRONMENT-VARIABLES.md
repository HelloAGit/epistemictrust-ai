# Environment variables

The original AGENT_ENABLED, EVALUATION_API_TOKEN, EVALUATION_PROVIDER, EVALUATION_MODEL, ANTHROPIC_API_KEY, OPENAI_API_KEY, RATE_LIMIT_SECRET and reserved DATABASE_URL remain supported. Legacy controls are unchanged.

| New variable | Purpose / safe default |
|---|---|
| AI_PROVIDER | demo; optional claude/openai protected API mode |
| ANTHROPIC_MODEL / OPENAI_MODEL | Explicit model IDs, no guessed defaults |
| DEMO_MODE | true; paid calls require false |
| MAX_DAILY_REQUESTS | 100 maximum accepted setting |
| MAX_DAILY_SPEND_GBP | 1 default; at most 30 |
| MAX_TASK_COST_GBP | .10 maximum |
| MODEL_INPUT_GBP_PER_MILLION / MODEL_OUTPUT_GBP_PER_MILLION | Operator-verified positive GBP model rates; required before live calls |
| BUDGET_REDIS_REST_URL / BUDGET_REDIS_REST_TOKEN | HTTPS Redis REST service supporting atomic EVAL; missing service blocks paid calls |
| AGENT_ALLOWED_ORIGINS | Reserved deployment hint; current browser policy is configured explicitly in Governance |

Cost reservation conservatively bounds input tokens by UTF-8 bytes plus a 4,000-byte instruction/schema margin and the existing 2,500-token output ceiling. Calls reserve cost atomically in one UTC-day global Redis record with 48-hour expiry. Failed calls do not refund reservations, preventing undercounting. Model pricing/rate changes require configuration review; this is a ceiling estimate, not reconciled billing.

Never paste secrets into chat, commit .env files, add them to manifests, browser storage or reports. Configure server values directly in the hosting platform. A browser session/authentication bridge for paid public use is not implemented; do not weaken bearer authentication to enable it.
