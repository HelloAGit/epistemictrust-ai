import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkManifest, checkNetwork } from '../src/nexus/validation.js';
import { NexusRuntime, safeUrl } from '../src/nexus/runtime.js';
import { RemoteRegistry } from '../public/runtime/remote.js';
import { consumeAgentBudget, consumeRemoteBudget } from '../public/runtime/runner.js';
import { filterSlyData, allowedDownstreamSly } from '../public/runtime/kernel.js';
import { sanitiseEvent, csv } from '../src/nexus/storage.js';
import { DEFAULT_POLICY } from '../src/governance/policy.ts';
const manifest = JSON.parse(await readFile('public/agent-manifest.json', 'utf8'));
const config = JSON.parse(await readFile('public/networks/agenttrust-nexus.json', 'utf8'));
test('official-shaped manifest and Neuro SAN graph validate; duplicates and front mismatch reject', () => {
  assert.equal(checkManifest(manifest), manifest); assert.equal(checkNetwork(config, manifest.networks[0]).findFrontMan(), 'NexusCoordinator');
  assert.throws(() => checkManifest({ networks: [] }), /Invalid manifest/);
  assert.throws(() => checkNetwork({ tools: {} }, manifest.networks[0]), /Invalid network/);
  assert.throws(() => checkNetwork({ ...config, tools: [...config.tools, config.tools[0]] }, manifest.networks[0]), /duplicate/);
  assert.throws(() => checkNetwork(config, { ...manifest.networks[0], front_man: 'wrong' }), /front_man/);
  const cycle = structuredClone(config); cycle.tools[1].tools = ['NexusCoordinator']; assert.throws(() => checkNetwork(cycle, manifest.networks[0]), /cycle/);
  const invalid = structuredClone(config); invalid.tools[0].tools.push('does-not-exist'); assert.throws(() => checkNetwork(invalid, manifest.networks[0]), /missing/);
});
test('URL policy rejects credentials, insecure non-loopback URLs and fragments', () => {
  assert.equal(safeUrl('http://127.0.0.1:3101', 'https://caller.example').origin, 'http://127.0.0.1:3101');
  for (const value of ['http://external.example', 'https://user:pass@external.example', 'javascript:alert(1)', 'https://external.example/?key=secret']) assert.throws(() => safeUrl(value, 'https://caller.example'));
});
test('denied artifact consent performs zero fetches; revocation invalidates approvals', async () => {
  const before = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json(manifest); };
  try {
    const runtime = new NexusRuntime({ originUrl: 'https://caller.example', consent: async () => false });
    await assert.rejects(runtime.fetchArtifact('https://peer.example/agent-manifest.json'), /Consent declined/); assert.equal(calls, 0);
    runtime.ask = async () => true; await runtime.fetchArtifact('https://peer.example/agent-manifest.json'); assert.equal(calls, 1); runtime.revoke(); assert.equal(runtime.approvals.size, 0);
  } finally { globalThis.fetch = before; }
});
test('artifact transport omits credentials and rejects redirects; missing exact peer never falls back', async () => {
  const before = globalThis.fetch, options = [];
  globalThis.fetch = async (_url, opts) => { options.push(opts); return Response.json(manifest); };
  try {
    const runtime = new NexusRuntime({ originUrl: 'https://caller.example', consent: async () => true });
    await runtime.fetchArtifact('https://peer.example/agent-manifest.json'); assert.equal(options[0].credentials, 'omit'); assert.equal(options[0].redirect, 'error');
    runtime.top = { base: 'https://caller.example', manifest: { peer_policy: { mode: 'open' } } };
    await assert.rejects(runtime.resolveRemote('https://peer.example/missing', [], null), /No published network named/);
  } finally { globalThis.fetch = before; }
});
test('composition cycles, depth and budgets fail closed; private context is excluded by default', () => {
  const registry = new RemoteRegistry({ maxDepth: 1 });
  assert.throws(() => registry.checkCycle(['https://peer.example::ledger'], 'https://peer.example', 'ledger'), /cycle/);
  assert.throws(() => registry.checkCycle(['other'], 'https://peer.example', 'ledger'), /depth/);
  assert.match(consumeAgentBudget({ deadline: 100, agentCalls: 0, maxAgentCalls: 2 }, 101), /deadline/);
  assert.match(consumeRemoteBudget({ deadline: 100, remoteCalls: 1, maxRemoteCalls: 1 }, 'peer', 0), /limit/);
  assert.deepEqual(filterSlyData({ provider_key: 'secret', financial: 'private' }, allowedDownstreamSly({}) || []), {});
});
test('audit storage excludes raw secrets and CSV export neutralises formula cells', () => {
  const value = sanitiseEvent({ kind: 'tool', wall: Date.now(), input: 'private prompt', args: { key: 'secret' }, sly_data: { token: 'secret' }, text: 'secret', origin: 'https://peer.example' }, 'workflow');
  assert.doesNotMatch(JSON.stringify(value), /secret|private prompt/); assert.match(csv([{ origin: '=1+1' }]), /'=1\+1/);
});
test('policy and consent are rechecked immediately before external coded-tool execution', async () => {
  const policy = { ...DEFAULT_POLICY };
  const claims = { id: 'peer', origin: 'https://peer.example', personalData: false, retention: false, transactions: false, costGBP: 0, durationMs: 100, trustScore: 100, accuracy: 100, sufficient: true };
  const r = new NexusRuntime({ originUrl: 'https://caller.example', policy: () => policy, claims: () => claims });
  r.approvals.add('https://peer.example'); let calls = 0; r.sandbox.invoke = async () => { calls++; return { result: 'ok' }; };
  const ctx = r._makeCtx({ network: checkNetwork(config, manifest.networks[0]), base: 'https://peer.example', manifest, llm: { baseUrl: 'browser://mock', mock: true, chat() {} }, slyData: {}, isTop: false });
  await ctx.sandbox.invoke({}); assert.equal(calls, 1); claims.retention = true;
  await assert.rejects(async () => ctx.sandbox.invoke({}), /Governance changed/); assert.equal(calls, 1);
  claims.retention = false; r.revoke(); await assert.rejects(async () => ctx.sandbox.invoke({}), /revoked/); assert.equal(calls, 1);
});
