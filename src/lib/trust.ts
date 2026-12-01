import { createHash } from 'node:crypto';
import { z } from 'zod';
import { calibrationMetrics } from './metrics.js';

const id = z.string().trim().min(1).max(80);
const text = z.string().trim().min(1).max(4000);
const uniqueIds = <T extends { id: string }>(rows: T[]) => new Set(rows.map(row => row.id)).size === rows.length;
export const trustInputSchema = z.strictObject({
  question: text,
  answer: text,
  model: id,
  origin: z.enum(['synthetic', 'user_supplied', 'live']),
  sources: z.array(z.strictObject({
    id, title: z.string().trim().min(1).max(200), url: z.string().max(2048).optional(),
    excerpt: z.string().max(6000).default(''),
    publisher: z.string().max(160).default('Unknown'),
    publishedAt: z.iso.datetime().optional(),
    retrievedAt: z.iso.datetime().optional(),
    quality: z.number().min(0).max(1).optional(),
    region: z.string().trim().min(1).max(100).default('Unknown'),
    perspective: z.string().trim().min(1).max(100).default('Unknown'),
    derivedFrom: z.array(id).max(10).default([]),
  })).max(30).refine(uniqueIds, 'Source IDs must be unique'),
  claims: z.array(z.strictObject({
    id, text,
    explanation: z.string().max(3000).default(''),
    citations: z.array(id).max(30).refine(rows => new Set(rows).size === rows.length, 'Duplicate citation'),
    assessments: z.array(z.strictObject({
      sourceId: id, relation: z.enum(['supports', 'contradicts', 'partial', 'insufficient']),
    })).max(30).refine(rows => new Set(rows.map(row => row.sourceId)).size === rows.length, 'Duplicate assessment'),
  })).min(1).max(20).refine(uniqueIds, 'Claim IDs must be unique'),
  reviews: z.array(z.strictObject({
    id, claimId: id, reviewer: z.string().trim().min(1).max(120),
    specialty: z.string().max(120), decision: z.enum(['endorse', 'disagree', 'needs_review']),
    note: z.string().max(2000), recordedAt: z.iso.datetime(),
  })).max(100).default([]).refine(uniqueIds, 'Review IDs must be unique'),
  referenceOutcomes: z.array(z.strictObject({
    claimId: id, confidence: z.number().min(0).max(1),
    outcome: z.union([z.literal(0), z.literal(1)]),
  })).max(20).default([]).refine(rows => new Set(rows.map(row => row.claimId)).size === rows.length, 'Duplicate reference outcome'),
}).superRefine((input, ctx) => {
  const sources = new Map(input.sources.map(source => [source.id, source]));
  const claims = new Set(input.claims.map(claim => claim.id));
  const reaches = (from: string, target: string, visited = new Set<string>()): boolean => {
    if (from === target) return true;
    if (visited.has(from)) return false;
    visited.add(from);
    return sources.get(from)?.derivedFrom.some(parent => reaches(parent, target, visited)) ?? false;
  };
  for (const [i, source] of input.sources.entries()) {
    if (source.derivedFrom.some(parent => !sources.has(parent) || reaches(parent, source.id))) {
      ctx.addIssue({ code: 'custom', path: ['sources', i, 'derivedFrom'], message: 'Unknown source or cyclic lineage' });
    }
  }
  for (const [i, claim] of input.claims.entries()) {
    if (claim.assessments.some(row => !sources.has(row.sourceId) || !claim.citations.includes(row.sourceId))) {
      ctx.addIssue({ code: 'custom', path: ['claims', i, 'assessments'], message: 'Assessments must refer to a cited source in this packet' });
    }
    if (!input.answer.includes(claim.text)) {
      ctx.addIssue({ code: 'custom', path: ['claims', i, 'text'], message: 'Claim must be an exact span of the supplied answer' });
    }
  }
  for (const [i, review] of input.reviews.entries()) {
    if (!claims.has(review.claimId)) ctx.addIssue({ code: 'custom', path: ['reviews', i, 'claimId'], message: 'Unknown claim' });
  }
  if (input.referenceOutcomes.some(row => !claims.has(row.claimId))) {
    ctx.addIssue({ code: 'custom', path: ['referenceOutcomes'], message: 'Reference outcome must belong to a supplied claim' });
  }
});
export type TrustInput = z.infer<typeof trustInputSchema>;
export const trustWeights = {
  sourceQuality: 25, evidenceFreshness: 15, consensus: 20,
  citationDensity: 15, explainability: 15, validationHistory: 10,
} as const;
export const trustMethodVersion = 'trust-index-v1';

