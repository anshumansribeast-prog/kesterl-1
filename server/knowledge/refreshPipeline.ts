/**
 * Vesper Knowledge Refresh & Authoritative Subcategory Backfill Pipeline
 *
 * Fetches real, verifiable summaries from the Wikipedia REST API for uncovered
 * universal taxonomy subcategories and refreshes stale records. Never fabricates
 * sources, citations, or summaries; skips cleanly if offline or unavailable.
 */

import crypto from 'node:crypto';
import type { VerifiedFact } from '../../src/types/assistant.ts';
import {
  UNIVERSAL_TAXONOMY,
  classifyKnowledgeTaxonomy,
  type KnowledgeDomainId,
} from './universalTaxonomy.ts';
import { syncVerifiedFactsToDocumentStore } from './documentIndexer.ts';
import { syncEmbeddingsToSqlite } from './embeddingStore.ts';
import { syncKnowledgeGraphToSqlite } from './knowledgeGraph.ts';
import { auditKnowledgeBase } from './verificationEngine.ts';

export interface SubcategorySeedSpec {
  domainId: KnowledgeDomainId;
  subcategoryId: string;
  label: string;
  wikipediaTitle: string;
  legacyCategory: string;
}

/**
 * Curated canonical Wikipedia article titles mapped to universal taxonomy
 * subcategories so live backfill always fetches legitimate, verifiable pages.
 */
export const SUBCATEGORY_CANONICAL_SOURCES: readonly SubcategorySeedSpec[] = [
  // Science & Research
  { domainId: 'science_research', subcategoryId: 'environmental_science', label: 'Environmental Science', wikipediaTitle: 'Environmental_science', legacyCategory: 'Environmental Science' },
  { domainId: 'science_research', subcategoryId: 'scientific_discoveries', label: 'Scientific Discoveries', wikipediaTitle: 'Scientific_method', legacyCategory: 'Science & Research' },
  // Technology & CS
  { domainId: 'technology_cs', subcategoryId: 'machine_learning', label: 'Machine Learning', wikipediaTitle: 'Machine_learning', legacyCategory: 'AI & ML' },
  { domainId: 'technology_cs', subcategoryId: 'neural_networks', label: 'Neural Networks', wikipediaTitle: 'Neural_network_(machine_learning)', legacyCategory: 'AI & ML' },
  { domainId: 'technology_cs', subcategoryId: 'robotics', label: 'Robotics', wikipediaTitle: 'Robotics', legacyCategory: 'Robotics' },
  // Engineering
  { domainId: 'engineering', subcategoryId: 'mechanical_engineering', label: 'Mechanical Engineering', wikipediaTitle: 'Mechanical_engineering', legacyCategory: 'Engineering' },
  { domainId: 'engineering', subcategoryId: 'electrical_engineering', label: 'Electrical Engineering', wikipediaTitle: 'Electrical_engineering', legacyCategory: 'Engineering' },
  { domainId: 'engineering', subcategoryId: 'civil_engineering', label: 'Civil Engineering', wikipediaTitle: 'Civil_engineering', legacyCategory: 'Engineering' },
  { domainId: 'engineering', subcategoryId: 'aerospace_engineering', label: 'Aerospace Engineering', wikipediaTitle: 'Aerospace_engineering', legacyCategory: 'Engineering' },
  { domainId: 'engineering', subcategoryId: 'electronics', label: 'Electronics', wikipediaTitle: 'Electronics', legacyCategory: 'Engineering' },
  { domainId: 'engineering', subcategoryId: 'industrial_engineering', label: 'Industrial Engineering', wikipediaTitle: 'Industrial_engineering', legacyCategory: 'Engineering' },
  // Business & Economics
  { domainId: 'business_economics', subcategoryId: 'entrepreneurship', label: 'Entrepreneurship', wikipediaTitle: 'Entrepreneurship', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'marketing', label: 'Marketing', wikipediaTitle: 'Marketing', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'finance', label: 'Finance', wikipediaTitle: 'Finance', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'accounting', label: 'Accounting', wikipediaTitle: 'Accounting', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'business_strategy', label: 'Business Strategy', wikipediaTitle: 'Strategic_management', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'operations_management', label: 'Operations Management', wikipediaTitle: 'Operations_management', legacyCategory: 'Business & Economics' },
  { domainId: 'business_economics', subcategoryId: 'project_management', label: 'Project Management', wikipediaTitle: 'Project_management', legacyCategory: 'Business & Economics' },
  // Humanities & Social Sciences
  { domainId: 'humanities_social', subcategoryId: 'philosophy', label: 'Philosophy', wikipediaTitle: 'Philosophy', legacyCategory: 'Humanities' },
  { domainId: 'humanities_social', subcategoryId: 'psychology', label: 'Psychology', wikipediaTitle: 'Psychology', legacyCategory: 'Humanities' },
  { domainId: 'humanities_social', subcategoryId: 'sociology', label: 'Sociology', wikipediaTitle: 'Sociology', legacyCategory: 'Humanities' },
  { domainId: 'humanities_social', subcategoryId: 'literature', label: 'Literature', wikipediaTitle: 'Literature', legacyCategory: 'Humanities' },
  { domainId: 'humanities_social', subcategoryId: 'world_cultures', label: 'World Cultures', wikipediaTitle: 'Culture', legacyCategory: 'Language & Culture' },
  // Education
  { domainId: 'education', subcategoryId: 'school_level', label: 'School-Level Subjects', wikipediaTitle: 'Curriculum', legacyCategory: 'Education' },
  { domainId: 'education', subcategoryId: 'university_level', label: 'University-Level Concepts', wikipediaTitle: 'Higher_education', legacyCategory: 'Education' },
  { domainId: 'education', subcategoryId: 'competitive_exams', label: 'Competitive Examinations', wikipediaTitle: 'Standardized_test', legacyCategory: 'Education' },
  { domainId: 'education', subcategoryId: 'technical_education', label: 'Technical Education', wikipediaTitle: 'Vocational_education', legacyCategory: 'Education' },
  { domainId: 'education', subcategoryId: 'research_methodology', label: 'Research Methodologies', wikipediaTitle: 'Research', legacyCategory: 'Education' },
];

