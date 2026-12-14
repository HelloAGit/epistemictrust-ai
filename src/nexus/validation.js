import Ajv from 'ajv';
import { AgentNetwork, validateNetwork } from '../../public/runtime/kernel.js';
const ajv = new Ajv({ strict: false, allErrors: true });
function safeData(data) {
  JSON.parse(JSON.stringify(data), (key, value) => { if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('Unsafe object key in published data.'); return value; });
}
// Application guards supplement the normative upstream Neuro SAN validator.
const manifestGuard = ajv.compile({ type: 'object', required: ['networks', 'llm_router', 'peer_policy'], properties: {
  networks: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'object', required: ['name', 'front_man', 'hocon'], properties: { name: { type: 'string', pattern: '^[A-Za-z0-9_-]+$' }, front_man: { type: 'string', minLength: 1 }, hocon: { type: 'string', minLength: 1 } } } },
  llm_router: { type: 'object' }, peer_policy: { type: 'object' },
} });
const networkGuard = ajv.compile({ type: 'object', required: ['tools'], properties: { tools: { type: 'array', minItems: 1, maxItems: 48, items: { type: 'object', required: ['name', 'function'], properties: { name: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,79}$' }, function: { type: 'object', required: ['description'], properties: { description: { type: 'string', minLength: 1 } } }, tools: { type: 'array', maxItems: 20 }, instructions: { type: 'string', maxLength: 16000 } } } } } });
export function checkManifest(manifest) {
  safeData(manifest);
  if (!manifestGuard(manifest)) throw new Error(`Invalid manifest: ${ajv.errorsText(manifestGuard.errors)}`);
  if (new Set(manifest.networks.map(n => n.name)).size !== manifest.networks.length) throw new Error('Invalid manifest: duplicate network names.');
  // Peer executable code is optional; this adapter only permits an integrity-pinned bundle.
  if (manifest.coded_tools && !/^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/.test(manifest.coded_tools.integrity ?? '')) throw new Error('Coded-tool bundle requires an integrity digest.');
  if (manifest.actions) throw new Error('External action modules are unsupported by this adapter. Use declarative networks or sandboxed tools.');
  return manifest;
}
export function checkNetwork(config, entry) {
  safeData(config);
  if (!networkGuard(config)) throw new Error(`Invalid network: ${ajv.errorsText(networkGuard.errors)}`);
  const names = config.tools.map(t => t.name);
  if (new Set(names).size !== names.length) throw new Error('Invalid network: duplicate agents.');
  if (JSON.stringify(config).includes('${') || config.include) throw new Error('Publish a fully resolved network.');
  for (const t of config.tools) {
    if (t.toolbox) throw new Error('REST toolbox definitions are unsupported; use MCP or registered site actions.');
    if (!t.class && !t.instructions) throw new Error('Agents require instructions.');
    if (t.function.parameters && !ajv.validateSchema(t.function.parameters)) throw new Error('Invalid invocation schema.');
  }
  const network = new AgentNetwork(config, entry.name), validation = validateNetwork(network);
  if (validation.errors.length || network.findFrontMan() !== entry.front_man) throw new Error(`Invalid network: ${validation.errors.join('; ') || 'front_man mismatch'}`);
  const visiting = new Set(), done = new Set();
  const visit = name => {
    if (visiting.has(name)) throw new Error('Invalid network: internal composition cycle.');
    if (done.has(name)) return;
    visiting.add(name);
    for (const ref of config.tools.find(t => t.name === name)?.tools ?? []) if (typeof ref === 'string' && names.includes(ref)) visit(ref);
    visiting.delete(name); done.add(name);
  };
  names.forEach(visit);
  return network;
}
