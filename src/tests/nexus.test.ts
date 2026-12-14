import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASELINE, financialAnalysis } from '../financial/calculations.js';
import { DEFAULT_POLICY, assessPolicy } from '../governance/policy.js';
import { DEFAULT_TRUST_WEIGHTS, trustScore } from '../trust/trust-score.js';
import type { TrustEvidence, Metric } from '../trust/trust-types.js';
import { reliability } from '../trust/reliability.js';
import { runBenchmarks, addConsistency } from '../nexus/benchmarks.js';
import { runFinancialOperation } from '../nexus/financial-tools.js';
import { estimateMaximumCost, reserveDailyBudget } from '../nexus/budget.js';
import { POST } from '../../api/nexus/explain.js';
import { POST as mcp } from '../../api/nexus/mcp.js';
import cases from '../../datasets/benchmark-cases.json' with { type: 'json' };
const evidence = () => Object.fromEntries(Object.keys(DEFAULT_TRUST_WEIGHTS).map(k => [k, { score: 100, samples: 10, source: 'explicit synthetic fixture' }])) as TrustEvidence;
const agent = { id: 'external', origin: 'https://synthetic.example', personalData: false, retention: false, transactions: false, costGBP: 0, durationMs: 100, trustScore: 100, accuracy: 100, sufficient: true };
test('baseline financial scenario asserts all five exact amounts with pence precision', () => {
  const result = financialAnalysis(BASELINE);
  assert.equal(result.cashBeforePurchase, 38000); assert.equal(result.cashAfterPurchase, 13000); assert.equal(result.minimumCashReserve, 15000); assert.equal(result.shortfall, 2000); assert.equal(result.maximumAffordablePurchase, 23000);
  assert.equal(financialAnalysis({ ...BASELINE, equipmentPurchase: 23000 }).affordable, true);
  assert.equal(financialAnalysis({ ...BASELINE, expectedReceipts: 0 }).shortfall, 34000);
  assert.throws(() => financialAnalysis({ ...BASELINE, payroll: .001 }));
});
test('weighted score is reproducible with contribution breakdown and validated weights', () => {
  const e = evidence(); assert.equal(trustScore(e).score, 100); assert.equal(trustScore(e).classification, 'High confidence');
  e.accuracy.score = 80; assert.equal(trustScore(e).score, 95); assert.equal(trustScore(e).breakdown[0].contribution, 20);
  assert.throws(() => trustScore(e, { ...DEFAULT_TRUST_WEIGHTS, accuracy: -.1 }));
  assert.throws(() => trustScore(e, { ...DEFAULT_TRUST_WEIGHTS, accuracy: .3 }));
  e.calibration.score = 101; assert.throws(() => trustScore(e));
});
test('missing evidence and insufficient samples stay unrated', () => {
  const e = evidence(); e.evidence.score = null; assert.equal(trustScore(e).classification, 'Unrated'); assert.equal(trustScore(e).score, 85);
  for (const k of Object.keys(e) as Metric[]) e[k] = { score: null, samples: 0, source: 'missing' };
  assert.equal(trustScore(e).score, null); e.accuracy = { score: 100, samples: 1, source: 'small sample' }; assert.equal(trustScore(e).sufficient, false);
});
test('mandatory restrictions override high trust; alternative is allowed; missing claims need review', () => {
  assert.equal(assessPolicy({ ...agent, retention: true }, DEFAULT_POLICY, true).decision, 'deny');
  assert.equal(assessPolicy(agent, DEFAULT_POLICY, true).decision, 'allow');
  assert.equal(assessPolicy({ ...agent, personalData: null }, DEFAULT_POLICY, true).decision, 'review');
  assert.equal(assessPolicy(agent, DEFAULT_POLICY, false).decision, 'review');
  assert.equal(assessPolicy({ ...agent, costGBP: 1 }, DEFAULT_POLICY, true).decision, 'deny');
  assert.equal(assessPolicy(agent, { ...DEFAULT_POLICY, approvedOrigins: ['https://another.example'] }, true).decision, 'deny');
});
test('reliability reports sample size, median, p95 and Wilson confidence interval', () => {
  const result = reliability([{ success: true, latencyMs: 10 }, { success: false, latencyMs: 20 }]); assert.equal(result.medianLatencyMs, 15); assert.equal(result.p95LatencyMs, 20); assert.equal(result.completionRate, .5); assert.ok(result.wilson95[0] < .5 && result.wilson95[1] > .5);
});
test('all fifty documented synthetic cases execute; partial categories retain missing evidence', async () => {
  assert.equal(cases.length, 50);
  const result = await runBenchmarks(cases, async i => runFinancialOperation(i as Record<string, unknown>));
  assert.equal(result.results.filter(r => r.passed).length, 50);
  assert.equal(result.trust.classification, 'Unrated');
  addConsistency(result, Array(5).fill({ same: true })); assert.equal(result.trust.score, 100);
  const partial = await runBenchmarks(cases.filter(c => c.category === 'financial'), async i => runFinancialOperation(i as Record<string, unknown>)); assert.equal(partial.trust.classification, 'Unrated');
});
test('cost limits reject over-budget and missing durable controls', async () => {
  assert.equal(estimateMaximumCost(1000, 1, 2, .10), .006);
  assert.throws(() => estimateMaximumCost(1000, 100, 100, .10)); assert.throws(() => estimateMaximumCost(1, 0, 1, .10));
  if (!process.env.BUDGET_REDIS_REST_URL) await assert.rejects(reserveDailyBudget(.01, new AbortController().signal));
});
test('explanation demo works without credentials; paid paths require server authentication', async () => {
  const request = (mode: string) => new Request('http://localhost/api/nexus/explain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, result: { cashAfterPurchase: 13000, shortfall: 2000 } }) });
  const response = await POST(request('demo')); assert.equal(response.status, 200); assert.match((await response.json()).explanation, /2000.00/);
  assert.equal((await POST(request('claude'))).status, 401);
});
test('read-only MCP initialises, lists tools and returns the exact financial reference', async () => {
  const call = async (method: string, params = {}) => mcp(new Request('http://localhost/api/nexus/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }));
  assert.equal((await (await call('initialize')).json()).result.protocolVersion, '2025-06-18');
  assert.equal((await (await call('tools/list')).json()).result.tools[0].annotations.readOnlyHint, true);
  const response = await (await call('tools/call', { name: 'financial_reference', arguments: { request: JSON.stringify({ scenario: BASELINE }) } })).json();
  assert.equal(JSON.parse(response.result.content[0].text).output.shortfall, 2000);
  assert.equal((await (await call('tools/call', { name: 'transfer_money' })).json()).error.code, -32602);
});