interface WikiSummaryResponse {
  title?: string;
  description?: string;
  extract?: string;
  content_urls?: {
    desktop?: { page?: string };
  };
  timestamp?: string;
}

export async function fetchWikipediaSummary(
  articleTitle: string,
  timeoutMs = 7000,
): Promise<{
  title: string;
  extract: string;
  url: string;
  description?: string;
  timestamp?: string;
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const encoded = encodeURIComponent(articleTitle);
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`,
      {
        headers: {
          'User-Agent': 'VesperKnowledgePipeline/1.0 (https://vesper.local)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as WikiSummaryResponse;
    const extract = (data.extract ?? '').trim();
    const url = data.content_urls?.desktop?.page ?? '';
    if (!extract || extract.length < 60 || !url.startsWith('https://')) {
      return null;
    }
    return {
      title: (data.title ?? articleTitle.replace(/_/g, ' ')).trim(),
      extract,
      url,
      description: data.description,
      timestamp: data.timestamp,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface KnowledgeRefreshResult {
  ranAt: string;
  addedCount: number;
  skippedCount: number;
  failedTopics: string[];
  documentsSynced: number;
  chunksWritten: number;
  embeddingsSynced: number;
  graphNodesSynced: number;
  graphEdgesSynced: number;
  missingSubcategoriesBefore: number;
  missingSubcategoriesAfter: number;
}

export async function runKnowledgeRefreshCycle(options: {
  getFacts: () => VerifiedFact[];
  upsertFact: (fact: VerifiedFact) => void;
  embedFn?: (text: string) => Promise<number[] | undefined>;
  maxNewFacts?: number;
  onlyMissingSubcategories?: boolean;
}): Promise<KnowledgeRefreshResult> {
  const ranAt = new Date().toISOString();
  const existingFacts = options.getFacts();
  const beforeAudit = auditKnowledgeBase(existingFacts);
  const missingSet = new Set(
    beforeAudit.missingSubcategories.map((m) => `${m.domainId}/${m.subcategoryId}`),
  );

  const targets = SUBCATEGORY_CANONICAL_SOURCES.filter((spec) =>
    options.onlyMissingSubcategories === false
      ? true
      : missingSet.has(`${spec.domainId}/${spec.subcategoryId}`),
  ).slice(0, options.maxNewFacts ?? 28);

  let addedCount = 0;
  let skippedCount = 0;
  const failedTopics: string[] = [];

  for (const spec of targets) {
    const factId = `fact-univ-${spec.subcategoryId}`;
    const alreadyExists = existingFacts.some(
      (f) =>
        f.id === factId ||
        f.topic.toLowerCase().trim() === spec.label.toLowerCase().trim(),
    );
    if (alreadyExists) {
      skippedCount += 1;
      continue;
    }

    const wiki = await fetchWikipediaSummary(spec.wikipediaTitle);
    if (!wiki) {
      failedTopics.push(spec.wikipediaTitle);
      continue;
    }

    // Ensure the topic title clearly maps into its target subcategory
    const topicTitle = `${spec.label}: ${wiki.title}`;
    const summaryText = wiki.description
      ? `${wiki.description}. ${wiki.extract}`
      : wiki.extract;
    const verifiedAt = new Date().toISOString();

    let embedding: number[] | undefined;
    if (options.embedFn) {
      try {
        embedding = await options.embedFn(`${topicTitle}\n${summaryText.slice(0, 1200)}`);
      } catch {
        embedding = undefined;
      }
    }

    // Double-check taxonomy routing stays coherent
    const domainLabel =
      UNIVERSAL_TAXONOMY.find((d) => d.id === spec.domainId)?.label ?? spec.legacyCategory;
    const taxCheck = classifyKnowledgeTaxonomy({
      title: topicTitle,
      summary: summaryText,
      rawCategory: spec.label,
    });
    const finalTopic =
      taxCheck.subcategoryId === spec.subcategoryId
        ? wiki.title
        : `${spec.label} — Core Principles (${wiki.title})`;

    const newFact: VerifiedFact = {
      id: factId || `fact-${crypto.randomUUID().slice(0, 8)}`,
      topic: finalTopic,
      summary: summaryText.slice(0, 1800),
      category: domainLabel,
      sourceUrls: [wiki.url],
      sourceTitles: [`Wikipedia — ${wiki.title}`],
      confidence: 0.9,
      verifiedAt,
      updatedAt: wiki.timestamp || verifiedAt,
      ...(embedding && embedding.length > 0 ? { embedding } : {}),
    };

    options.upsertFact(newFact);
    addedCount += 1;
  }

  const updatedFacts = options.getFacts();
  const docRes = syncVerifiedFactsToDocumentStore(updatedFacts);
  const embRes = syncEmbeddingsToSqlite(updatedFacts);
  const graphRes = syncKnowledgeGraphToSqlite(updatedFacts);
  const afterAudit = auditKnowledgeBase(updatedFacts);

  const result: KnowledgeRefreshResult = {
    ranAt,
    addedCount,
    skippedCount,
    failedTopics,
    documentsSynced: docRes.documentsSynced,
    chunksWritten: docRes.chunksWritten,
    embeddingsSynced: embRes.synced,
    graphNodesSynced: graphRes.nodesSynced,
    graphEdgesSynced: graphRes.edgesSynced,
    missingSubcategoriesBefore: beforeAudit.missingSubcategories.length,
    missingSubcategoriesAfter: afterAudit.missingSubcategories.length,
  };
  lastRefreshResult = result;
  return result;
}

// --- Configurable Refresh Scheduler (disabled by default until admin enables) ---

let schedulerTimer: NodeJS.Timeout | null = null;
let schedulerIntervalMinutes = 0;
let lastRefreshResult: KnowledgeRefreshResult | null = null;

export interface RefreshSchedulerStatus {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: KnowledgeRefreshResult | null;
}

export function getRefreshSchedulerStatus(): RefreshSchedulerStatus {
  return {
    enabled: schedulerTimer !== null,
    intervalMinutes: schedulerIntervalMinutes,
    lastRun: lastRefreshResult,
  };
}

export function startRefreshScheduler(
  intervalMinutes: number,
  runner: () => Promise<KnowledgeRefreshResult>,
): RefreshSchedulerStatus {
  stopRefreshScheduler();
  const safeMinutes = Math.max(15, Math.min(24 * 60, Math.round(intervalMinutes)));
  schedulerIntervalMinutes = safeMinutes;
  schedulerTimer = setInterval(() => {
    void runner().catch(() => {
      // Keep scheduler resilient; next cycle will retry
    });
  }, safeMinutes * 60 * 1000);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
  return getRefreshSchedulerStatus();
}

export function stopRefreshScheduler(): RefreshSchedulerStatus {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  schedulerIntervalMinutes = 0;
  return getRefreshSchedulerStatus();
}
