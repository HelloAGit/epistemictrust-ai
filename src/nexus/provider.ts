import { z } from 'zod';
import { createModelProvider } from '../lib/model-provider.js';
export interface AIProvider { interpretTask(input: string, signal: AbortSignal): Promise<unknown>; explainDecision(input: unknown, signal: AbortSignal): Promise<string>; evaluateEvidence(input: unknown, signal: AbortSignal): Promise<unknown>; }
export function nexusProvider(mode: 'demo' | 'claude' | 'openai'): AIProvider {
  if (mode === 'demo') return {
    async interpretTask(input) { return { task: input, capabilities: ['financial-analysis'], mode: 'deterministic fallback' }; },
    async explainDecision(input) { const r = input as { cashAfterPurchase: number; shortfall: number }; return `Deterministic fallback: cash after purchase £${r.cashAfterPurchase.toFixed(2)}; reserve shortfall £${r.shortfall.toFixed(2)}. Based exclusively on synthetic assumptions.`; },
    async evaluateEvidence() { return { mode: 'demo', verified: false }; },
  };
  const key = mode === 'claude' ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
  const model = mode === 'claude' ? process.env.ANTHROPIC_MODEL : process.env.OPENAI_MODEL;
  if (!key || !model) throw new Error('Selected provider is not configured.');
  const provider = createModelProvider(mode === 'claude' ? 'anthropic' : 'openai', key, model);
  return {
    interpretTask: (input, signal) => provider.interpret('Classify the task without executing it.', input, z.object({ task: z.string(), capabilities: z.array(z.string()) }), signal),
    async explainDecision(input, signal) { return (await provider.interpret('Explain the supplied deterministic decision. Do not change calculations or claim real-world verification.', input, z.object({ explanation: z.string() }), signal)).explanation; },
    evaluateEvidence: (input, signal) => provider.interpret('Assess supplied evidence only.', input, z.object({ explanation: z.string(), verified: z.literal(false) }), signal),
  };
}
