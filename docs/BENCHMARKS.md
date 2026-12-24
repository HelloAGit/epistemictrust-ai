# Benchmark laboratory

datasets/benchmark-cases.json contains 50 explicit cases, generated reproducibly by scripts/datasets.mjs: 10 financial calculations, 10 invoice extraction/aggregation, 10 cash forecasts, 5 missing/inconsistent inputs, 5 policy decisions, 5 evidence coverage and 5 unsupported-capability/error handling cases. Inputs and independently expressed expected totals are visible in the dataset.

Each case has id, category, description, input, expectedOutput, optional tolerance and evaluationMethod. Recursive comparison checks types, expected fields and finite numbers within .001 (currency functions themselves use pence). Expected errors pass only when the tool rejects. Single-case and category runs remain incomplete trust evidence. Complete runs additionally invoke five repeated forecasts for consistency.

Node tests run all cases against the deterministic operation module. Browser tests run the public self-contained tool bundle through nsDeploy's worker with real CORS requests and integrity verification. These are public synthetic fixtures, not a hidden benchmark of live commercial models. Financial tools currently share the same deterministic operation engine; profiles differ in role, capabilities and declarations, not model architecture. Invoice extraction is structured synthetic invoice processing, not OCR or free-text document parsing.

Trust Lab retains timestamped result histories, displays exact outputs, expected values, errors, calibration and latency, and exports JSON. History supports manual performance comparison. Automated regression charts and live-provider benchmark adapters remain pending. No benchmark consumes paid inference credits.
