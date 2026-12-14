import { DEFAULT_TRUST_WEIGHTS, type TrustEvidence, type Weights, type Metric } from './trust-types.js';
export { DEFAULT_TRUST_WEIGHTS } from './trust-types.js';
export function trustScore(evidence: TrustEvidence, weights: Weights = DEFAULT_TRUST_WEIGHTS) {
  const keys = Object.keys(DEFAULT_TRUST_WEIGHTS) as Metric[];
  if (Object.keys(weights).length !== keys.length || keys.some(k => !Number.isFinite(weights[k]) || weights[k] < 0) || Math.abs(keys.reduce((s, k) => s + weights[k], 0) - 1) > 1e-9) throw new RangeError('Weights must be non-negative and sum to one.');
  const breakdown = keys.map(metric => {
    const value = evidence[metric];
    if (!value || !Number.isInteger(value.samples) || value.samples < 0 || (value.score !== null && (!Number.isFinite(value.score) || value.score < 0 || value.score > 100 || !value.samples))) throw new RangeError(`Invalid ${metric} evidence.`);
    return { metric, ...value, weight: weights[metric], contribution: (value.score ?? 0) * weights[metric] };
  });
  const coverage = breakdown.reduce((s, v) => s + (v.score === null ? 0 : v.weight), 0);
  const sufficient = breakdown.filter(v => v.weight > 0).every(v => v.score !== null && v.samples >= 5);
  const score = Math.round(breakdown.reduce((s, v) => s + v.contribution, 0) * 100) / 100;
  const classification = !sufficient ? 'Unrated' : score >= 90 ? 'High confidence' : score >= 75 ? 'Moderate confidence' : score >= 60 ? 'Limited confidence' : 'Low confidence';
  return { score: coverage ? score : null, classification, evidenceCoverage: coverage, sufficient, breakdown, experimental: true };
}
