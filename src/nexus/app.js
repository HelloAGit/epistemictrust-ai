import { NexusRuntime, safeUrl } from './runtime.js';
import { checkManifest, checkNetwork } from './validation.js';
import { BASELINE, financialAnalysis, forecastVariants } from '../financial/calculations.ts';
import { DEFAULT_POLICY, assessPolicy, validatePolicy } from '../governance/policy.ts';
import { runBenchmarks, addConsistency } from './benchmarks.ts';
import { readState, writeState, sanitiseEvent, csv } from './storage.js';
const $ = id => document.getElementById(id), esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = x => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(x);
let state = { agents: [], policy: { ...DEFAULT_POLICY }, events: [], evaluations: [], workflows: [], scenario: { ...BASELINE }, mode: 'demo' };
let page = 'Overview', busy = false, workflowId = null, controller = new AbortController(), selected = null, report = null, replay = null;
let persistQueue = Promise.resolve();
function persist() { const snapshot = structuredClone(state); persistQueue = persistQueue.then(() => writeState(snapshot)).catch(() => notice('Local storage failed. Export this session before leaving.')); return persistQueue; }
function notice(text) { $('notice').textContent = text; }
const consent = info => new Promise(resolve => {
  $('consent-origin').textContent = info.origin; $('consent-purpose').textContent = info.purpose; $('consent-disclosure').textContent = info.disclosure;
  const dialog = $('consent'); dialog.returnValue = 'deny'; dialog.onclose = () => resolve(dialog.returnValue === 'allow'); dialog.showModal();
});
const runtime = new NexusRuntime({ consent, record: e => {
  state.events.push(sanitiseEvent(e, workflowId)); state.events = state.events.slice(-2000);
  if (page === 'Audit Trail') renderAudit();
}, policy: () => state.policy, claims: url => { const a = state.agents.find(a => a.url === url); return a && claims(a); }, signal: controller.signal });
function resetSignal() { controller = new AbortController(); runtime.signal = controller.signal; }
function claims(a) { return { ...a.claims, id: a.id, origin: a.origin, trustScore: a.evaluation?.trust.score ?? null, accuracy: a.evaluation?.evidence.accuracy.score ?? null, sufficient: a.evaluation?.trust.sufficient ?? false }; }
function decision(a) { return assessPolicy(claims(a), state.policy, runtime.approvals.has(a.origin)); }
function status(a) { return a.unavailable ? 'unavailable' : decision(a).decision === 'deny' ? 'blocked' : decision(a).decision === 'review' ? 'restricted' : 'eligible'; }
const color = s => ({ eligible: 'green', blocked: 'red', restricted: 'amber', unavailable: 'grey', discovered: 'blue' }[s] ?? 'blue');
const badge = (text, c = '') => `<span class="badge ${c}">${esc(text)}</span>`;
const empty = text => `<div class="empty">${esc(text)}</div>`;
function download(name, type, value) { const link = document.createElement('a'), url = URL.createObjectURL(new Blob([value], { type })); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function jsonExport(name, data) { download(name, 'application/json', JSON.stringify(data, null, 2)); }
async function action(fn) {
  if (busy) return; busy = true; document.body.setAttribute('aria-busy', 'true'); notice('Working…');
  try { await fn(); await persist(); notice('Completed. Evidence is saved in this browser.'); } catch (e) { notice(e.message || 'Operation could not be completed.'); await persist(); }
  finally { busy = false; document.body.removeAttribute('aria-busy'); render(); }
}
async function discover(value) {
  resetSignal(); const u = safeUrl(value); let base = u.href.replace(/\/$/, ''), requested = null;
  if (u.pathname.endsWith('/agent-manifest.json')) base = new URL('./', u).href.replace(/\/$/, '');
  // User may supply the official exact network URL or a website base URL.
  let response = await runtime.fetchArtifact(`${base}/agent-manifest.json`);
  if (response.status === 404 && u.pathname !== '/') { requested = u.pathname.split('/').filter(Boolean).pop(); base = new URL('./', u).href.replace(/\/$/, ''); response = await runtime.fetchArtifact(`${base}/agent-manifest.json`); }
  if (!response.ok) throw new Error(`Manifest unavailable (HTTP ${response.status}).`);
  const manifest = checkManifest(await response.json());
  let metadata = null;
  const meta = await runtime.fetchArtifact(`${base}/trust-metadata.json`);
  if (meta.ok) metadata = await meta.json();
  let count = 0;
  for (const entry of manifest.networks.filter(e => !requested || e.name === requested)) {
    const definition = await runtime.fetchArtifact(new URL(entry.hocon, `${base}/`)); if (!definition.ok) throw new Error('Network definition unavailable.');
    const config = await definition.json(); checkNetwork(config, entry);
    const publisher = metadata?.profiles?.find(p => p.network === entry.name);
    const id = `${base}/${entry.name}`, existing = state.agents.find(a => a.id === id);
    const a = { id, url: id, name: entry.front_man, description: entry.description ?? '', origin: new URL(base).origin, base, networkName: entry.name, config, manifest, entry, capabilities: publisher?.capabilities ?? [], dataRequirements: publisher?.dataRequirements ?? [], requiredPermissions: publisher?.retention ? ['external-retention'] : [], publisherDeclared: true, identityVerified: false, synthetic: publisher?.synthetic ?? metadata?.synthetic ?? false, claims: { personalData: typeof publisher?.personalData === 'boolean' ? publisher.personalData : null, retention: typeof publisher?.retention === 'boolean' ? publisher.retention : null, transactions: typeof publisher?.transactions === 'boolean' ? publisher.transactions : null, costGBP: typeof publisher?.costGBP === 'number' ? publisher.costGBP : null, durationMs: typeof publisher?.durationMs === 'number' ? publisher.durationMs : null }, evaluation: existing?.evaluation ?? null, lastDiscoveredAt: new Date().toISOString(), unavailable: false };
    // Changed published definitions invalidate historical eligibility.
    if (existing && (JSON.stringify(existing.config) !== JSON.stringify(config) || existing.manifest.coded_tools?.integrity !== manifest.coded_tools?.integrity || JSON.stringify(existing.claims) !== JSON.stringify(a.claims))) a.evaluation = null;
    state.agents = [...state.agents.filter(x => x.id !== id), a]; count++;
  }
  if (!count) throw new Error('Requested exact network was not published.');
  runtime.trace.note('discovery', { origin: new URL(base).origin, status: 'ok' });
}
function render() {
  $('title').textContent = page; $('breadcrumb').textContent = page.toUpperCase(); document.querySelectorAll('nav button').forEach(b => { b.setAttribute('aria-label', b.dataset.page); b.classList.toggle('active', b.dataset.page === page); b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'); });
  ({ Overview: renderOverview, 'Agent Explorer': renderExplorer, 'Trust Lab': renderLab, Governance: renderGovernance, 'Financial Workspace': renderFinance, 'Audit Trail': renderAudit, Settings: renderSettings })[page]();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { page = b.dataset.page; render(); });
function renderOverview() {
  const scores = state.agents.map(a => a.evaluation?.trust.score).filter(v => v !== null && v !== undefined), latest = state.workflows.at(-1);
  $('content').innerHTML = `<div class="grid">${[['Discovered agents', state.agents.length, 'Across independent websites'], ['Eligible agents', state.agents.filter(a => status(a) === 'eligible').length, 'Consent and policy approved'], ['Restricted / blocked', state.agents.filter(a => ['restricted', 'blocked'].includes(status(a))).length, 'Evidence or policy constraints'], ['Average observed trust', scores.length ? (scores.reduce((s, n) => s + n, 0) / scores.length).toFixed(1) : '—', 'Synthetic benchmark evidence only']].map(([label, value, hint]) => `<div class="card"><div class="stat-label">${label}</div><div class="stat">${value}</div><div class="hint">${hint}</div></div>`).join('')}</div><div class="grid two"><div class="card"><div class="split-title"><h2>Agent network</h2>${badge('Actual discovery & execution events', 'blue')}</div><div class="graph"><div class="node">◈ Nexus<small>Caller browser</small></div>${state.agents.map(a => `<button class="node ${color(status(a))}" data-agent="${esc(a.id)}">${esc(a.name)}<small>${esc(status(a))}</small></button>`).join('') || empty('Discover a website to build your network.')}</div><p class="hint">Blue: discovered · Green: approved · Amber: review · Red: blocked · Grey: unavailable</p></div><div class="card"><h2>Execution health</h2><table><tbody>${[['Successful workflows', state.workflows.filter(w => w.outcome === 'success').length], ['Policy exclusions', state.events.filter(e => e.kind === 'governance' && e.decision !== 'allow').length], ['Latest workflow latency', latest ? `${latest.latencyMs.toFixed(0)} ms` : 'No executions'], ['Estimated inference cost', '£0.00 · deterministic demo']].map(r => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td></tr>`).join('')}</tbody></table><div class="actions"><button id="start">Open financial workspace ↗</button></div></div></div><div class="card"><h2>Recent activity</h2>${eventsHtml(state.events.slice(-8).reverse())}</div>`;
  $('start').onclick = () => { page = 'Financial Workspace'; render(); }; bindAgents();
}
function bindAgents() { document.querySelectorAll('[data-agent]').forEach(b => b.onclick = () => { selected = b.dataset.agent; page = 'Agent Explorer'; render(); }); }
function agentDetails(a) { const d = decision(a); return `<div class="card"><h2>${esc(a.name)}</h2><p>${esc(a.description)}</p><p class="origin">${esc(a.url)}</p><p>${badge('Publisher declarations', 'blue')} ${badge('Identity / provenance unverified', 'amber')} ${badge(a.synthetic ? 'Synthetic demonstration' : 'Data origin unverified', 'amber')}</p><p>Capabilities: ${esc(a.capabilities.join(', ') || 'Not declared')}</p><p>Data requirements: ${esc(a.dataRequirements.join(', ') || 'Missing')}</p><p>Policy: ${esc(d.decision)} · ${esc(d.reasons.join(' ') || 'All configured rules satisfied.')}</p><p>Last evaluation: ${esc(a.evaluation?.timestamp ?? 'None')}</p>${a.evaluation ? `<h3>${esc(a.evaluation.trust.classification)} · ${a.evaluation.trust.score ?? 'Unrated'}/100</h3><p>Evidence coverage ${(a.evaluation.trust.evidenceCoverage * 100).toFixed(0)}%. Public synthetic tasks only.</p><table><thead><tr><th>Metric</th><th>Score / n</th><th>Contribution</th></tr></thead><tbody>${a.evaluation.trust.breakdown.map(b => `<tr><td>${esc(b.metric)}</td><td>${b.score ?? 'Missing'} / ${b.samples}</td><td>${b.contribution.toFixed(2)}</td></tr>`).join('')}</tbody></table>` : '<p>Unrated: run the synthetic benchmark laboratory to collect observations.</p>'}</div>`; }
function renderExplorer() {
  $('content').innerHTML = `<div class="card"><h2>Discover an agentic website</h2><p class="muted">Load public artifacts after informed consent. The network runs here, in your browser.</p><form id="discover"><label for="site">Website base URL or exact network URL</label><div class="actions"><input id="site" type="url" required placeholder="http://127.0.0.1:3101" style="flex:1;min-width:180px"><button>Discover website</button></div></form><div class="actions">${['accounting', 'invoices', 'cashflow'].map((s, i) => `<button class="secondary" data-local="http://127.0.0.1:${3101 + i}">Local ${s}</button>`).join('')}</div><p class="hint">Local shortcuts require npm run dev:nexus. Configure preview origins in Settings for hosted testing.</p></div><div class="card"><div class="form-grid"><div><label for="search">Search agents or capabilities</label><input id="search" placeholder="Search…"></div><div><label for="eligibility">Eligibility / confidence</label><select id="eligibility"><option value="">All agents</option>eligible</option><option>restricted</option><option>blocked</option><option>unavailable</option><option>High confidence</option><option>Moderate confidence</option><option>Limited confidence</option><option>Low confidence</option><option>Unrated</option></select></div></div><div class="table-wrap" id="agents-table"></div><div class="actions"><button id="compare" class="secondary">Compare selected agents</button></div><div id="comparison"></div></div><div id="details">${selected && state.agents.find(a => a.id === selected) ? agentDetails(state.agents.find(a => a.id === selected)) : ''}</div>`;
  const table = () => { const term = $('search').value.toLowerCase(), filter = $('eligibility').value; const list = state.agents.filter(a => JSON.stringify([a.name, a.capabilities]).toLowerCase().includes(term) && (!filter || status(a) === filter || (a.evaluation?.trust.classification ?? 'Unrated') === filter)); $('agents-table').innerHTML = list.length ? `<table><thead><tr><th>Select</th><th>Agent / origin</th><th>Capabilities</th><th>Trust</th><th>Eligibility</th><th>Actions</th></tr></thead><tbody>${list.map(a => `<tr><td><input type="checkbox" class="compare-agent" aria-label="Compare ${esc(a.name)}" value="${esc(a.id)}"></td><td><button class="secondary" data-agent="${esc(a.id)}">${esc(a.name)}</button><small>${esc(a.origin)}</small></td><td>${esc(a.capabilities.join(', ') || 'Unknown')}</td><td>${a.evaluation?.trust.score ?? 'Unrated'}<small>${esc(a.evaluation?.trust.classification ?? 'Missing evidence')}</small></td><td>${badge(status(a), color(status(a)))}</td><td><button class="secondary refresh" data-id="${esc(a.id)}">Refresh</button></td></tr>`).join('')}</tbody></table>` : empty('No matching agents. Add an independently hosted website.'); bindAgents(); document.querySelectorAll('.refresh').forEach(b => b.onclick = () => action(async () => { const a = state.agents.find(a => a.id === b.dataset.id); try { await discover(a.base); } catch (e) { a.unavailable = true; throw e; } })); };
  table(); $('search').oninput = table; $('eligibility').onchange = table;
  $('discover').onsubmit = e => { e.preventDefault(); action(() => discover($('site').value)); };
  document.querySelectorAll('[data-local]').forEach(b => b.onclick = () => { $('site').value = b.dataset.local; $('site').focus(); });
  $('compare').onclick = () => { const ids = [...document.querySelectorAll('.compare-agent:checked')].map(e => e.value); $('comparison').innerHTML = ids.length >= 2 ? `<div class="grid two">${state.agents.filter(a => ids.includes(a.id)).map(agentDetails).join('')}</div>` : '<p>Select at least two agents to compare.</p>'; };
}
async function evaluateAgent(a, category) {
  if (!a.synthetic) throw new Error('Automatic benchmarks are limited to explicitly labelled synthetic demonstration agents. Paid or unknown agents require a separate reviewed integration.');
  if (!await runtime.approve(a.origin, 'Fetch and execute synthetic benchmark tool code in the isolated browser worker')) throw new Error('Benchmark consent declined.');
  // This is an explicit synthetic evaluation exception, not permission to join a business workflow.
  const tool = a.config.tools.find(t => t.class); if (!tool) throw new Error('No compatible deterministic benchmark tool.');
  const inputCases = await (await fetch('/datasets/benchmark-cases.json')).json();
  const cases = inputCases.filter(c => !category || c.category === category);
  const invoke = async input => { controller.signal.throwIfAborted(); const r = await runtime.sandbox.invoke({ bundleUrl: new URL(a.manifest.coded_tools.bundle, `${a.base}/`).href, integrity: a.manifest.coded_tools.integrity, className: tool.class, args: { request: JSON.stringify(input) }, permittedSly: {}, origin: a.origin }); return r.result.output; };
  const evaluation = await runBenchmarks(cases, invoke, controller.signal);
  const repeated = []; for (let i = 0; i < 5; i++) repeated.push(await invoke({ operation: 'forecast' }));
  addConsistency(evaluation, repeated); a.evaluation = evaluation; state.evaluations.push({ ...evaluation, agentId: a.id }); state.evaluations = state.evaluations.slice(-40);
  runtime.trace.note('evaluation', { agent: a.name, origin: a.origin, status: 'ok' });
}
function renderLab() {
  $('content').innerHTML = `<div class="card"><h2>Reproducible synthetic benchmarks</h2><p class="muted">50 public cases: 10 financial, 10 invoices, 10 forecasts, and 5 each for invalid information, policy, evidence and unsupported capabilities. Five extra repeats measure consistency.</p><p class="hint">These observations evaluate bundled deterministic tools. They do not evaluate an LLM or verify publisher identity. Interoperability cases test unsupported capabilities; full network conformance has separate tests.</p><div class="form-grid"><div><label for="lab-agent">Agent</label><select id="lab-agent">${state.agents.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></div><div><label for="category">Category</label><select id="category"><option value="">All 50 cases</option>${['financial', 'invoice', 'forecast', 'missing', 'policy', 'evidence', 'interop'].map(c => `<option>${c}</option>`).join('')}</select></div></div><div class="actions"><button id="benchmark" ${state.agents.length ? '' : 'disabled'}>Run selected benchmarks</button><button id="benchmark-all" class="secondary" ${state.agents.length ? '' : 'disabled'}>Evaluate all synthetic agents</button><button id="cancel-lab" class="secondary">Cancel pending work</button><button id="export-bench" class="secondary">Export evaluations</button></div><p>Unselected categories remain missing evidence. A partial suite cannot produce a high-confidence classification.</p><label for="case-id">Run one benchmark case (e.g. financial-1)</label><input id="case-id" placeholder="Case ID"><button id="single" class="secondary">Run individual case</button></div><div class="card"><h2>Evaluation history</h2>${state.evaluations.length ? state.evaluations.slice(-8).reverse().map(e => `<details><summary>${esc(state.agents.find(a => a.id === e.agentId)?.name ?? e.agentId)} · ${e.results.filter(r => r.passed).length}/${e.results.length} passed · ${e.trust.score ?? 'Unrated'} · ${esc(e.timestamp)}</summary><p>${esc(e.trust.classification)} · Brier ${e.calibration?.brierScore.toFixed(3) ?? '—'} · ECE ${e.calibration?.expectedCalibrationError.toFixed(3) ?? '—'} · p95 ${e.reliability?.p95LatencyMs.toFixed(1) ?? '—'} ms</p><pre>${esc(JSON.stringify(e.results, null, 2))}</pre></details>`).join('') : empty('No evaluations yet. Discover a local synthetic agent first.')}</div>`;
  $('benchmark').onclick = () => action(async () => { resetSignal(); await evaluateAgent(state.agents.find(a => a.id === $('lab-agent').value), $('category').value); });
  $('benchmark-all').onclick = () => action(async () => { resetSignal(); for (const a of state.agents) await evaluateAgent(a, ''); });
  $('cancel-lab').onclick = cancel; $('export-bench').onclick = () => jsonExport('nexus-benchmarks.json', state.evaluations);
  $('single').onclick = () => action(async () => { resetSignal(); const a = state.agents.find(a => a.id === $('lab-agent').value); if (!a?.synthetic) throw new Error('Select a synthetic agent.'); const cases = await (await fetch('/datasets/benchmark-cases.json')).json(), c = cases.find(c => c.id === $('case-id').value); if (!c) throw new Error('Unknown benchmark case.'); if (!await runtime.approve(a.origin, 'Run one synthetic benchmark')) throw new Error('Consent declined.'); const tool = a.config.tools.find(t => t.class); const result = await runBenchmarks([c], async input => (await runtime.sandbox.invoke({ bundleUrl: new URL(a.manifest.coded_tools.bundle, `${a.base}/`).href, integrity: a.manifest.coded_tools.integrity, className: tool.class, args: { request: JSON.stringify(input) }, permittedSly: {}, origin: a.origin })).result.output, controller.signal); state.evaluations.push({ ...result, agentId: a.id }); });
}
function renderGovernance() {
  const p = state.policy;
  $('content').innerHTML = `<div class="grid two"><div class="card"><h2>Organisational policy</h2><p class="muted">Mandatory restrictions apply at execution. A high score cannot override a prohibited permission.</p><form id="policy"><div class="form-grid">${[['minimumTrustScore', 'Minimum trust score'], ['minimumAccuracy', 'Minimum accuracy (%)'], ['maximumCostGBP', 'Maximum task cost (£)'], ['maximumDurationMs', 'Maximum duration (ms)']].map(([key, label]) => `<div><label for="p-${key}">${label}</label><input id="p-${key}" type="number" step="any" min="0" value="${p[key]}"></div>`).join('')}</div>${[['allowPersonalData', 'Allow personal data'], ['allowExternalRetention', 'Allow external retention'], ['allowFinancialTransactions', 'Allow financial transactions'], ['requireExternalConsent', 'Require external consent (transport always requires consent)']].map(([key, label]) => `<label class="check"><input id="p-${key}" type="checkbox" ${p[key] ? 'checked' : ''}>${label}</label>`).join('')}<label for="origins">Approved origins (one per line; blank permits reviewed origins)</label><textarea id="origins">${esc(p.approvedOrigins.join('\n'))}</textarea><div class="actions"><button>Save and reassess</button></div></form></div><div class="card"><h2>Current eligibility</h2>${state.agents.map(a => { const d = decision(a); return `<div class="event"><b>${esc(a.name)}</b> ${badge(d.decision, color(status(a)))}<p>${esc(d.reasons.join(' ') || 'All rules satisfied.')}</p></div>`; }).join('') || empty('No discovered agents.')}<p class="hint">Published data requirements remain unverified claims. Synthetic execution has no retention or transactions; ExternalForecastAgent declares retention to demonstrate a governance conflict.</p></div></div>`;
  $('policy').onsubmit = e => { e.preventDefault(); try { const next = { ...p }; for (const k of Object.keys(p)) { const input = $(`p-${k}`); if (input) next[k] = input.type === 'checkbox' ? input.checked : Number(input.value); } next.approvedOrigins = $('origins').value.split('\n').map(s => s.trim()).filter(Boolean); validatePolicy(next); state.policy = next; runtime.trace.note('policy_changed', { status: 'ok' }); persist(); notice('Policy saved; every agent has been reassessed.'); render(); } catch (e) { notice(e.message); } };
}
function cancel() { controller.abort(new Error('Cancelled by user.')); runtime.cancel(); notice('Cancelled. Pending work will stop at the next boundary; approvals were revoked.'); }
async function runWorkflow() {
  resetSignal(); workflowId = crypto.randomUUID(); report = null; const start = performance.now();
  const exclusions = [], chosen = [];
  try {
    for (const capability of ['financial-statements', 'accounts-receivable', 'cashflow-forecast']) {
      const candidates = state.agents.filter(a => a.capabilities.includes(capability)); let selectedAgent;
      // Deterministic score order with a stable ID tiebreak; restrictions always take precedence.
      candidates.sort((a, b) => (b.evaluation?.trust.score ?? -1) - (a.evaluation?.trust.score ?? -1) || a.id.localeCompare(b.id));
      for (const a of candidates) {
        let d = decision(a);
        if (d.decision !== 'deny' && a.evaluation?.trust.sufficient) { await runtime.approve(a.origin, `Execute ${a.name} with synthetic financial assumptions`); d = decision(a); }
        runtime.trace.note('governance', { agent: a.name, origin: a.origin, decision: d.decision, reasons: d.reasons });
        if (d.decision === 'allow' && !a.unavailable) selectedAgent ??= a;
        else exclusions.push({ agent: a.name, decision: d });
      }
      if (!selectedAgent) throw new Error(`No evaluated, policy-eligible agent for ${capability}. Discover and benchmark the local sites first.`);
      chosen.push(selectedAgent);
    }
    await runtime.loadTop();
    // Bind approved peer URLs into the already published coordinator graph in caller memory only.
    runtime.top.network.getAgentSpec('FinancialCoordinator').tools = [...chosen.map(a => a.url), { url: new URL('/api/nexus/mcp', runtime.originUrl).href, tools: ['financial_reference'] }];
    runtime.resetHistory();
    const previous = runtime.trace.events.length;
    const timer = setTimeout(() => controller.abort(new Error('Workflow deadline reached.')), state.policy.maximumDurationMs);
    let result;
    try { result = await runtime.run(JSON.stringify({ operation: 'forecast', scenario: state.scenario }), { slyData: {} }); } finally { clearTimeout(timer); }
    controller.signal.throwIfAborted();
    const events = runtime.trace.events.slice(previous), failures = events.filter(e => e.status === 'error' || e.kind === 'composition_limit');
    if (failures.length) throw new Error('A delegated agent failed or exceeded its budget. No complete financial recommendation was produced.');
    const contributions = events.filter(e => e.kind === 'tool_call' && e.phase === 'end' && e.result?.output).map(e => e.result).filter(r => chosen.some(a => a.name === r.agent));
    if (new Set(contributions.map(c => c.agent)).size !== chosen.length) throw new Error('Missing external agent results. The workflow is incomplete.');
    const forecast = contributions.find(c => c.agent === chosen.find(a => a.capabilities.includes('cashflow-forecast')).name)?.output;
    if (JSON.stringify(forecast) !== JSON.stringify(financialAnalysis(state.scenario))) throw new Error('External forecast disagrees with deterministic verification.');
    report = { id: workflowId, timestamp: new Date().toISOString(), synthetic: true, mode: 'deterministic fallback', assumptions: state.scenario, financialResult: forecast, contributions, exclusions, decisions: chosen.map(a => ({ agent: a.name, trust: a.evaluation.trust, policy: decision(a) })), explanation: `Cash after the proposed purchase is ${money(forecast.cashAfterPurchase)} against a ${money(forecast.minimumCashReserve)} reserve. ${forecast.affordable ? 'The assumptions support the purchase.' : `The reserve is short by ${money(forecast.shortfall)}; the maximum affordable purchase is ${money(forecast.maximumAffordablePurchase)}.`}`, estimatedCostGBP: 0, runtimeResultSummary: String(result).slice(0, 240) };
    state.workflows.push({ ...report, outcome: 'success', latencyMs: performance.now() - start });
    runtime.trace.note('workflow_outcome', { status: 'success' });
  } catch (e) { state.workflows.push({ id: workflowId, timestamp: new Date().toISOString(), outcome: 'failed', error: 'Workflow incomplete; see policy decisions and execution events.', latencyMs: performance.now() - start }); runtime.trace.note('workflow_outcome', { status: 'failed' }); throw e; }
  finally { state.workflows = state.workflows.slice(-30); workflowId = null; }
}
function renderFinance() {
  const output = financialAnalysis(state.scenario), variants = forecastVariants(state.scenario);
  $('content').innerHTML = `<div class="card"><p class="eyebrow">NORTHSTAR WORKSHOP LTD · SYNTHETIC SME</p><h2>Can we afford ${money(state.scenario.equipmentPurchase)} of equipment within 30 days?</h2><p class="muted">Maintain a ${money(state.scenario.minimumCashReserve)} minimum reserve. Expected receipts are assumptions, not collected cash.</p><form id="question"><label for="task">Ask about a purchase · local pattern matching</label><input id="task" maxlength="220" required placeholder="Can we afford £22,000 with a £16,000 reserve?"><p>Use two GBP amounts as shown. Other assumptions stay as last calculated.</p><button>Review assumptions</button><p role="status" id="review"></p><button type="button" id="apply-task" hidden>Apply and recalculate locally</button></form><form id="scenario"><div class="form-grid">${Object.entries(state.scenario).filter(([k]) => k !== 'currency').map(([k, v]) => `<div><label for="s-${k}">${esc(k.replace(/([A-Z])/g, ' $1'))} (£)</label><input id="s-${k}" type="number" min="0" max="10000000000" step="0.01" required value="${v}"></div>`).join('')}</div><div class="actions"><button>Recalculate assumptions</button><button type="button" class="secondary" id="reset-data">Reset synthetic baseline</button></div></form><div class="actions"><button class="secondary" data-scenario="delay">Receipts delayed 30 days</button><button class="secondary" data-scenario="opex">Expenses +15%</button><button class="secondary" data-scenario="equipment">Purchase £23,000</button><button class="secondary" data-scenario="partial">50% invoice recovery</button><button class="secondary" data-scenario="supplier">Postpone suppliers</button></div></div><div class="grid">${[['Cash before purchase', output.cashBeforePurchase], ['Cash after purchase', output.cashAfterPurchase], ['Reserve shortfall', output.shortfall], ['Maximum affordable purchase', output.maximumAffordablePurchase]].map(([l, v]) => `<div class="card"><div class="stat-label">${l}</div><div class="stat">${money(v)}</div></div>`).join('')}</div><div class="card"><h2>Governed multi-agent workflow</h2><p>Uses observed benchmark scores to select LedgerAgent, InvoiceAgent and an eligible forecasting alternative. ExternalForecastAgent is excluded when retention is prohibited.</p><div class="actions"><button id="run-workflow">Run governed financial analysis</button><button class="secondary" id="cancel-workflow">Cancel workflow</button><button class="secondary" id="report-json">Download decision report</button><button class="secondary" id="print">Print report</button></div>${report ? `<div class="result"><h2>${report.financialResult.affordable ? 'Purchase fits the reserve' : `${money(report.financialResult.shortfall)} reserve shortfall`}</h2><p>${esc(report.explanation)}</p><p>Contributions: ${report.contributions.map(c => esc(c.agent)).join(' → ')}</p><pre>${esc(JSON.stringify(report, null, 2))}</pre></div>` : '<p class="hint">The calculation cards are deterministic previews. A complete workflow result appears only after external execution succeeds.</p>'}<h3>Forecast assumptions</h3><table><tbody>${Object.entries(variants).map(([k, v]) => `<tr><td>${k}</td><td>After purchase ${money(v.cashAfterPurchase)}</td><td>Shortfall ${money(v.shortfall)}</td></tr>`).join('')}</tbody></table><p class="hint">Best case: receipts +10%. Worst case: receipts −50%, expenses +15%. No daily timing, tax or financing model. Synthetic decision support only.</p></div>`;
  const task = $('task'), apply = $('apply-task'), review = $('review');
  task.oninput = () => { apply.hidden = true; review.textContent = ''; };
  $('question').onsubmit = event => {
    event.preventDefault();
    apply.hidden = true;
    const amount = String.raw`£\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)`;
    const pattern = new RegExp('^can (?:we|i|my company) afford (?:to purchase )?' + amount +
      ' (?:of equipment )?(?:within (?:the next )?30 days )?(?:with |while maintaining )(?:a )?(?:minimum (?:cash )?)?' +
      amount + ' (?:minimum )?(?:cash )?reserve[?.]?$', 'i');
    const match = pattern.exec(task.value.trim().replace(/\s+/g, ' ').replace(/minimum cash reserve of (.+?)([?.]?)$/i, '$1 reserve$2'));
    if (!match) {
      review.textContent = 'Try “Can we afford £22,000 with a £16,000 reserve?” Only a 30-day GBP purchase can be assessed here.';
      return;
    }
    const [equipmentPurchase, minimumCashReserve] = match.slice(1).map(v => Number(v.replaceAll(',', '')));
    const next = { ...state.scenario, equipmentPurchase, minimumCashReserve };
    try {
      const preview = financialAnalysis(next);
      review.textContent = `Purchase ${money(equipmentPurchase)} · Reserve ${money(minimumCashReserve)} · Projected shortfall ${money(preview.shortfall)}. Applying replaces unsaved edits.`;
      apply.hidden = false;
      apply.onclick = () => {
        for (const key of Object.keys(next)) if (key !== 'currency') $('s-' + key).value = String(next[key]);
        $('scenario').requestSubmit();
      };
    } catch (error) { review.textContent = error.message; }
  };
  $('scenario').onsubmit = e => { e.preventDefault(); try { const next = { ...state.scenario }; for (const k of Object.keys(next)) if (k !== 'currency') next[k] = Number($(`s-${k}`).value); financialAnalysis(next); state.scenario = next; report = null; persist(); render(); } catch (e) { notice(e.message); } };
  $('reset-data').onclick = () => { state.scenario = { ...BASELINE }; report = null; persist(); render(); };
  document.querySelectorAll('[data-scenario]').forEach(b => b.onclick = () => { const s = { ...BASELINE }; ({ delay: () => s.expectedReceipts = 0, opex: () => s.operatingExpenses = 8050, equipment: () => s.equipmentPurchase = 23000, partial: () => s.expectedReceipts = 16000, supplier: () => s.supplierPayments = 0 })[b.dataset.scenario](); state.scenario = s; report = null; persist(); render(); });
  $('run-workflow').onclick = () => action(runWorkflow); $('cancel-workflow').onclick = cancel; $('report-json').onclick = () => report ? jsonExport('nexus-decision-report.json', { ...report, audit: state.events.filter(e => e.workflowId === report.id) }) : notice('Run a successful governed workflow before exporting its report.'); $('print').onclick = () => window.print();
}
function eventsHtml(events) { return events.length ? `<div class="timeline">${events.map(e => `<div class="event"><b>${esc(e.kind)}</b> ${badge(e.decision ?? e.status ?? e.phase)}<p>${esc(e.agent ?? e.tool ?? e.network ?? '')} ${esc(e.peerOrigin ?? e.origin ?? '')}</p><span class="muted">${esc(e.timestamp)} · ${esc(e.workflowId ?? 'session')}</span>${e.reasons?.length ? `<p>${esc(e.reasons.join(' '))}</p>` : ''}</div>`).join('')}</div>` : empty('No recorded activity. Events appear only when an operation runs.'); }
function renderAudit() {
  $('content').innerHTML = `<div class="card"><h2>Local audit history</h2><p class="muted">Sanitised event metadata in IndexedDB. Replay reads stored events and does not contact peers.</p><div class="form-grid"><div><label for="audit-search">Search agent, origin, workflow or event</label><input id="audit-search" placeholder="Search history…"></div><div><label for="audit-workflow">Workflow filter</label><select id="audit-workflow"><option value="">All workflows and session activity</option>${state.workflows.map(w => `<option value="${w.id}">${esc(w.id)} · ${w.outcome}</option>`).join('')}</select></div></div><div class="actions"><button id="export-audit">Export JSON</button><button class="secondary" id="export-csv">Export CSV</button><button class="secondary" id="replay">Replay recorded events</button><button class="danger" id="delete-history">Delete local history</button></div><div id="audit-events"></div><div id="replay-events"></div></div>`;
  const rows = () => state.events.filter(e => JSON.stringify(e).toLowerCase().includes($('audit-search').value.toLowerCase()) && (!$('audit-workflow').value || e.workflowId === $('audit-workflow').value));
  const update = () => $('audit-events').innerHTML = eventsHtml(rows().slice(-100).reverse()); update(); $('audit-search').oninput = update; $('audit-workflow').onchange = update;
  $('export-audit').onclick = () => jsonExport('nexus-audit.json', rows()); $('export-csv').onclick = () => download('nexus-audit.csv', 'text/csv', csv(rows()));
  $('replay').onclick = () => { const snapshot = structuredClone(rows()), host = $('replay-events'); let index = 0; clearInterval(replay); host.innerHTML = '<h3>Recorded-event replay · no actions repeated</h3><div id="replay-log"></div>'; replay = setInterval(() => { if (index >= snapshot.length || !$('replay-log')) { clearInterval(replay); return; } $('replay-log').insertAdjacentHTML('beforeend', eventsHtml([snapshot[index++]])); }, 100); };
  $('delete-history').onclick = () => { if (confirm('Delete all local execution history, evaluations and workflow reports?')) { state.events = []; state.evaluations = []; state.workflows = []; state.agents.forEach(a => a.evaluation = null); report = null; clearInterval(replay); persist(); render(); } };
}
function renderSettings() {
  $('content').innerHTML = `<div class="grid two"><div class="card"><h2>Operating mode</h2><label for="mode">Provider</label><select id="mode"><option value="demo">Demo · deterministic fallback</option><option value="claude">Claude · protected server explanation</option><option value="openai">OpenAI · protected server explanation</option></select><p class="hint">Graph execution uses the published deterministic demo router. Claude/OpenAI explanations are an optional protected API extension; model-driven graph routing remains a documented conformance gap. No provider keys or evaluation tokens are entered or stored in this browser.</p><button id="explain" class="secondary">Request explanation of last decision</button><pre id="ai-result">No model request made. Public paid inference is disabled by default.</pre><h3>Session consent</h3><p>${runtime.approvals.size} approved external origin(s).</p><button id="revoke" class="danger">Revoke all external approvals</button></div><div class="card"><h2>Deployment origins</h2><p>Enter independent HTTPS preview origins to discover the deployed agent sites.</p><label for="preview-origin">Agent website URL</label><input id="preview-origin" type="url" placeholder="https://your-agent-preview.vercel.app"><button id="discover-preview">Discover preview website</button><h3>Runtime & data</h3><p>nsDeploy: <code>7c5b905</code><br>Specification: MVP Profile 0.3<br>Persistence: origin-scoped IndexedDB<br>Active router: browser://mock<br>Estimated paid inference: £0.00</p><p>Code and integration instructions are in the repository documentation.</p></div></div>`;
  $('mode').value = state.mode; $('mode').onchange = () => { state.mode = $('mode').value; persist(); };
  $('revoke').onclick = () => { cancel(); render(); };
  $('discover-preview').onclick = () => action(() => discover($('preview-origin').value));
  $('explain').onclick = () => action(async () => { const last = state.workflows.filter(w => w.outcome === 'success').at(-1); if (!last) throw new Error('Run a financial workflow first.'); if (state.mode !== 'demo' && !confirm('Request a protected paid model explanation? The server must have authenticated usage and cost controls configured.')) throw new Error('Paid inference permission declined.'); const response = await fetch('/api/nexus/explain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: state.mode, result: last.financialResult }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error?.message ?? 'Protected inference is unavailable.'); notice(data.explanation); });
}
try { const saved = await readState(); if (saved) state = { ...state, ...saved }; validatePolicy(state.policy); financialAnalysis(state.scenario); } catch (e) { notice(`Local data could not be restored: ${e.message}`); }
try { await runtime.loadTop(); } catch (e) { notice(`Published network could not load: ${e.message}`); }
render();