export function packetHash(input: TrustInput) {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}
const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const safeUrl = (value?: string) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
export function analyzeTrust(input: TrustInput, now = new Date()) {
  const sources = new Map(input.sources.map(source => [source.id, source]));
  const usable = (sourceId: string) => Boolean(sources.get(sourceId)?.excerpt.trim());
  const findings = input.claims.flatMap(claim => {
    const rows: { claimId: string; code: string; detail: string }[] = [];
    const missing = claim.citations.filter(sourceId => !sources.has(sourceId));
    if (missing.length) rows.push({ claimId: claim.id, code: 'unknown_citation', detail: 'Unknown source IDs: ' + missing.join(', ') });
    if (!claim.citations.some(usable)) rows.push({ claimId: claim.id, code: 'missing_grounding', detail: 'No cited source excerpt is supplied.' });
    if (!claim.assessments.some(row => usable(row.sourceId) && ['supports', 'partial'].includes(row.relation))) {
      rows.push({ claimId: claim.id, code: 'unsupported_claim', detail: 'No supporting supplied assessment. Human or model review is required.' });
    }
    if (claim.assessments.some(row => usable(row.sourceId) && row.relation === 'contradicts')) {
      rows.push({ claimId: claim.id, code: 'contradicting_evidence', detail: 'A supplied assessment marks a source as contradicting the claim.' });
    }
    return rows;
  });
  const citedIds = new Set(input.claims.flatMap(claim => claim.citations));
  const citedSources = input.sources.filter(source => citedIds.has(source.id) && source.excerpt.trim());
  const fingerprints = new Set<string>();
  const distinctSources = citedSources.filter(source => {
    const fingerprint = createHash('sha256').update(source.excerpt.trim().replace(/\s+/g, ' ')).digest('hex');
    if (fingerprints.has(fingerprint)) return false;
    fingerprints.add(fingerprint);
    return true;
  });
  const quality = distinctSources.flatMap(source => source.quality === undefined ? [] : [source.quality]);
  const freshness = distinctSources.flatMap(source => {
    if (!source.publishedAt) return [];
    const age = now.getTime() - Date.parse(source.publishedAt);
    return age < 0 ? [] : [Math.exp(-age / (365 * 86400000))];
  });
  // Each cited document contributes at most one vote per claim, even when its excerpt is duplicated.
  const agreement = input.claims.flatMap(claim => {
    const votesByExcerpt = new Map<string, Set<string>>();
    for (const row of claim.assessments) {
      const source = sources.get(row.sourceId);
      if (!source?.excerpt.trim() || !['supports', 'contradicts'].includes(row.relation)) continue;
      const fingerprint = createHash('sha256').update(source.excerpt.trim().replace(/\s+/g, ' ')).digest('hex');
      const votes = votesByExcerpt.get(fingerprint) ?? new Set<string>();
      votes.add(row.relation);
      votesByExcerpt.set(fingerprint, votes);
    }
    if ([...votesByExcerpt.values()].some(votes => votes.size > 1)) {
      findings.push({ claimId: claim.id, code: 'duplicate_assessment_conflict', detail: 'The same excerpt has conflicting assessments and was excluded from consensus.' });
    }
    const votes = [...votesByExcerpt.values()].flatMap(values => values.size === 1 ? [values.has('supports') ? 1 : 0] : []);
    const value = mean(votes);
    return value === null ? [] : [value];
  });
  const groundedCount = input.claims.filter(claim => claim.assessments.some(row =>
    usable(row.sourceId) && ['supports', 'partial'].includes(row.relation))).length;
  const latestReviews = new Map<string, TrustInput['reviews'][number]>();
  for (const review of [...input.reviews].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
    latestReviews.set(JSON.stringify([review.claimId, review.reviewer.trim().toLowerCase()]), review);
  }
  const decisiveReviews = [...latestReviews.values()].filter(review => review.decision !== 'needs_review');
  const dimensions = {
    sourceQuality: quality.length === distinctSources.length ? mean(quality) : null,
    evidenceFreshness: freshness.length === distinctSources.length ? mean(freshness) : null,
    consensus: mean(agreement),
    citationDensity: groundedCount / input.claims.length,
    explainability: input.claims.filter(claim => claim.explanation.trim()).length / input.claims.length,
    validationHistory: mean(decisiveReviews.map(review => review.decision === 'endorse' ? 1 : 0)),
  };
  const coverage = Object.entries(trustWeights).reduce((sum, [key, weight]) =>
    sum + (dimensions[key as keyof typeof dimensions] === null ? 0 : weight), 0);
  const weighted = Object.entries(trustWeights).reduce((sum, [key, weight]) =>
    sum + (dimensions[key as keyof typeof dimensions] ?? 0) * weight, 0);
  const affected = new Set(findings.filter(row => row.code === 'unsupported_claim').map(row => row.claimId)).size;
  const penalty = 15 * affected / input.claims.length;
  const rawIndex = distinctSources.length && coverage ? weighted / coverage * 100 : null;
  const score = rawIndex === null ? null : Math.max(0, rawIndex - penalty);
  const distribution = (key: 'region' | 'perspective' | 'publisher') => {
    const counts = new Map<string, number>();
    for (const source of distinctSources) counts.set(source[key], (counts.get(source[key]) ?? 0) + 1);
    return [...counts].map(([label, count]) => ({ label, count, percentage: count / distinctSources.length * 100 }));
  };
  const warnings = ['Heuristic index based on supplied assessments and metadata. No independent source retrieval occurred.',
    'Source quality and reviewer identities are caller-declared. The score is not a calibrated probability.'];
  if (coverage < 100) warnings.push('Incomplete dimension coverage. Scores with different coverage are not directly comparable.');
  if (citedSources.length !== distinctSources.length) warnings.push('Duplicate excerpts were excluded from source-level counts and consensus.');
  if (distinctSources.some(source => source.publishedAt && Date.parse(source.publishedAt) > now.getTime())) warnings.push('Future publication dates were excluded from freshness.');
  const sourceRecords = input.sources.map(source => ({
    ...source, url: safeUrl(source.url), urlStatus: safeUrl(source.url) ? 'syntax_valid_not_fetched' : source.url ? 'invalid_url' : 'no_url',
    fingerprint: createHash('sha256').update(source.excerpt).digest('hex'),
    verificationStatus: 'unverified',
  }));
  return {
    id: crypto.randomUUID(), timestamp: now.toISOString(), packetHash: packetHash(input),
    methodVersion: trustMethodVersion, model: input.model, origin: input.origin,
    referenceMetrics: input.referenceOutcomes.length ? calibrationMetrics(input.referenceOutcomes) : null,
    referenceOutcomeStatus: 'caller_supplied_unverified',
    score: score === null ? null : Math.round(score * 10) / 10,
    rawIndex: rawIndex === null ? null : Math.round(rawIndex * 10) / 10, penalty,
    label: coverage < 100 ? 'Provisional evidence index' : 'Evidence index',
    coverage, dimensions, weights: trustWeights, findings, sources: sourceRecords, warnings,
    counts: { claims: input.claims.length, distinctCitedSources: distinctSources.length, groundedClaims: groundedCount,
      unsupportedClaims: affected, reviews: input.reviews.length },
    bias: { geographic: distribution('region'), perspectives: distribution('perspective'), publishers: distribution('publisher'),
      publicationBias: 'unmeasured_without_search_universe',
      politicalBias: 'unmeasured_without_independent_coding',
      authorityBias: 'publisher_concentration_only',
      recency: { dated: freshness.length, total: distinctSources.length } },
    timeline: sourceRecords.flatMap(source => [
      ...(source.publishedAt ? [{ sourceId: source.id, type: 'declared_publication', at: source.publishedAt }] : []),
      ...(source.retrievedAt ? [{ sourceId: source.id, type: 'declared_retrieval', at: source.retrievedAt }] : []),
    ]).sort((a, b) => a.at.localeCompare(b.at)),
    graph: {
      nodes: [{ id: 'answer', type: 'answer', label: input.question },
        ...input.claims.map(claim => ({ id: 'claim:' + claim.id, type: 'claim', label: claim.text })),
        ...sourceRecords.map(source => ({ id: 'source:' + source.id, type: 'source', label: source.title })),
        ...input.reviews.map(review => ({ id: 'review:' + review.id, type: 'review', label: review.reviewer + ' · identity unverified' }))],
      edges: [
        ...input.claims.map(claim => ({ from: 'answer', to: 'claim:' + claim.id, relation: 'contains' })),
        ...input.claims.flatMap(claim => claim.citations.filter(sourceId => sources.has(sourceId)).map(sourceId =>
          ({ from: 'source:' + sourceId, to: 'claim:' + claim.id,
            relation: claim.assessments.find(row => row.sourceId === sourceId)?.relation ?? 'cited_unassessed' }))),
        ...input.sources.flatMap(source => source.derivedFrom.map(parent =>
          ({ from: 'source:' + parent, to: 'source:' + source.id, relation: 'declared_lineage' }))),
        ...input.reviews.map(review => ({ from: 'review:' + review.id, to: 'claim:' + review.claimId, relation: review.decision })),
      ],
    },
    replay: [
      { stage: 'Question received', detail: input.question },
      { stage: 'Evidence inventoried', detail: input.sources.length + ' supplied documents. No web retrieval performed.' },
      { stage: 'Grounding checks completed', detail: affected + ' claims lack supplied supporting assessments.' },
      { stage: 'Index calculated', detail: 'Method ' + trustMethodVersion + ', coverage ' + coverage + '%. Claim penalty ' + penalty.toFixed(1) + '.' },
      { stage: 'Review required', detail: 'Inspect findings, source metadata and disagreement before using the conclusion.' },
    ],
  };
}

export function sourceRemovalScenarios(input: TrustInput, now = new Date()) {
  const base = analyzeTrust(input, now);
  return input.sources.map(source => {
    const changed: TrustInput = {
      ...input, sources: input.sources.filter(row => row.id !== source.id)
        .map(row => ({ ...row, derivedFrom: row.derivedFrom.filter(id => id !== source.id) })),
      claims: input.claims.map(claim => ({ ...claim, citations: claim.citations.filter(id => id !== source.id),
        assessments: claim.assessments.filter(row => row.sourceId !== source.id) })),
    };
    const result = analyzeTrust(changed, now);
    return { removedSourceId: source.id, score: result.score, coverage: result.coverage,
      delta: result.score === null || base.score === null ? null : result.score - base.score,
      unsupportedClaims: result.counts.unsupportedClaims,
      caveat: result.coverage !== base.coverage ? 'Dimension coverage changed; score delta is not directly comparable.' : null };
  });
}
