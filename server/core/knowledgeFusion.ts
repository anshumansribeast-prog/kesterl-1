/**
 * Vesper Core — Knowledge Fusion Engine (Project Vesper Feature D)
 *
 * Combines heterogeneous knowledge sources seamlessly:
 *   - Internal verified knowledge records
 *   - Uploaded owner documents
 *   - Active project continuity specs & architecture
 *   - External live research / web sources
 *   - Past conversation & user memory context
 *
 * Evaluates every fused source for source kind, reliability tier, recency/publication date,
 * relevance, and cross-source contradictions — explicitly rejecting "largest dataset wins" bias.
 */

import type { GroundingSource } from '../../src/types/assistant.ts';
import type { KnowledgeChunk } from '../contextRetrieval.ts';
import { synthesizeAcrossDocuments } from '../knowledge/documentSynthesis.ts';
import type { VesperCoreModule } from './contracts.ts';

export type FusedSourceKind =
  | 'verified_fact'
  | 'uploaded_document'
  | 'project_doc'
  | 'web_research'
  | 'user_memory'
  | 'past_conversation';

export type FusedReliabilityTier = 'high' | 'medium' | 'low';

export interface FusedKnowledgeItem {
  id: string;
  title: string;
  sourceKind: FusedSourceKind;
  reliability: FusedReliabilityTier;
  relevanceScore: number;
  publishedOrUpdatedAt?: string;
  url?: string;
  excerpt: string;
}

export interface KnowledgeFusionReport {
  items: FusedKnowledgeItem[];
  sourceKindsPresent: FusedSourceKind[];
  contradictions: string[];
  coverageGaps: string[];
  freshnessNotice?: string;
  directiveBlock: string;
}

const TRUSTED_PRIMARY_DOMAINS =
  /(?:wikipedia\.org|developer\.mozilla\.org|docs\.|nodejs\.org|react\.dev|typescriptlang\.org|postgresql\.org|arxiv\.org|nih\.gov|who\.int|nasa\.gov|isro\.gov\.in|w3\.org|rfc-editor\.org|github\.com)/i;

function classifyWebReliability(uri: string): FusedReliabilityTier {
  if (!uri) return 'low';
  if (TRUSTED_PRIMARY_DOMAINS.test(uri)) return 'high';
  return 'medium';
}

function mapChunkReliability(chunk: KnowledgeChunk): FusedReliabilityTier {
  if (chunk.reliabilityTier === 'tier_1_primary') {
    return 'high';
  }
  if (chunk.reliabilityTier === 'tier_2_official_docs' || (chunk.sourceType === 'verified_fact' && chunk.score >= 0.55)) {
    return 'high';
  }
  if (chunk.sourceType === 'knowledge_document' || chunk.score >= 0.42) {
    return 'medium';
  }
  return 'low';
}

function reliabilityWeight(tier: FusedReliabilityTier): number {
  if (tier === 'high') return 0.22;
  if (tier === 'medium') return 0.12;
  return 0.03;
}

