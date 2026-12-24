export function reliability(results: { success: boolean; latencyMs: number }[]) {
  if (!results.length || results.some(r => !Number.isFinite(r.latencyMs) || r.latencyMs < 0)) throw new RangeError('Valid execution observations required.');
  const n = results.length, successes = results.filter(r => r.success).length, p = successes / n;
  const latencies = results.map(r => r.latencyMs).sort((a, b) => a - b);
  const z = 1.96, denominator = 1 + z * z / n, centre = (p + z * z / (2 * n)) / denominator;
  const margin = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator;
  return { sampleSize: n, completionRate: p, medianLatencyMs: n % 2 ? latencies[(n - 1) / 2] : (latencies[n / 2 - 1] + latencies[n / 2]) / 2, p95LatencyMs: latencies[Math.ceil(.95 * n) - 1], wilson95: [centre - margin, centre + margin] };
}
