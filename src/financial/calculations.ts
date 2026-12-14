export const BASELINE = { currency: 'GBP', openingCashBalance: 45000, expectedReceipts: 32000, supplierPayments: 18000, payroll: 14000, operatingExpenses: 7000, equipmentPurchase: 25000, minimumCashReserve: 15000 };
export type Scenario = typeof BASELINE;
const moneyKeys = ['openingCashBalance', 'expectedReceipts', 'supplierPayments', 'payroll', 'operatingExpenses', 'equipmentPurchase', 'minimumCashReserve'] as const;
export function financialAnalysis(scenario: Scenario) {
  if (scenario.currency !== 'GBP') throw new RangeError('Only GBP synthetic scenarios are supported.');
  const pence = {} as Record<typeof moneyKeys[number], number>;
  for (const key of moneyKeys) {
    const v = scenario[key];
    if (!Number.isFinite(v) || v < 0 || v > 1e10 || Math.abs(v * 100 - Math.round(v * 100)) > .0001) throw new RangeError(`Invalid monetary amount: ${key}.`);
    pence[key] = Math.round(v * 100);
  }
  const before = pence.openingCashBalance + pence.expectedReceipts - pence.supplierPayments - pence.payroll - pence.operatingExpenses;
  const after = before - pence.equipmentPurchase;
  return { cashBeforePurchase: before / 100, cashAfterPurchase: after / 100, minimumCashReserve: pence.minimumCashReserve / 100, shortfall: Math.max(0, pence.minimumCashReserve - after) / 100, maximumAffordablePurchase: Math.max(0, before - pence.minimumCashReserve) / 100, affordable: after >= pence.minimumCashReserve, currency: 'GBP', synthetic: true };
}
export function forecastVariants(s: Scenario) {
  return { expected: financialAnalysis(s), best: financialAnalysis({ ...s, expectedReceipts: Math.round(s.expectedReceipts * 1.1 * 100) / 100 }), worst: financialAnalysis({ ...s, expectedReceipts: Math.round(s.expectedReceipts * .5 * 100) / 100, operatingExpenses: Math.round(s.operatingExpenses * 1.15 * 100) / 100 }) };
}