export function fuseKnowledgeSources(input: {
  query: string;
  chunks: KnowledgeChunk[];
  webSources: GroundingSource[];
  memoryNotesCount?: number;
  hasProjectContext?: boolean;
  hasPastConversationContext?: boolean;
}): KnowledgeFusionReport {
  const items: FusedKnowledgeItem[] = [];

  for (const chunk of input.chunks) {
    const sourceKind: FusedSourceKind =
      chunk.sourceType === 'knowledge_document'
        ? 'uploaded_document'
        : chunk.sourceType === 'project_profile'
          ? 'project_doc'
          : 'verified_fact';
    items.push({
      id: chunk.id,
      title: chunk.title,
      sourceKind,
      reliability: mapChunkReliability(chunk),
      relevanceScore: Number(chunk.score.toFixed(3)),
      publishedOrUpdatedAt: chunk.verifiedAt,
      url: chunk.sourceUrl,
      excerpt: chunk.text.slice(0, 260),
    });
  }

  for (let i = 0; i < input.webSources.length; i += 1) {
    const src = input.webSources[i];
    if (!src?.uri) continue;
    const reliability = classifyWebReliability(src.uri);
    items.push({
      id: `web-src-${i}`,
      title: src.title || src.uri,
      sourceKind: 'web_research',
      reliability,
      relevanceScore: reliability === 'high' ? 0.82 : 0.65,
      publishedOrUpdatedAt: src.publishedAt || src.fetchedAt,
      url: src.uri,
      excerpt: `External reference: ${src.title || src.uri}`,
    });
  }

  // Sort by combined reliability + relevance (quality beats raw volume)
  items.sort(
    (a, b) =>
      b.relevanceScore + reliabilityWeight(b.reliability) - (a.relevanceScore + reliabilityWeight(a.reliability)),
  );

  const docSynthesis = synthesizeAcrossDocuments({
    query: input.query,
    chunks: input.chunks,
  });

  const contradictions = [...(docSynthesis?.contradictions ?? [])];
  const coverageGaps = [...(docSynthesis?.gaps ?? [])];

  // Check if a time-sensitive query relies solely on older undated knowledge items
  const timeSensitive = /\b(today|latest|current|price|release|version|2025|2026|2027|news)\b/i.test(
    input.query,
  );
  const datedCount = items.filter((item) => Boolean(item.publishedOrUpdatedAt)).length;
  let freshnessNotice: string | undefined;
  if (timeSensitive && input.webSources.length === 0) {
    freshnessNotice =
      'Time-sensitive query answered without live external citations; verify current real-world state before treating dates/figures as final.';
  } else if (timeSensitive && items.length > 0 && datedCount === 0) {
    freshnessNotice = 'Matched sources do not carry explicit publication timestamps; verify latest date.';
  }

  const kindsSet = new Set<FusedSourceKind>(items.map((i) => i.sourceKind));
  if ((input.memoryNotesCount ?? 0) > 0) kindsSet.add('user_memory');
  if (input.hasProjectContext) kindsSet.add('project_doc');
  if (input.hasPastConversationContext) kindsSet.add('past_conversation');
  const sourceKindsPresent = Array.from(kindsSet);

  const directiveLines: string[] = [];
  if (items.length > 0 || contradictions.length > 0 || freshnessNotice) {
    directiveLines.push('[VESPER KNOWLEDGE FUSION MATRIX]');
    for (const item of items.slice(0, 6)) {
      const dateStr = item.publishedOrUpdatedAt ? ` | date: ${item.publishedOrUpdatedAt.slice(0, 10)}` : '';
      directiveLines.push(
        `- [${item.sourceKind} | reliability=${item.reliability} | relevance=${Math.round(item.relevanceScore * 100)}%${dateStr}] ${item.title}`,
      );
    }
    if (contradictions.length > 0) {
      directiveLines.push(`- CONTRADICTIONS DETECTED: ${contradictions.join(' | ')}`);
    }
    if (freshnessNotice) {
      directiveLines.push(`- RECENCY NOTICE: ${freshnessNotice}`);
    }
    directiveLines.push(
      '- Prioritize high-reliability and primary dated evidence over unverified volume; disclose contradictions openly if found.',
    );
  }

  return {
    items: items.slice(0, 10),
    sourceKindsPresent,
    contradictions,
    coverageGaps,
    freshnessNotice,
    directiveBlock: directiveLines.join('\n'),
  };
}

export const knowledgeFusionModule: VesperCoreModule = {
  id: 'vesper-knowledge-fusion',
  name: 'Vesper Knowledge Fusion Engine',
  version: '2.0.0',
  category: 'knowledge',
  capabilities: [
    'multi_source_attribution',
    'reliability_weighted_ranking',
    'freshness_and_recency_tracking',
    'cross_source_contradiction_detection',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Knowledge fusion across verified records, uploads, projects, memories, and web sources active.',
    checkedAt: new Date().toISOString(),
  }),
};
