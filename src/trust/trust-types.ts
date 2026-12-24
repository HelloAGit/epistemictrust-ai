export const DEFAULT_TRUST_WEIGHTS = { accuracy: .25, calibration: .15, consistency: .15, evidence: .15, policyAdherence: .15, reliability: .10, interoperability: .05 } as const;
export type Metric = keyof typeof DEFAULT_TRUST_WEIGHTS;
export type Observation = { score: number | null; samples: number; source: string };
export type TrustEvidence = Record<Metric, Observation>;
export type Weights = Record<Metric, number>;
