/**
 * Knowledge Curation & Duplicate Cluster Review Engine
 *
 * Groups near-duplicate facts into reviewable clusters, persists admin decisions
 * (`open`, `keep_separate`, `merged`, `verified`) in SQLite, and performs safe
 * provenance-preserving merges that archive superseded records before removal.
 */

import crypto from 'node:crypto';
import type { VerifiedFact } from '../../src/types/assistant.ts';
import { getSqliteDb } from '../sqliteDb.ts';
import {
  assessSourceReliability,
  auditKnowledgeBase,
  type SourceReliabilityTier,
} from './verificationEngine.ts';

export type CurationStatus = 'open' | 'keep_separate' | 'merged' | 'verified';

export interface DuplicateClusterMember {
  id: string;
  topic: string;
  category: string;
  summaryLength: number;
  sourceCount: number;
  reliabilityTier: SourceReliabilityTier;
  reliabilityScore: number;
  verifiedAt: string;
}

export interface DuplicateCluster {
  clusterId: string;
  recommendedPrimaryId: string;
  maxSimilarity: number;
  members: DuplicateClusterMember[];
  mergedSourceCount: number;
  status: CurationStatus;
  note: string;
}

export interface CurationReviewRecord {
  id: string;
  reviewType: string;
  primaryId: string;
  relatedIds: string[];
  status: CurationStatus;
  note: string;
  updatedAt: string;
}

function stableClusterId(memberIds: string[]): string {
  const sorted = [...memberIds].sort().join('|');
  return `cluster-${crypto.createHash('sha1').update(sorted).digest('hex').slice(0, 10)}`;
}

export function listCurationReviews(): CurationReviewRecord[] {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      'SELECT id, review_type, primary_id, related_ids_json, status, note, updated_at FROM knowledge_curation_reviews ORDER BY updated_at DESC',
    )
    .all() as Array<{
    id: string;
    review_type: string;
    primary_id: string;
    related_ids_json: string;
    status: string;
    note: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    reviewType: r.review_type,
    primaryId: r.primary_id,
    relatedIds: (() => {
      try {
        return JSON.parse(r.related_ids_json) as string[];
      } catch {
        return [];
      }
    })(),
    status: (r.status as CurationStatus) || 'open',
    note: r.note,
    updatedAt: r.updated_at,
  }));
}

export function recordCurationDecision(input: {
  id: string;
  reviewType: 'duplicate_cluster' | 'source_verification';
  primaryId: string;
  relatedIds: string[];
  status: CurationStatus;
  note?: string;
  snapshot?: unknown;
}): CurationReviewRecord {
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const cleanNote = (input.note ?? '').trim().slice(0, 600);
  db.prepare(`
    INSERT INTO knowledge_curation_reviews (id, review_type, primary_id, related_ids_json, status, note, snapshot_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      status = excluded.status,
      note = excluded.note,
      primary_id = excluded.primary_id,
      related_ids_json = excluded.related_ids_json,
      snapshot_json = COALESCE(excluded.snapshot_json, knowledge_curation_reviews.snapshot_json),
      updated_at = excluded.updated_at
  `).run(
    input.id,
    input.reviewType,
    input.primaryId,
    JSON.stringify(input.relatedIds),
    input.status,
    cleanNote,
    input.snapshot !== undefined ? JSON.stringify(input.snapshot) : null,
    now,
  );

  return {
    id: input.id,
    reviewType: input.reviewType,
    primaryId: input.primaryId,
    relatedIds: input.relatedIds,
    status: input.status,
    note: cleanNote,
    updatedAt: now,
  };
}

