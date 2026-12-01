import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { trustInputSchema, analyzeTrust } from '../lib/trust.js';

test('every tutorial packet is schema valid and reproduces its lesson findings', async () => {
  const bundle = JSON.parse(await readFile(new URL('../../../public/tutorial-examples.json', import.meta.url), 'utf8')) as
    Record<string, { packet: unknown }>;
  assert.deepEqual(Object.keys(bundle), ['remote', 'research', 'healthcare', 'policy', 'retail']);
  for (const { packet } of Object.values(bundle)) {
    const input = trustInputSchema.parse(packet);
    const result = analyzeTrust(input, new Date('2026-12-01T00:00:00.000Z'));
    assert.equal(input.origin, 'synthetic');
    assert.equal(result.coverage, 90);
    assert.equal(result.counts.unsupportedClaims, 1);
    assert.equal(result.graph.nodes.length, 5);
    assert.equal(result.sources.every(source => source.verificationStatus === 'unverified'), true);
  }
});
