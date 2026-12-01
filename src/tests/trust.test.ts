import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trustInputSchema, analyzeTrust, sourceRemovalScenarios, packetHash } from '../lib/trust.js';
import { adjudicate, validPriorReceipts } from '../agents/adjudication.js';
import type { ModelProvider } from '../lib/model-provider.js';
import { POST as analyzeRoute } from '../../api/trust/analyze.js';
import { POST as adjudicateRoute } from '../../api/trust/adjudicate.js';

const now = new Date('2026-11-30T00:00:00.000Z');
function fixture() {
  return trustInputSchema.parse({
    question: 'Does the record establish completion?', answer: 'The task completed.',
    model: 'test-model', origin: 'user_supplied',
    sources: [{ id: 's1', title: 'Run log', excerpt: 'Task completed.', publishedAt: now.toISOString(), quality: 1 }],
    claims: [{ id: 'c1', text: 'The task completed.', explanation: 'A completion event is recorded.',
      citations: ['s1'], assessments: [{ sourceId: 's1', relation: 'supports' }] }],
    reviews: [{ id: 'r1', claimId: 'c1', reviewer: 'Reviewer A', specialty: 'Testing',
      decision: 'endorse', note: 'Checked the excerpt.', recordedAt: now.toISOString() }],
  });
}
const request = (body: unknown) => new Request('http://localhost/api/trust/analyze', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
test('fully supplied trust rubric matches all six requested weights', () => {
  const result = analyzeTrust(fixture(), now);
  assert.equal(result.score, 100);
  assert.equal(result.coverage, 100);
  assert.deepEqual(result.weights, { sourceQuality: 25, evidenceFreshness: 15, consensus: 20,
    citationDensity: 15, explainability: 15, validationHistory: 10 });
  assert.equal(result.sources[0].verificationStatus, 'unverified');
});

test('missing metadata is explicit and ungrounded packets have no numeric index', () => {
  const input = fixture(); input.reviews = []; delete input.sources[0].quality; delete input.sources[0].publishedAt;
  const result = analyzeTrust(input, now);
  assert.equal(result.coverage, 50);
  assert.equal(result.dimensions.sourceQuality, null);
  input.sources[0].excerpt = '';
  assert.equal(analyzeTrust(input, now).score, null);
});

test('contradicting evidence flags the claim and reduces the rubric score to its reference result', () => {
  const input = fixture(); input.claims[0].assessments[0].relation = 'contradicts';
  const result = analyzeTrust(input, now);
  assert.equal(result.rawIndex, 65);
  assert.equal(result.penalty, 15);
  assert.equal(result.score, 50);
  assert.equal(result.counts.unsupportedClaims, 1);
});

test('unknown citations, unsafe URLs and future dates never gain verification', () => {
  const input = fixture(); input.claims[0].citations.push('unknown');
  input.sources[0].url = 'javascript:alert(1)';
  input.sources[0].publishedAt = '2027-01-01T00:00:00.000Z';
  const result = analyzeTrust(input, now);
  assert.ok(result.findings.some(row => row.code === 'unknown_citation'));
  assert.equal(result.sources[0].url, null);
  assert.equal(result.dimensions.evidenceFreshness, null);
});

test('duplicate evidence cannot multiply consensus and contradictory duplicate votes are excluded', () => {
  const input = fixture();
  input.sources.push({ ...input.sources[0], id: 's2' });
  input.claims[0].citations.push('s2');
  input.claims[0].assessments.push({ sourceId: 's2', relation: 'contradicts' });
  const result = analyzeTrust(input, now);
  assert.equal(result.counts.distinctCitedSources, 1);
  assert.equal(result.dimensions.consensus, null);
  assert.ok(result.findings.some(row => row.code === 'duplicate_assessment_conflict'));
  input.claims[0].assessments.reverse();
  assert.equal(analyzeTrust(input, now).dimensions.consensus, null);
});

test('source lineage cycles and claims absent from the answer are rejected', () => {
  const input = fixture(); input.sources[0].derivedFrom = ['s1'];
  assert.equal(trustInputSchema.safeParse(input).success, false);
  input.sources[0].derivedFrom = []; input.claims[0].text = 'Unrelated claim.';
  assert.equal(trustInputSchema.safeParse(input).success, false);
});

test('source-removal scenarios are deterministic and expose coverage changes', () => {
  const input = fixture();
  const result = sourceRemovalScenarios(input, now)[0];
  assert.equal(result.score, null);
  assert.equal(result.unsupportedClaims, 1);
  assert.ok(result.caveat);
});

test('recorded reference outcomes produce real metrics separately from the evidence index', () => {
  const input = fixture();
  input.referenceOutcomes = [{ claimId: 'c1', confidence: 0.75, outcome: 1 }];
  const result = analyzeTrust(input, now);
  assert.equal(result.referenceMetrics?.accuracy, 1);
  assert.equal(result.referenceMetrics?.brierScore, 0.0625);
  assert.equal(result.referenceOutcomeStatus, 'caller_supplied_unverified');
  assert.equal(result.score, 100);
});

test('review corrections retain history while latest reviewer decision controls their vote', () => {
  const input = fixture();
  input.reviews.push({ ...input.reviews[0], id: 'r2', decision: 'disagree', recordedAt: '2026-11-30T00:00:01.000Z' });
  const result = analyzeTrust(input, now);
  assert.equal(result.counts.reviews, 2);
  assert.equal(result.dimensions.validationHistory, 0);
});

test('trust analysis API validates body size and schema through its normal entry point', async () => {
  assert.equal((await analyzeRoute(request(fixture()))).status, 200);
  assert.equal((await analyzeRoute(request({}))).status, 400);
  assert.equal((await analyzeRoute(request({ text: 'a'.repeat(65537) }))).status, 413);
});

test('specialist receipts cannot be replayed against changed packets or tampered before synthesis', async () => {
  const packet = fixture();
  const provider: ModelProvider = {
    async interpret(_instructions, _data, schema) {
      return schema.parse({
        summary: 'Supplied excerpt supports the claim.',
        claims: [{ claimId: 'c1', status: 'supported', sourceIds: ['s1'], rationale: 'Completion event in excerpt.' }],
        agreements: [], disagreements: [], uncertainty: ['No independent source check.'], assumptions: [], whatWouldChange: [],
      });
    },
  };
  const roles = ['evidence', 'verification', 'counterargument', 'bias'] as const;
  const config = { provider: 'anthropic' as const, model: 'test-model', secret: 'unit-test-secret' };
  const receipts = [];
  for (const role of roles) receipts.push(await adjudicate({ packet, role, previous: [] }, provider, config, new AbortController().signal));
  assert.equal(validPriorReceipts(receipts, packetHash(packet), config.secret), true);
  assert.equal(validPriorReceipts(receipts.slice(1), packetHash(packet), config.secret), false);
  packet.question = 'Changed input';
  assert.equal(validPriorReceipts(receipts, packetHash(packet), config.secret), false);
  receipts[0].result.summary = 'Tampered';
  assert.equal(validPriorReceipts(receipts, receipts[0].packetHash, config.secret), false);
});

test('agent-generated source IDs are validated against supplied excerpts', async () => {
  const provider: ModelProvider = {
    async interpret(_instructions, _data, schema) {
      return schema.parse({ summary: 'Bad reference',
        claims: [{ claimId: 'c1', status: 'supported', sourceIds: ['invented'], rationale: 'Invalid' }],
        agreements: [], disagreements: [], uncertainty: [], assumptions: [], whatWouldChange: [] });
    },
  };
  await assert.rejects(() => adjudicate({ packet: fixture(), role: 'evidence', previous: [] }, provider,
    { provider: 'anthropic', model: 'test-model', secret: 'test' }, new AbortController().signal), /Invalid agent citation/);
});

test('live adjudication blocks unconfigured or unauthenticated execution', async () => {
  const prior = process.env.EVALUATION_API_TOKEN;
  const environment = process.env.VERCEL_ENV;
  const enabled = process.env.AGENT_ENABLED;
  try {
    delete process.env.EVALUATION_API_TOKEN;
    assert.equal((await adjudicateRoute(request({}))).status, 503);
    process.env.EVALUATION_API_TOKEN = 'fixture-token';
    process.env.VERCEL_ENV = 'production'; process.env.AGENT_ENABLED = 'true';
    assert.equal((await adjudicateRoute(request({}))).status, 401);
  } finally {
    for (const [key, value] of [['EVALUATION_API_TOKEN', prior], ['VERCEL_ENV', environment], ['AGENT_ENABLED', enabled]]) {
      if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
    }
  }
});
