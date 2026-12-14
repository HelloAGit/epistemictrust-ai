import { calibrationMetrics } from '../lib/metrics.js';
import { reliability } from '../trust/reliability.js';
import { trustScore } from '../trust/trust-score.js';
import type { TrustEvidence, Metric } from '../trust/trust-types.js';
export interface BenchmarkCase { id: string; category: string; description: string; input: unknown; expectedOutput: unknown; tolerance?: number; evaluationMethod: string; }
export function compareOutput(actual: unknown, expected: unknown, tolerance = .001): boolean {
  if (typeof expected === 'number') return typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
  if (expected && typeof expected === 'object') return !!actual && typeof actual === 'object' && Object.entries(expected).every(([k, v]) => compareOutput((actual as Record<string, unknown>)[k], v, tolerance));
  return actual === expected;
}
export async function runBenchmarks(cases: BenchmarkCase[], invoke: (input: unknown) => Promise<unknown>, signal?: AbortSignal) {
  const results: { id: string; category: string; passed: boolean; completed: boolean; output: unknown; expected: unknown; error: string | null; latencyMs: number; confidence: number }[] = [];
  for (const c of cases) {
    signal?.throwIfAborted(); const start = performance.now();
    let output: unknown, error: string | null = null;
    try { output = await invoke(c.input); } catch (e) { error = e instanceof Error ? e.message : 'Execution failed'; }
    const expectedError = !!(c.expectedOutput as { error?: boolean })?.error;
    results.push({ id: c.id, category: c.category, passed: expectedError ? error !== null : error === null && compareOutput(output, c.expectedOutput, c.tolerance), completed: expectedError ? error !== null : error === null, output, expected: c.expectedOutput, error, latencyMs: performance.now() - start, confidence: 1 });
  }
  const categoryScore = (category: string) => { const rows = results.filter(r => r.category === category); return { score: rows.length ? rows.filter(r => r.passed).length / rows.length * 100 : null, samples: rows.length, source: 'Observed synthetic browser benchmark; not independent real-world verification' }; };
  const accuracyRows = results.filter(r => ['financial', 'invoice', 'forecast', 'missing'].includes(r.category));
  const calibration = accuracyRows.length ? calibrationMetrics(accuracyRows.map(r => ({ confidence: r.confidence, outcome: Number(r.passed) as 0 | 1 }))) : null;
  const evidence: TrustEvidence = {
    accuracy: { score: accuracyRows.length ? accuracyRows.filter(r => r.passed).length / accuracyRows.length * 100 : null, samples: accuracyRows.length, source: 'Observed task success on public synthetic ground truth' },
    calibration: { score: calibration ? (1 - calibration.brierScore) * 100 : null, samples: accuracyRows.length, source: 'Declared deterministic confidence versus observed success; no stochastic model calibration' },
    consistency: { score: null, samples: 0, source: 'Requires separate repeated executions' },
    evidence: categoryScore('evidence'), policyAdherence: categoryScore('policy'),
    reliability: { score: results.length ? results.filter(r => r.completed).length / results.length * 100 : null, samples: results.length, source: 'Observed completion including expected validation rejections' },
    interoperability: categoryScore('interop'),
  };
  return { id: crypto.randomUUID(), timestamp: new Date().toISOString(), synthetic: true, results, evidence, trust: trustScore(evidence), calibration, reliability: results.length ? reliability(results.map(r => ({ success: r.completed, latencyMs: r.latencyMs }))) : null };
}
export function addConsistency(evaluation: Awaited<ReturnType<typeof runBenchmarks>>, outputs: unknown[]) {
  const same = outputs.length >= 5 && outputs.every(o => JSON.stringify(o) === JSON.stringify(outputs[0]));
  evaluation.evidence.consistency = { score: outputs.length ? (same ? 100 : 0) : null, samples: outputs.length, source: 'Five repeated synthetic tool executions; exact output comparison' };
  evaluation.trust = trustScore(evaluation.evidence);
  return evaluation;
}
