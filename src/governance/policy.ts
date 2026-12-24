export interface GovernancePolicy {
  minimumTrustScore: number; minimumAccuracy: number; allowPersonalData: boolean; allowExternalRetention: boolean;
  allowFinancialTransactions: boolean; requireExternalConsent: boolean; maximumCostGBP: number; maximumDurationMs: number; approvedOrigins: string[];
}
export const DEFAULT_POLICY: GovernancePolicy = { minimumTrustScore: 85, minimumAccuracy: 90, allowPersonalData: false, allowExternalRetention: false, allowFinancialTransactions: false, requireExternalConsent: true, maximumCostGBP: .10, maximumDurationMs: 30000, approvedOrigins: [] };
export interface AgentClaims {
  id: string; origin: string; personalData: boolean | null; retention: boolean | null; transactions: boolean | null;
  costGBP: number | null; durationMs: number | null; trustScore: number | null; accuracy: number | null; sufficient: boolean;
}
export function validatePolicy(policy: GovernancePolicy) {
  for (const key of ['minimumTrustScore', 'minimumAccuracy'] as const) if (!Number.isFinite(policy[key]) || policy[key] < 0 || policy[key] > 100) throw new RangeError(`Invalid ${key}.`);
  for (const key of ['maximumCostGBP', 'maximumDurationMs'] as const) if (!Number.isFinite(policy[key]) || policy[key] < 0) throw new RangeError(`Invalid ${key}.`);
  if (policy.maximumDurationMs < 1 || policy.maximumDurationMs > 30000) throw new RangeError('Duration must be 1–30000ms.');
  for (const key of ['allowPersonalData', 'allowExternalRetention', 'allowFinancialTransactions', 'requireExternalConsent'] as const) if (typeof policy[key] !== 'boolean') throw new RangeError(`Invalid ${key}.`);
  if (!Array.isArray(policy.approvedOrigins) || policy.approvedOrigins.some(o => new URL(o).origin !== o)) throw new RangeError('Approved origins must be exact origins.');
}
export function assessPolicy(agent: AgentClaims, policy = DEFAULT_POLICY, consent = false) {
  validatePolicy(policy);
  const violatedRules: string[] = [], missing: string[] = [];
  for (const [claim, permission] of [['personalData', 'allowPersonalData'], ['retention', 'allowExternalRetention'], ['transactions', 'allowFinancialTransactions']] as const) {
    if (agent[claim] === null || typeof agent[claim] !== 'boolean') missing.push(claim);
    else if (agent[claim] && !policy[permission]) violatedRules.push(claim);
  }
  if (agent.costGBP === null || !Number.isFinite(agent.costGBP) || agent.costGBP < 0) missing.push('costGBP');
  else if (agent.costGBP > policy.maximumCostGBP) violatedRules.push('maximumCostGBP');
  if (agent.durationMs === null || !Number.isFinite(agent.durationMs) || agent.durationMs < 0) missing.push('durationMs');
  else if (agent.durationMs > policy.maximumDurationMs) violatedRules.push('maximumDurationMs');
  if (!agent.sufficient || agent.trustScore === null || agent.accuracy === null || !Number.isFinite(agent.trustScore) || !Number.isFinite(agent.accuracy) || agent.trustScore < 0 || agent.trustScore > 100 || agent.accuracy < 0 || agent.accuracy > 100) missing.push('evaluation');
  else {
    if (agent.trustScore < policy.minimumTrustScore) violatedRules.push('minimumTrustScore');
    if (agent.accuracy < policy.minimumAccuracy) violatedRules.push('minimumAccuracy');
  }
  if (policy.approvedOrigins.length && !policy.approvedOrigins.includes(agent.origin)) violatedRules.push('approvedOrigins');
  if (policy.requireExternalConsent && !consent) missing.push('externalConsent');
  return { agentId: agent.id, decision: violatedRules.length ? 'deny' as const : missing.length ? 'review' as const : 'allow' as const, reasons: [...violatedRules.map(r => `Policy prohibits or exceeds ${r}.`), ...missing.map(r => `Required evidence or approval missing: ${r}.`)], violatedRules, timestamp: new Date().toISOString() };
}
