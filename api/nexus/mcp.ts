import { financialAnalysis, BASELINE } from '../../src/financial/calculations.js';
const inputSchema = { type: 'object', properties: { request: { type: 'string', maxLength: 4096 } }, required: ['request'], additionalProperties: false };
export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, MCP-Protocol-Version', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return Response.json({ error: 'Use application/json' }, { status: 415, headers });
  let text = '', bytes = 0, id: string | number | null = null;
  try {
    const reader = request.body?.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
    if (reader) for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > 8192) { await reader.cancel(); return Response.json({ error: 'Maximum input is 8 KiB' }, { status: 413, headers }); } text += decoder.decode(value, { stream: true }); }
    const rpc = JSON.parse(text + decoder.decode()) as { jsonrpc?: string; id?: string | number; method?: string; params?: Record<string, unknown> };
    id = rpc.id ?? null;
    const fail = (code: number, message: string) => Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { headers });
    if (rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string') return fail(-32600, 'Invalid JSON-RPC request');
    if (rpc.method === 'notifications/initialized') return new Response(null, { status: 204, headers });
    let result: unknown;
    if (rpc.method === 'initialize') result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'agenttrust-synthetic-finance', version: '0.1.0' }, instructions: 'Read-only synthetic financial reference. No transactions or real financial data.' };
    else if (rpc.method === 'tools/list') result = { tools: [{ name: 'financial_reference', description: 'Verify synthetic cash-reserve calculations using deterministic integer pence', inputSchema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }] };
    else if (rpc.method === 'tools/call') {
      const args = rpc.params?.arguments as Record<string, unknown> | undefined;
      if (rpc.params?.name !== 'financial_reference' || !args || typeof args.request !== 'string' || args.request.length > 4096 || Object.keys(args).some(k => k !== 'request')) return fail(-32602, 'Invalid financial tool arguments');
      try {
        const input = JSON.parse(args.request) as { scenario?: object };
        const output = financialAnalysis({ ...BASELINE, ...(input.scenario ?? {}) });
        result = { content: [{ type: 'text', text: JSON.stringify({ output, synthetic: true, source: 'caller-owned deterministic reference' }) }], isError: false };
      } catch { result = { content: [{ type: 'text', text: 'Invalid synthetic financial assumptions.' }], isError: true }; }
    } else return fail(-32601, 'Method not found');
    return Response.json({ jsonrpc: '2.0', id, result }, { headers });
  } catch { return Response.json({ jsonrpc: '2.0', id, error: { code: -32700, message: 'Invalid JSON' } }, { status: 400, headers }); }
}
