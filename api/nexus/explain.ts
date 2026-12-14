import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { nexusProvider } from '../../src/nexus/provider.js';
import { reserveDailyBudget, estimateMaximumCost } from '../../src/nexus/budget.js';
import { allowModelCall } from '../../src/lib/cost-control.js';
const schema = z.object({ mode: z.enum(['demo', 'claude', 'openai']), result: z.object({ cashAfterPurchase: z.number().finite(), shortfall: z.number().nonnegative().finite() }).passthrough() });
const hash = (s: string) => createHash('sha256').update(s).digest();
const error = (status: number, message: string) => Response.json({ error: { message } }, { status, headers: { 'Cache-Control': 'no-store' } });
export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return error(415, 'Use application/json.');
  let text = '', size = 0; const reader = request.body?.getReader(); const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    if (reader) for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 8192) { await reader.cancel(); return error(413, 'Maximum input is 8 KiB.'); } text += decoder.decode(value, { stream: true }); }
    const parsed = schema.safeParse(JSON.parse(text + decoder.decode())); if (!parsed.success) return error(400, 'Invalid explanation request.');
    const { mode, result } = parsed.data, signal = AbortSignal.any([request.signal, AbortSignal.timeout(20000)]);
    if (mode !== 'demo') {
      const token = process.env.EVALUATION_API_TOKEN;
      if (!token || !timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash(`Bearer ${token}`))) return error(401, 'Paid inference requires a trusted server bearer token. Use deterministic demo mode in the public browser.');
      if (process.env.DEMO_MODE !== 'false' || process.env.AI_PROVIDER !== mode) return error(503, 'Paid inference is disabled by configuration.');
      const cost = estimateMaximumCost(size + 4000, Number(process.env.MODEL_INPUT_GBP_PER_MILLION), Number(process.env.MODEL_OUTPUT_GBP_PER_MILLION), Number(process.env.MAX_TASK_COST_GBP ?? .10));
      if (!await allowModelCall()) return error(429, 'Request limit reached.');
      await reserveDailyBudget(cost, signal);
    }
    return Response.json({ mode, explanation: await nexusProvider(mode).explainDecision(result, signal), synthetic: true, verified: false }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return error(503, 'Explanation unavailable. Provider configuration, authentication and durable usage limits must all be available.'); }
}
