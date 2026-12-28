/**
 * Vesper Knowledge Verification, Provenance & Health Auditing
 *
 * Evaluates source reliability, freshness/staleness, near-duplicate clusters,
 * potential heuristic conflicts, taxonomy coverage gaps, and storage bloat —
 * strictly non-destructive (flags issues for human/admin review).
 */

import type { VerifiedFact } from '../../src/types/assistant.ts';
import {
  UNIVERSAL_TAXONOMY,
  classifyKnowledgeTaxonomy,
  type KnowledgeDomainId,
  type KnowledgeLayer,
} from './universalTaxonomy.ts';

export type SourceReliabilityTier =
  | 'tier_1_primary'
  | 'tier_2_official_docs'
  | 'tier_3_community'
  | 'tier_4_unverified';

export interface SourceReliabilityAssessment {
  tier: SourceReliabilityTier;
  score: number; // 0..1
  label: string;
  primaryDomain: string | null;
}

const TIER_1_DOMAINS = [
  'datatracker.ietf.org',
  'rfc-editor.org',
  'w3.org',
  'science.nasa.gov',
  'nasa.gov',
  'isro.gov.in',
  'home.cern',
  'cern.ch',
  'legislative.gov.in',
  'arxiv.org',
  'imf.org',
  'who.int',
  'nih.gov',
  'ncbi.nlm.nih.gov',
  'nature.com',
  'science.org',
  'nist.gov',
  'ieee.org',
  'acm.org',
  'worldbank.org',
  'un.org',
  'raft.github.io',
];

const TIER_2_DOMAINS = [
  'developer.mozilla.org',
  'docs.python.org',
  'react.dev',
  'typescriptlang.org',
  'nodejs.org',
  'postgresql.org',
  'sqlite.org',
  'kubernetes.io',
  'docs.docker.com',
  'webassembly.org',
  'opentelemetry.io',
  'kernel.org',
  'ai.google.dev',
  'en.wikipedia.org',
  'wikipedia.org',
  'sae.org',
  'adr.github.io',
  'owasp.org',
  'britannica.com',
  'khanacademy.org',
  'ocw.mit.edu',
];

const TIER_3_DOMAINS = [
  'stackoverflow.com',
  'stackexchange.com',
  'github.com',
  'medium.com',
  'dev.to',
  'reddit.com',
];

function extractHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function matchesDomainList(host: string, list: readonly string[]): boolean {
  return list.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Rates source URLs using transparent domain authority tiers.
 * Never invents authority for unknown or missing URLs.
 */
export function assessSourceReliability(urls?: string[]): SourceReliabilityAssessment {
  if (!Array.isArray(urls) || urls.length === 0) {
    return {
      tier: 'tier_4_unverified',
      score: 0.25,
      label: 'Unverified (no source URL)',
      primaryDomain: null,
    };
  }

  let best: SourceReliabilityAssessment | null = null;
  for (const url of urls) {
    const host = extractHost(url);
    if (!host) continue;

    let candidate: SourceReliabilityAssessment;
    if (
      matchesDomainList(host, TIER_1_DOMAINS) ||
      /\.(gov|edu|ac\.[a-z]{2})$/.test(host)
    ) {
      candidate = {
        tier: 'tier_1_primary',
        score: 0.96,
        label: 'Primary / Academic / Government',
        primaryDomain: host,
      };
    } else if (matchesDomainList(host, TIER_2_DOMAINS)) {
      candidate = {
        tier: 'tier_2_official_docs',
        score: 0.84,
        label: 'Official Docs / Reference Encyclopedia',
        primaryDomain: host,
      };
    } else if (matchesDomainList(host, TIER_3_DOMAINS)) {
      candidate = {
        tier: 'tier_3_community',
        score: 0.62,
        label: 'Community / Secondary Source',
        primaryDomain: host,
      };
    } else {
      candidate = {
        tier: 'tier_4_unverified',
        score: 0.45,
        label: 'External Source (verify manually)',
        primaryDomain: host,
      };
    }

    if (!best || candidate.score > best.score) {
      best = candidate;
    }
  }

  return (
    best ?? {
      tier: 'tier_4_unverified',
      score: 0.25,
      label: 'Unverified (invalid URL)',
      primaryDomain: null,
    }
  );
}

function tokenizeAlpha(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4),
  );
}

