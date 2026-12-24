import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const json = async (path, value) => { await mkdir(path.substring(0, path.lastIndexOf('/')), { recursive: true }); await writeFile(path, JSON.stringify(value, null, 2) + '\n'); };
await mkdir('public/nexus', { recursive: true });
const vendor = { name: 'vendor-paths', setup(b) { b.onResolve({ filter: /public\/runtime\// }, args => ({ path: '/runtime/' + args.path.split('/runtime/')[1], external: true })); } };
await build({ entryPoints: ['src/nexus/app.js', 'src/nexus/runtime.js', 'src/nexus/validation.js'], outdir: 'public/nexus', bundle: true, format: 'esm', target: 'es2022', plugins: [vendor] });
await build({ entryPoints: ['src/nexus/financial-tools.ts'], outfile: 'public/financial-tools.js', bundle: true, format: 'esm', target: 'es2022' });
const bundle = await readFile('public/financial-tools.js'); const integrity = 'sha384-' + createHash('sha384').update(bundle).digest('base64');
const requestSchema = { type: 'object', properties: { request: { type: 'string', description: 'JSON-encoded synthetic task and assumptions' } }, required: ['request'], additionalProperties: false };
const fn = description => ({ description, parameters: requestSchema });
const agent = (name, tools, description = name) => ({ name, function: fn(description), instructions: 'Use only synthetic inputs. Delegate to declared tools; do not claim a transaction occurred. Return grounded results and disclose missing information.', tools });
const coded = (name, className) => ({ name, class: className, function: fn('Execute deterministic synthetic financial analysis') });
const network = tools => ({ metadata: { description: 'AgentTrust Nexus synthetic financial decision support' }, llm_config: { model_name: 'neuro-san-mock-browser' }, max_steps: 8, tools });
const manifest = (brand, entries) => ({ brand, networks: entries, llm_router: { base_url: 'browser://mock', mock: true }, allowed_peers: [], peer_policy: { mode: 'open', deny_origins: [] }, coded_tools: { bundle: './financial-tools.js', integrity }, deployment: { mode: 'static', self_contained_runtime: true, browser_mock: true, direct_byok: false } });
const entry = (name, front_man, description) => ({ name, front_man, hocon: `./networks/${name}.json`, description });
await json('public/networks/agenttrust-nexus.json', network([agent('NexusCoordinator', ['FinancialCoordinator', 'report'], 'Discovery, comparison, trust evaluation, policy assessment and financial analysis coordination'), agent('FinancialCoordinator', [{ url: '/api/nexus/mcp', tools: ['financial_reference'] }], 'Coordinate eligible external financial agents'), coded('report', 'ReportTool')]));
await json('public/agent-manifest.json', manifest('AgentTrust Nexus', [entry('agenttrust-nexus', 'NexusCoordinator', 'Discover, evaluate, govern and coordinate financial agents with local audit reporting')]));
await json('public/links.json', { version: 1, networks: {} });
const profiles = [
  { site: 'accounting', network: 'ledger', name: 'LedgerAgent', tool: 'LedgerTool', capabilities: ['financial-statements', 'financial-analysis'], retention: false },
  { site: 'invoices', network: 'invoices', name: 'InvoiceAgent', tool: 'InvoiceTool', capabilities: ['accounts-receivable', 'invoice-extraction'], retention: false },
  { site: 'cashflow', network: 'cashflow', name: 'CashFlowAgent', tool: 'CashFlowTool', capabilities: ['cashflow-forecast', 'financial-analysis'], retention: false },
  { site: 'cashflow', network: 'external-forecast', name: 'ExternalForecastAgent', tool: 'ExternalForecastTool', capabilities: ['cashflow-forecast'], retention: true },
];
for (const site of ['accounting', 'invoices', 'cashflow']) {
  const root = `agent-sites/${site}/public`; await mkdir(root, { recursive: true });
  const list = profiles.filter(p => p.site === site);
  await json(`${root}/agent-manifest.json`, manifest(`Nexus ${site}`, list.map(p => entry(p.network, p.name, p.capabilities.join(', ')))));
  for (const p of list) await json(`${root}/networks/${p.network}.json`, network([agent(p.name, ['calculate'], p.capabilities.join(', ')), coded('calculate', p.tool)]));
  await json(`${root}/trust-metadata.json`, { synthetic: true, publisherDeclared: true, profiles: list.map(p => ({ ...p, personalData: false, transactions: false, costGBP: 0, durationMs: 10000, dataRequirements: p.retention ? ['synthetic financial data', '30-day external retention'] : ['synthetic financial data'] })) });
  await cp('public/runtime', `${root}/runtime`, { recursive: true }); await cp('public/nexus', `${root}/nexus`, { recursive: true });
  await cp('public/financial-tools.js', `${root}/financial-tools.js`); await cp('public/nexus/styles.css', `${root}/styles.css`);
  await cp('public/links.json', `${root}/links.json`);
  await mkdir(`${root}/datasets`, { recursive: true });
  await cp('datasets/cashflow.json', `${root}/datasets/cashflow.json`);
  await cp('datasets/company-profile.json', `${root}/datasets/company-profile.json`);
  await writeFile(`${root}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nexus ${site}</title><link rel="stylesheet" href="/styles.css"><main class="standalone"><p class="eyebrow">INDEPENDENT AGENT WEBSITE · SYNTHETIC DATA</p><h1>Nexus ${site}</h1><p>${list.map(p => p.name).join(' and ')} · Public Neuro SAN network, running in your browser.</p><p>Demo router: deterministic fallback. No paid inference or banking transactions.</p><label for="network">Network</label><select id="network">${list.map(p => `<option value="${p.network}">${p.name}</option>`).join('')}</select><button id="run">Run synthetic analysis</button><pre id="result" aria-live="polite">Ready. Baseline equipment purchase: £25,000; reserve: £15,000.</pre><p><a href="/agent-manifest.json">Public manifest</a> · <a href="/trust-metadata.json">Publisher declarations</a></p></main><script type="module">import { NexusRuntime } from '/nexus/runtime.js'; const r=new NexusRuntime(); document.querySelector('#run').onclick=async()=>{try{const {manifest}=await r.loadTop(); const selected=manifest.networks.find(n=>n.name===document.querySelector('#network').value); const compiled=await r._compile(r.originUrl,manifest,selected,{isTop:true}); r.top={...compiled,manifest,base:r.originUrl};r.trace.addEventListener('event',e=>{if(e.detail.kind==='tool_call'&&e.detail.result)document.querySelector('#result').textContent=JSON.stringify(e.detail.result,null,2)});await r.run(JSON.stringify({operation:'forecast'}));}catch(e){document.querySelector('#result').textContent=e.message}};</script></html>`);
}

for (const site of ['accounting', 'invoices', 'cashflow']) {
  await json(`agent-sites/${site}/package.json`, { name: `nexus-${site}`, private: true, version: '0.1.0', type: 'module', engines: { node: '24.x' }, scripts: { build: "node -e \"console.log('Prebuilt self-contained public assets')\"" } });
  await json(`agent-sites/${site}/vercel.json`, { framework: null, buildCommand: '', installCommand: '', outputDirectory: 'public', headers: [{ source: '/runtime/sandbox-worker.js', headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] }, { source: '/(.*)', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] }] });
}
