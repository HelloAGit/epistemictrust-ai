export function interoperability(checks: { name: string; passed: boolean }[]) {
  if (!checks.length) return { score: null, samples: 0, source: 'No interoperability observations' };
  return { score: checks.filter(c => c.passed).length / checks.length * 100, samples: checks.length, source: 'Observed interoperability checks' };
}