export function buildDuplicateClusters(
  facts: VerifiedFact[],
): DuplicateCluster[] {
  const audit = auditKnowledgeBase(facts);
  if (audit.nearDuplicates.length === 0) return [];

  const factMap = new Map(facts.map((f) => [f.id, f]));
  const adj = new Map<string, Set<string>>();
  const maxSim = new Map<string, number>();

  for (const pair of audit.nearDuplicates) {
    if (!adj.has(pair.factAId)) adj.set(pair.factAId, new Set());
    if (!adj.has(pair.factBId)) adj.set(pair.factBId, new Set());
    adj.get(pair.factAId)!.add(pair.factBId);
    adj.get(pair.factBId)!.add(pair.factAId);
    maxSim.set(pair.factAId, Math.max(maxSim.get(pair.factAId) ?? 0, pair.similarity));
    maxSim.set(pair.factBId, Math.max(maxSim.get(pair.factBId) ?? 0, pair.similarity));
  }

  const reviewMap = new Map(listCurationReviews().map((r) => [r.id, r]));
  const visited = new Set<string>();
  const clusters: DuplicateCluster[] = [];

  for (const startId of adj.keys()) {
    if (visited.has(startId)) continue;
    const queue = [startId];
    const comp: string[] = [];
    visited.add(startId);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const next of adj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (comp.length < 2) continue;

    const members: DuplicateClusterMember[] = comp
      .map((id) => factMap.get(id))
      .filter((f): f is VerifiedFact => Boolean(f))
      .map((f) => {
        const rel = assessSourceReliability(f.sourceUrls);
        return {
          id: f.id,
          topic: f.topic,
          category: f.category,
          summaryLength: f.summary.length,
          sourceCount: f.sourceUrls.length,
          reliabilityTier: rel.tier,
          reliabilityScore: rel.score,
          verifiedAt: f.verifiedAt,
        };
      })
      .sort(
        (a, b) =>
          b.reliabilityScore - a.reliabilityScore ||
          b.sourceCount - a.sourceCount ||
          b.summaryLength - a.summaryLength ||
          b.verifiedAt.localeCompare(a.verifiedAt),
      );

    if (members.length < 2) continue;

    const uniqueUrls = new Set<string>();
    for (const m of members) {
      const f = factMap.get(m.id);
      for (const u of f?.sourceUrls ?? []) uniqueUrls.add(u);
    }

    const clusterId = stableClusterId(members.map((m) => m.id));
    const existing = reviewMap.get(clusterId);

    clusters.push({
      clusterId,
      recommendedPrimaryId: members[0].id,
      maxSimilarity: Math.max(...members.map((m) => maxSim.get(m.id) ?? 0)),
      members,
      mergedSourceCount: uniqueUrls.size,
      status: existing?.status ?? 'open',
      note: existing?.note ?? '',
    });
  }

  return clusters.sort((a, b) => b.members.length - a.members.length || b.maxSimilarity - a.maxSimilarity);
}

/**
 * Safely merges a duplicate cluster by consolidating all unique source URLs and
 * titles into the chosen primary fact, archiving full snapshots of superseded
 * facts inside SQLite `knowledge_curation_reviews`, and returning the list of
 * superseded IDs to remove from active retrieval.
 */
export function mergeClusterPreserveProvenance(input: {
  facts: VerifiedFact[];
  clusterId: string;
  primaryId?: string;
  note?: string;
  onSaveFact: (fact: VerifiedFact) => void;
  onRemoveFact: (id: string) => void;
}): {
  mergedPrimary: VerifiedFact;
  archivedIds: string[];
  totalProvenanceUrls: number;
} {
  const clusters = buildDuplicateClusters(input.facts);
  const cluster = clusters.find((c) => c.clusterId === input.clusterId);
  if (!cluster) {
    throw new Error('Duplicate cluster not found.');
  }

  const chosenPrimaryId =
    input.primaryId && cluster.members.some((m) => m.id === input.primaryId)
      ? input.primaryId
      : cluster.recommendedPrimaryId;

  const memberFacts = cluster.members
    .map((m) => input.facts.find((f) => f.id === m.id))
    .filter((f): f is VerifiedFact => Boolean(f));

  const primary = memberFacts.find((f) => f.id === chosenPrimaryId);
  if (!primary) {
    throw new Error('Primary fact not found in cluster.');
  }

  const secondaries = memberFacts.filter((f) => f.id !== chosenPrimaryId);
  const urlToTitle = new Map<string, string>();
  for (const f of memberFacts) {
    for (let i = 0; i < f.sourceUrls.length; i += 1) {
      const url = f.sourceUrls[i];
      if (url && !urlToTitle.has(url)) {
        urlToTitle.set(url, f.sourceTitles[i] || f.topic);
      }
    }
  }

  // Prefer richest summary if primary is shorter than a secondary from same/higher tier
  const bestSummaryFact = [...memberFacts].sort(
    (a, b) => b.summary.length - a.summary.length,
  )[0];
  const mergedSummary =
    primary.summary.length >= 280
      ? primary.summary
      : bestSummaryFact.summary;

  const now = new Date().toISOString();
  const mergedPrimary: VerifiedFact = {
    ...primary,
    summary: mergedSummary,
    sourceUrls: Array.from(urlToTitle.keys()),
    sourceTitles: Array.from(urlToTitle.values()),
    confidence: Math.max(...memberFacts.map((f) => f.confidence || 0.9)),
    updatedAt: now,
  };

  // Archive full snapshot before removing secondary facts (strip giant float arrays from audit log)
  const archiveSnapshot = secondaries.map((f) => ({
    ...f,
    embedding: undefined,
  }));

  recordCurationDecision({
    id: cluster.clusterId,
    reviewType: 'duplicate_cluster',
    primaryId: mergedPrimary.id,
    relatedIds: secondaries.map((f) => f.id),
    status: 'merged',
    note: input.note || `Merged ${secondaries.length} overlapping entries while preserving ${urlToTitle.size} unique sources.`,
    snapshot: archiveSnapshot,
  });

  input.onSaveFact(mergedPrimary);
  for (const sec of secondaries) {
    input.onRemoveFact(sec.id);
  }

  return {
    mergedPrimary: { ...mergedPrimary, embedding: undefined },
    archivedIds: secondaries.map((f) => f.id),
    totalProvenanceUrls: urlToTitle.size,
  };
}
