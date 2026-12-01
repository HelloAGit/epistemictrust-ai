# Evidence Studio

The existing dashboard gains an Evidence Studio module. It accepts a JSON packet with a question, answer, exact claim spans, supplied excerpts, citation assessments, declared source metadata and an append-only review array. Import the bundled synthetic example or a packet matching `src/lib/trust.ts`. Synthetic, user-supplied and live origins remain explicit.

## Trust rubric

Weights follow the requested policy. Source Quality is 25%, Evidence Freshness 15%, Consensus 20%, Citation Density 15%, Explainability 15% and Validation History 10%.

Source Quality is mean caller-assigned quality for distinct cited excerpts. Freshness is mean exp(−age in days / 365) for known, nonfuture publication dates. If any included source lacks the metadata required for one of those dimensions, the whole dimension is unavailable. Retrieval dates do not substitute for publication dates.

Consensus is mean per-claim support share across decisive supplied support and contradiction assessments. Duplicate excerpts count once per claim. Conflicting votes on the same excerpt are excluded. This support share is distinct from specialist-agent agreement.

Citation Density is the fraction of claims with a cited excerpt assessed as supporting or partial. It measures coverage rather than the number of repeated citations. Explainability measures whether a claim has a nonempty explanation and does not establish explanation quality. Validation History is endorsement share among the latest decisive reviews for each reviewer and claim, based on caller-supplied identities. Earlier reviews remain in the audit array.

Available weights determine dimension coverage. The provisional index is the weighted mean of available dimensions, scaled to 100. A grounding penalty subtracts up to 15 points in proportion to claims lacking supplied support. It is an explicit product policy. Missing source excerpts yield no numeric score. Scores with different coverage are not directly comparable. The index has not been calibrated against real-world correctness and must not be presented as a probability or certification.

## Grounding and provenance

Unknown citation IDs, missing excerpts, unsupported claims and contradicting assessments produce explicit findings. URL validation checks syntax and permits HTTP or HTTPS without embedded credentials. The app does not fetch URLs. SHA-256 fingerprints identify supplied excerpt contents. Dated events and lineage edges are caller-declared. Cyclic or unknown lineage references fail validation.

An interactive SVG and keyboard-accessible node inspector show answer, claim, document and reviewer relationships. A table exposes every graph edge. Graphs do not imply causal identification. Replay displays recorded operations and audit summaries.

## Counterfactuals and bias

Removing each source recomputes the rubric and grounding coverage. Changed coverage is flagged. Editing and reanalysing a packet allows a new-evidence scenario. The synthesis agent can list assumptions and evidence that would change its judgment.

Geographic, perspective and publisher distributions use distinct cited excerpts, including Unknown groups. Political and publication bias remain unmeasured without external coding and a search universe. Concentration alone does not establish bias.

## Five specialist agents

`POST /api/trust/adjudicate` runs one of Evidence, Verification, Counterargument, Bias or Synthesis. The first four roles see the same packet independently. All roles use the configured provider and model. Synthesis requires four HMAC-signed reports for the exact packet hash. Claim coverage and source IDs are checked server-side. Authenticated Production and the existing Vercel Firewall check are mandatory for every role call.

The browser runs the bounded calls sequentially, retains successful receipts when a later call fails, and offers resume and cancellation. Each call has a 24-second deadline, one agent step and no model tools. The body limit is 512 KiB to carry signed reports, while the evidence packet remains capped at 64 KiB. There are no automatic provider retries. Cancellation cannot guarantee that a submitted provider call avoids billing.

Receipts use the server-only `ADJUDICATION_SIGNING_SECRET`, falling back to the existing `RATE_LIMIT_SECRET`. The operator bearer token cannot sign reports. Rotating the signing secret invalidates prior receipts.

A synthesis report can be applied as model-assisted citation assessments and the index recalculated. Prior packets and agent reports remain in the session export for audit. Model assertions do not establish independently verified sources.

## Review and monitoring

The reviewer register is local and self-declared. It supports attributed endorsement, disagreement, correction and needs-review records. Verified professional identities, external expert recruitment, payments and a shared marketplace remain future integrations.

Snapshots persist only after the user explicitly saves on the device. Up to 50 packets are retained until cleared. Profiles have separate deletion controls. Monitoring filters the last 30 days by exact question, model, method and origin, and shows index, grounding and quality changes. Optional per-claim `referenceOutcomes` produce accuracy and Brier metrics from caller-supplied labels. Outcome verification and statistically supported drift detection require additional evaluation data and study design.

The deterministic `POST /api/trust/analyze` endpoint stores nothing and has a 64 KiB JSON limit. Browser storage is unsuitable for confidential shared-device use. Multi-tenant persistence and credential verification are pending.

## Verification

Run `npm test`, `npm run typecheck` and `npm run test:browser`. Browser tests launch the local development server. Install Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome. Mocked agent tests cover contract validation, tampered receipts and resumable partial failures. Live provider integration requires a separate authenticated Production run.