function jaccardSet(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export interface DuplicateClusterCandidate {
  factAId: string;
  factATopic: string;
  factBId: string;
  factBTopic: string;
  similarity: number;
}

export interface KnowledgeAuditReport {
  generatedAt: string;
  totals: {
    verifiedFacts: number;
    withEmbeddings: number;
    withSourceUrls: number;
    embeddingCoveragePct: number;
    provenanceCoveragePct: number;
    embeddingDimensions: number;
    estimatedEmbeddingJsonBytes: number;
  };
  layers: Record<KnowledgeLayer, number>;
  domains: Record<KnowledgeDomainId, { label: string; count: number; coveredSubcategories: number; totalSubcategories: number }>;
  reliabilityBreakdown: Record<SourceReliabilityTier, number>;
  topSourceDomains: Array<{ domain: string; count: number }>;
  missingSubcategories: Array<{ domainId: KnowledgeDomainId; subcategoryId: string; label: string }>;
  nearDuplicates: DuplicateClusterCandidate[];
  staleFacts: Array<{ id: string; topic: string; verifiedAt: string; ageDays: number; fastMoving: boolean }>;
  potentialConflicts: Array<{ factAId: string; factATopic: string; factBId: string; factBTopic: string; reason: string }>;
}

/**
 * Generates a comprehensive, non-destructive audit report across existing facts.
 */
export function auditKnowledgeBase(
  facts: VerifiedFact[],
  options?: { nowMs?: number; duplicateThreshold?: number },
): KnowledgeAuditReport {
  const nowMs = options?.nowMs ?? Date.now();
  const dupThreshold = options?.duplicateThreshold ?? 0.45;

  const layers: Record<KnowledgeLayer, number> = {
    core_knowledge: 0,
    live_knowledge: 0,
    personal_memory: 0,
    technical_knowledge: 0,
  };

  const domains = {} as KnowledgeAuditReport['domains'];
  const subCounts = new Map<string, number>();
  for (const d of UNIVERSAL_TAXONOMY) {
    domains[d.id] = {
      label: d.label,
      count: 0,
      coveredSubcategories: 0,
      totalSubcategories: d.subcategories.length,
    };
  }

  const reliabilityBreakdown: Record<SourceReliabilityTier, number> = {
    tier_1_primary: 0,
    tier_2_official_docs: 0,
    tier_3_community: 0,
    tier_4_unverified: 0,
  };

  const hostCounts = new Map<string, number>();
  const staleFacts: KnowledgeAuditReport['staleFacts'] = [];
  const tokenCache: Array<{ fact: VerifiedFact; tokens: Set<string>; years: Set<string> }> = [];

  let withEmbeddings = 0;
  let withSourceUrls = 0;
  let embeddingDimensions = 0;
  let estimatedEmbeddingJsonBytes = 0;

  for (const fact of facts) {
    if (Array.isArray(fact.embedding) && fact.embedding.length > 0) {
      withEmbeddings += 1;
      if (embeddingDimensions === 0) embeddingDimensions = fact.embedding.length;
      estimatedEmbeddingJsonBytes += fact.embedding.length * 12; // ~12 bytes per float in JSON
    }
    if (Array.isArray(fact.sourceUrls) && fact.sourceUrls.length > 0) {
      withSourceUrls += 1;
      for (const u of fact.sourceUrls) {
        const host = extractHost(u);
        if (host) hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
      }
    }

    const tax = classifyKnowledgeTaxonomy({
      title: fact.topic,
      summary: fact.summary,
      rawCategory: fact.category,
    });
    layers[tax.layer] += 1;
    domains[tax.domainId].count += 1;
    const subKey = `${tax.domainId}:${tax.subcategoryId}`;
    subCounts.set(subKey, (subCounts.get(subKey) ?? 0) + 1);

    const rel = assessSourceReliability(fact.sourceUrls);
    reliabilityBreakdown[rel.tier] += 1;

    const verifiedMs = Date.parse(fact.verifiedAt || '');
    if (Number.isFinite(verifiedMs)) {
      const ageDays = Math.floor(Math.max(0, nowMs - verifiedMs) / (24 * 60 * 60 * 1000));
      const maxAge = tax.fastMoving ? 180 : 365;
      if (ageDays > maxAge) {
        staleFacts.push({
          id: fact.id,
          topic: fact.topic,
          verifiedAt: fact.verifiedAt,
          ageDays,
          fastMoving: tax.fastMoving,
        });
      }
    }

    const years = new Set(
      (fact.summary.match(/\b(19|20)\d{2}\b/g) ?? []),
    );
    tokenCache.push({
      fact,
      tokens: tokenizeAlpha(`${fact.topic} ${fact.summary}`),
      years,
    });
  }

  // Subcategory coverage & gaps
  const missingSubcategories: KnowledgeAuditReport['missingSubcategories'] = [];
  for (const d of UNIVERSAL_TAXONOMY) {
    let covered = 0;
    for (const s of d.subcategories) {
      const n = subCounts.get(`${d.id}:${s.id}`) ?? 0;
      if (n > 0) covered += 1;
      else {
        missingSubcategories.push({
          domainId: d.id,
          subcategoryId: s.id,
          label: s.label,
        });
      }
    }
    domains[d.id].coveredSubcategories = covered;
  }

  // Near-duplicate & heuristic conflict check (non-destructive review flags)
  const nearDuplicates: DuplicateClusterCandidate[] = [];
  const potentialConflicts: KnowledgeAuditReport['potentialConflicts'] = [];
  for (let i = 0; i < tokenCache.length; i += 1) {
    for (let j = i + 1; j < tokenCache.length; j += 1) {
      const a = tokenCache[i];
      const b = tokenCache[j];
      const sim = jaccardSet(a.tokens, b.tokens);
      if (sim >= dupThreshold) {
        nearDuplicates.push({
          factAId: a.fact.id,
          factATopic: a.fact.topic,
          factBId: b.fact.id,
          factBTopic: b.fact.topic,
          similarity: Number(sim.toFixed(2)),
        });
        // Check conflicting negation or year divergence on closely matching entries
        const aHasDeprecated = /\b(deprecated|obsolete|replaced by)\b/i.test(a.fact.summary);
        const bHasDeprecated = /\b(deprecated|obsolete|replaced by)\b/i.test(b.fact.summary);
        if (aHasDeprecated !== bHasDeprecated) {
          potentialConflicts.push({
            factAId: a.fact.id,
            factATopic: a.fact.topic,
            factBId: b.fact.id,
            factBTopic: b.fact.topic,
            reason: 'One entry marks guidance as deprecated/obsolete while the overlapping entry does not.',
          });
        }
      }
    }
  }

  nearDuplicates.sort((a, b) => b.similarity - a.similarity);

  const total = facts.length;
  return {
    generatedAt: new Date(nowMs).toISOString(),
    totals: {
      verifiedFacts: total,
      withEmbeddings,
      withSourceUrls,
      embeddingCoveragePct: total > 0 ? Math.round((withEmbeddings / total) * 100) : 0,
      provenanceCoveragePct: total > 0 ? Math.round((withSourceUrls / total) * 100) : 0,
      embeddingDimensions,
      estimatedEmbeddingJsonBytes,
    },
    layers,
    domains,
    reliabilityBreakdown,
    topSourceDomains: Array.from(hostCounts.entries())
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    missingSubcategories,
    nearDuplicates: nearDuplicates.slice(0, 40),
    staleFacts,
    potentialConflicts: potentialConflicts.slice(0, 20),
  };
}
