import { Engine } from '../../public/runtime/engine.js';
import { TraceBus } from '../../public/runtime/trace.js';
import { LlmClient } from '../../public/runtime/llm.js';
import { setArtifactGate } from '../../public/runtime/artifact-fetch.js';
import { checkManifest, checkNetwork } from './validation.js';
import { assessPolicy } from '../governance/policy.ts';

export function safeUrl(value, base = location.href) {
  const u = new URL(value, base);
  if (u.username || u.password || u.search || u.hash || (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)))) throw new Error('Use an HTTPS URL, or loopback HTTP for local development, without credentials, query or fragment.');
  return u;
}
export class NexusRuntime extends Engine {
  constructor({ originUrl = location.origin, consent, record, policy, claims, signal } = {}) {
    super({ originUrl, trace: new TraceBus(), sandboxWorkerUrl: '/runtime/sandbox-worker.js' });
    this.approvals = new Set(); this.ask = consent ?? (async () => false); this.record = record ?? (() => {}); this.approvalTail = Promise.resolve();
    this.policyProvider = policy; this.claimsProvider = claims; this.signal = signal;
    this.onConsent = async info => await this.approve(safeUrl(`https://${info.peerOrigin}`).origin, info.requestText) ? 'allow' : 'decline';
    this.trace.addEventListener('event', e => this.record(e.detail));
    setArtifactGate((url, options) => this.fetchArtifact(url, options));
  }
  async approve(origin, purpose) {
    if (origin === new URL(this.originUrl).origin) return true;
    this.signal?.throwIfAborted();
    if (this.approvals.has(origin)) return true;
    const decide = async () => this.approvals.has(origin) || this.ask({ origin, purpose, disclosure: 'Fetch public manifest, network definition, link map and integrity-pinned sandboxed tool bundle. Synthetic input executes in this browser; no provider keys are sent.' });
    const pending = this.approvalTail.then(decide, decide); this.approvalTail = pending.then(() => undefined, () => undefined);
    const approved = await pending; this.signal?.throwIfAborted();
    this.trace.note('consent', { peerOrigin: origin, decision: approved ? 'allow' : 'deny', purpose });
    if (approved) this.approvals.add(origin);
    return approved;
  }
  revoke() { this.approvals.clear(); this.consent.clear(); this.registry.cache.clear(); }
  async fetchArtifact(value, options = {}) {
    const u = safeUrl(value, `${this.originUrl}/`);
    if (!await this.approve(u.origin, `Retrieve ${u.pathname}`)) throw new Error(`Consent declined: ${u.origin}. No request was sent.`);
    this.signal?.throwIfAborted();
    const response = await fetch(u, { ...options, credentials: 'omit', redirect: 'error', signal: AbortSignal.any([...(this.signal ? [this.signal] : []), AbortSignal.timeout(10000)]) });
    // Redirects fail closed, including same-origin redirects; user can enter the final URL.
    const reader = response.body?.getReader(); let size = 0; const chunks = [];
    if (reader) for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 262144) { await reader.cancel(); throw new Error('Artifact exceeds 256 KiB.'); } chunks.push(value); }
    const data = new Blob(chunks);
    const bounded = new Response([204, 205, 304].includes(response.status) ? null : data, { status: response.status, headers: response.headers });
    if (response.ok && u.pathname.endsWith('/agent-manifest.json')) checkManifest(await bounded.clone().json());
    return bounded;
  }
  async _compile(base, manifest, entry, options) {
    checkManifest(manifest);
    // Validate shape before upstream filterConfig/validator assumes iterable tools.
    const response = await this.fetchArtifact(new URL(entry.hocon, `${base}/`));
    if (!response.ok) throw new Error(`Network unavailable: HTTP ${response.status}`);
    const config = await response.json(); checkNetwork(config, entry);
    for (const tool of config.tools ?? []) for (const ref of tool.tools ?? []) if (ref && typeof ref === 'object' && ref.url) ref.url = new URL(ref.url, `${base}/`).href;
    const links = await this._loadPublishedLinks(base, entry.name); config.links = { ...(config.links ?? {}), ...links };
    const network = checkNetwork(config, entry);
    if (options?.isTop) this.userRouter = { baseUrl: manifest.llm_router.base_url, mock: manifest.llm_router.mock === true };
    if (this.userRouter?.baseUrl !== 'browser://mock') throw new Error('This adapter currently supports the published deterministic demo router. Use the protected API for Claude/OpenAI explanations.');
    const llm = new LlmClient({ baseUrl: this.userRouter.baseUrl, apiKey: '', trace: this.trace, mock: true });
    return { network, llm, bundleUrl: manifest.coded_tools ? new URL(manifest.coded_tools.bundle, `${base}/`).href : null, integrity: manifest.coded_tools?.integrity, validation: { errors: [], warnings: [] } };
  }
  async _loadPublishedLinks(base, name) {
    const response = await this.fetchArtifact(`${base}/links.json`);
    if (response.status === 404) return {};
    if (!response.ok) throw new Error('Published links are unavailable.');
    return (await response.json()).networks?.[name] ?? {};
  }
  _makeCtx(options) {
    const ctx = super._makeCtx(options);
    if (ctx.composition) { ctx.composition.deadline = Math.min(ctx.composition.deadline, Date.now() + (this.policyProvider?.().maximumDurationMs ?? 30000)); ctx.composition.maxAgentCalls = 24; ctx.composition.maxRemoteCalls = 6; }
    // Cancellation and governance are checked before each model/agent invocation.
    const chat = ctx.llm.chat.bind(ctx.llm);
    ctx.llm = { ...ctx.llm, chat: args => { this.signal?.throwIfAborted(); return chat({ ...args, signal: AbortSignal.any([...(args.signal ? [args.signal] : []), ...(this.signal ? [this.signal] : [])]) }); } };
    const sandbox = this.sandbox;
    ctx.sandbox = { invoke: args => {
      this.signal?.throwIfAborted();
      if (!options.isTop && this.policyProvider) {
        const url = `${options.base}/${options.network.name}`, claims = this.claimsProvider?.(url);
        const d = claims && assessPolicy(claims, this.policyProvider(), this.approvals.has(new URL(options.base).origin));
        if (!d || d.decision !== 'allow') throw new Error('Governance changed or consent was revoked before tool execution.');
      }
      return sandbox.invoke(args);
    } };
    ctx.requestConsent = async info => {
      const u = new URL(info.peerOrigin.includes('://') ? info.peerOrigin : `${new URL(this.originUrl).protocol}//${info.peerOrigin}`);
      return await this.approve(u.origin, info.requestText) ? 'allow' : 'decline';
    };
    return ctx;
  }
  async resolveRemote(ref, chain, span, manifest) {
    this.signal?.throwIfAborted();
    const u = safeUrl(ref, `${this.originUrl}/`);
    if (!await this.approve(u.origin, 'Load and execute the exact published peer network')) throw new Error('Consent declined.');
    const claims = this.claimsProvider?.(u.href);
    if (this.policyProvider) {
      const decision = claims ? assessPolicy(claims, this.policyProvider(), this.approvals.has(u.origin)) : { decision: 'review', reasons: ['Missing evaluated governance evidence.'] };
      this.trace.note('governance', { network: u.pathname, decision: decision.decision, reasons: decision.reasons });
      if (decision.decision !== 'allow') throw new Error(`Governance ${decision.decision}: ${decision.reasons.join(' ')}`);
    }
    const session = await super.resolveRemote(ref, chain, span, manifest);
    return session;
  }
  async resolveMcp(ref, span, sly, manifest) {
    const u = safeUrl(typeof ref === 'string' ? ref : ref.url);
    if (!await this.approve(u.origin, 'Discover and invoke MCP tools with reviewed arguments')) throw new Error('MCP consent declined.');
    return super.resolveMcp(ref, span, {}, manifest);
  }
  cancel() { this.revoke(); this.sandbox.dispose(); }
}
