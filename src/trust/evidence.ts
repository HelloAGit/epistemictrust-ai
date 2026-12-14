export function evidenceCoverage(supported: number, total: number) {
  if (!Number.isInteger(supported) || !Number.isInteger(total) || total <= 0 || supported < 0 || supported > total) throw new RangeError('Invalid evidence counts.');
  return supported / total;
}
