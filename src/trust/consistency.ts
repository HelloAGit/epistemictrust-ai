export function consistency(values: number[]) {
  if (!values.length || values.some(v => !Number.isFinite(v))) throw new RangeError('Finite repeated observations required.');
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const standardDeviation = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
  return { mean, standardDeviation, sampleSize: values.length };
}
