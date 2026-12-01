import { createHash, timingSafeEqual } from 'node:crypto';
import { deterministicRoute } from '../../src/lib/deterministic-route.js';
import { adjudicationInput, adjudicate, validPriorReceipts } from '../../src/agents/adjudication.js';
import { packetHash } from '../../src/lib/trust.js';
import { allowModelCall } from '../../src/lib/cost-control.js';

const digest = (value: string) => createHash('sha256').update(value).digest();
const error = (message: string, status: number) => Response.json({ error: message },
  { status, headers: { 'cache-control': 'no-store' } });
export async function POST(request: Request) {
  const secret = process.env.EVALUATION_API_TOKEN?.trim();
  if (!secret || process.env.VERCEL_ENV !== 'production' || process.env.AGENT_ENABLED !== 'true') {
    return error('Live adjudication requires enabled authenticated Vercel Production.', 503);
  }
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + secret))) {
    return error('A valid evaluation bearer token is required.', 401);
  }
  const providerName = process.env.EVALUATION_PROVIDER ?? 'openai';
  if (providerName !== 'anthropic' && providerName !== 'openai') return error('Provider unavailable.', 503);
  const apiKey = providerName === 'anthropic' ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
  const model = process.env.EVALUATION_MODEL;
  if (!apiKey?.trim() || !model?.trim()) return error('Provider credentials and model are required.', 503);
  const signingSecret = process.env.ADJUDICATION_SIGNING_SECRET?.trim() ?? process.env.RATE_LIMIT_SECRET?.trim();
  if (!signingSecret) return error('Server-side adjudication signing is unconfigured.', 503);
  return deterministicRoute(request, adjudicationInput, async input => {
    if (input.role === 'synthesis' && !validPriorReceipts(input.previous, packetHash(input.packet), signingSecret)) {
      return error('Synthesis requires four signed specialist results for this exact packet.', 400);
    }
    if (input.role !== 'synthesis' && input.previous.length) return error('Specialist roles take no prior results.', 400);
    try {
      if (!await allowModelCall()) return error('Model-call limit reached. Retry after the current minute.', 429);
    } catch { return error('Cost controls unavailable.', 503); }
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(24000)]);
    try {
      const { createModelProvider } = await import('../../src/lib/model-provider.js');
      return await adjudicate(input, createModelProvider(providerName, apiKey.trim(), model.trim()),
        { provider: providerName, model: model.trim(), secret: signingSecret }, signal);
    } catch (cause) {
      if (signal.aborted) return error('Adjudication deadline reached.', 504);
      const providerStatus = cause && typeof cause === 'object' && 'statusCode' in cause ? cause.statusCode : undefined;
      if (providerStatus === 401 || providerStatus === 403) return error('The provider rejected its configured credentials.', 503);
      return error('Agent response could not be validated.', 502);
    }
  }, 524288);
}
