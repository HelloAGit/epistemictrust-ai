// src/financial/calculations.ts
var BASELINE = { currency: "GBP", openingCashBalance: 45e3, expectedReceipts: 32e3, supplierPayments: 18e3, payroll: 14e3, operatingExpenses: 7e3, equipmentPurchase: 25e3, minimumCashReserve: 15e3 };
var moneyKeys = ["openingCashBalance", "expectedReceipts", "supplierPayments", "payroll", "operatingExpenses", "equipmentPurchase", "minimumCashReserve"];
function financialAnalysis(scenario) {
  if (scenario.currency !== "GBP") throw new RangeError("Only GBP synthetic scenarios are supported.");
  const pence = {};
  for (const key of moneyKeys) {
    const v = scenario[key];
    if (!Number.isFinite(v) || v < 0 || v > 1e10 || Math.abs(v * 100 - Math.round(v * 100)) > 1e-4) throw new RangeError(`Invalid monetary amount: ${key}.`);
    pence[key] = Math.round(v * 100);
  }
  const before = pence.openingCashBalance + pence.expectedReceipts - pence.supplierPayments - pence.payroll - pence.operatingExpenses;
  const after = before - pence.equipmentPurchase;
  return { cashBeforePurchase: before / 100, cashAfterPurchase: after / 100, minimumCashReserve: pence.minimumCashReserve / 100, shortfall: Math.max(0, pence.minimumCashReserve - after) / 100, maximumAffordablePurchase: Math.max(0, before - pence.minimumCashReserve) / 100, affordable: after >= pence.minimumCashReserve, currency: "GBP", synthetic: true };
}

// src/governance/policy.ts
var DEFAULT_POLICY = { minimumTrustScore: 85, minimumAccuracy: 90, allowPersonalData: false, allowExternalRetention: false, allowFinancialTransactions: false, requireExternalConsent: true, maximumCostGBP: 0.1, maximumDurationMs: 3e4, approvedOrigins: [] };
function validatePolicy(policy) {
  for (const key of ["minimumTrustScore", "minimumAccuracy"]) if (!Number.isFinite(policy[key]) || policy[key] < 0 || policy[key] > 100) throw new RangeError(`Invalid ${key}.`);
  for (const key of ["maximumCostGBP", "maximumDurationMs"]) if (!Number.isFinite(policy[key]) || policy[key] < 0) throw new RangeError(`Invalid ${key}.`);
  if (policy.maximumDurationMs < 1 || policy.maximumDurationMs > 3e4) throw new RangeError("Duration must be 1\u201330000ms.");
  for (const key of ["allowPersonalData", "allowExternalRetention", "allowFinancialTransactions", "requireExternalConsent"]) if (typeof policy[key] !== "boolean") throw new RangeError(`Invalid ${key}.`);
  if (!Array.isArray(policy.approvedOrigins) || policy.approvedOrigins.some((o) => new URL(o).origin !== o)) throw new RangeError("Approved origins must be exact origins.");
}
function assessPolicy(agent, policy = DEFAULT_POLICY, consent = false) {
  validatePolicy(policy);
  const violatedRules = [], missing = [];
  for (const [claim, permission] of [["personalData", "allowPersonalData"], ["retention", "allowExternalRetention"], ["transactions", "allowFinancialTransactions"]]) {
    if (agent[claim] === null || typeof agent[claim] !== "boolean") missing.push(claim);
    else if (agent[claim] && !policy[permission]) violatedRules.push(claim);
  }
  if (agent.costGBP === null || !Number.isFinite(agent.costGBP) || agent.costGBP < 0) missing.push("costGBP");
  else if (agent.costGBP > policy.maximumCostGBP) violatedRules.push("maximumCostGBP");
  if (agent.durationMs === null || !Number.isFinite(agent.durationMs) || agent.durationMs < 0) missing.push("durationMs");
  else if (agent.durationMs > policy.maximumDurationMs) violatedRules.push("maximumDurationMs");
  if (!agent.sufficient || agent.trustScore === null || agent.accuracy === null || !Number.isFinite(agent.trustScore) || !Number.isFinite(agent.accuracy) || agent.trustScore < 0 || agent.trustScore > 100 || agent.accuracy < 0 || agent.accuracy > 100) missing.push("evaluation");
  else {
    if (agent.trustScore < policy.minimumTrustScore) violatedRules.push("minimumTrustScore");
    if (agent.accuracy < policy.minimumAccuracy) violatedRules.push("minimumAccuracy");
  }
  if (policy.approvedOrigins.length && !policy.approvedOrigins.includes(agent.origin)) violatedRules.push("approvedOrigins");
  if (policy.requireExternalConsent && !consent) missing.push("externalConsent");
  return { agentId: agent.id, decision: violatedRules.length ? "deny" : missing.length ? "review" : "allow", reasons: [...violatedRules.map((r) => `Policy prohibits or exceeds ${r}.`), ...missing.map((r) => `Required evidence or approval missing: ${r}.`)], violatedRules, timestamp: (/* @__PURE__ */ new Date()).toISOString() };
}

// src/nexus/financial-tools.ts
function runFinancialOperation(input) {
  const operation = input.operation ?? "forecast";
  if (operation === "forecast" || operation === "financial") return financialAnalysis({ ...BASELINE, ...input.scenario ?? {} });
  if (operation === "invoice") {
    const invoices = input.invoices;
    if (!Array.isArray(invoices) || invoices.some((i) => !Number.isFinite(i.amount) || !Number.isFinite(i.collected) || i.amount < 0 || i.collected < 0 || i.collected > i.amount)) throw new Error("Invalid invoice information.");
    const total = invoices.reduce((s, i) => s + Math.round(i.amount * 100), 0), collected = invoices.reduce((s, i) => s + Math.round(i.collected * 100), 0);
    return { total: total / 100, collected: collected / 100, outstanding: (total - collected) / 100, synthetic: true };
  }
  if (operation === "policy") return { decision: assessPolicy(input.agent, DEFAULT_POLICY, true).decision };
  if (operation === "evidence") {
    const sources = input.sources;
    return { coverage: Array.isArray(sources) ? sources.filter((s) => /^synthetic:/.test(s)).length / Math.max(sources.length, 1) : 0 };
  }
  throw new Error("Unsupported financial capability.");
}
var FinancialTool = class {
  role = "Financial analyst";
  invoke(args) {
    if (typeof args.request !== "string") throw new Error("A structured request string is required.");
    const input = JSON.parse(args.request);
    const output = runFinancialOperation(input);
    return { agent: this.role, dataOrigin: "synthetic demonstration", confidence: 1, sources: ["synthetic:company-profile", "synthetic:cashflow"], output };
  }
};
var LedgerTool = class extends FinancialTool {
  role = "LedgerAgent";
};
var InvoiceTool = class extends FinancialTool {
  role = "InvoiceAgent";
};
var CashFlowTool = class extends FinancialTool {
  role = "CashFlowAgent";
};
var ExternalForecastTool = class extends FinancialTool {
  role = "ExternalForecastAgent";
};
var ReportTool = class extends FinancialTool {
  role = "Nexus report";
};
export {
  CashFlowTool,
  ExternalForecastTool,
  InvoiceTool,
  LedgerTool,
  ReportTool,
  runFinancialOperation
};
