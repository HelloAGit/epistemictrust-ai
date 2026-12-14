import { BASELINE, financialAnalysis } from '../financial/calculations.js';
import { assessPolicy, DEFAULT_POLICY } from '../governance/policy.js';
export function runFinancialOperation(input: Record<string, unknown>) {
  const operation = input.operation ?? 'forecast';
  if (operation === 'forecast' || operation === 'financial') return financialAnalysis({ ...BASELINE, ...(input.scenario as object ?? {}) });
  if (operation === 'invoice') {
    const invoices = input.invoices as { amount: number; collected: number }[];
    if (!Array.isArray(invoices) || invoices.some(i => !Number.isFinite(i.amount) || !Number.isFinite(i.collected) || i.amount < 0 || i.collected < 0 || i.collected > i.amount)) throw new Error('Invalid invoice information.');
    const total = invoices.reduce((s, i) => s + Math.round(i.amount * 100), 0), collected = invoices.reduce((s, i) => s + Math.round(i.collected * 100), 0);
    return { total: total / 100, collected: collected / 100, outstanding: (total - collected) / 100, synthetic: true };
  }
  if (operation === 'policy') return { decision: assessPolicy(input.agent as Parameters<typeof assessPolicy>[0], DEFAULT_POLICY, true).decision };
  if (operation === 'evidence') { const sources = input.sources as string[]; return { coverage: Array.isArray(sources) ? sources.filter(s => /^synthetic:/.test(s)).length / Math.max(sources.length, 1) : 0 }; }
  throw new Error('Unsupported financial capability.');
}
class FinancialTool {
  role = 'Financial analyst';
  invoke(args: { request: string }) {
    if (typeof args.request !== 'string') throw new Error('A structured request string is required.');
    const input = JSON.parse(args.request) as Record<string, unknown>;
    const output = runFinancialOperation(input);
    return { agent: this.role, dataOrigin: 'synthetic demonstration', confidence: 1, sources: ['synthetic:company-profile', 'synthetic:cashflow'], output };
  }
}
export class LedgerTool extends FinancialTool { override role = 'LedgerAgent'; }
export class InvoiceTool extends FinancialTool { override role = 'InvoiceAgent'; }
export class CashFlowTool extends FinancialTool { override role = 'CashFlowAgent'; }
export class ExternalForecastTool extends FinancialTool { override role = 'ExternalForecastAgent'; }
export class ReportTool extends FinancialTool { override role = 'Nexus report'; }
