/**
 * Vesper Core — Multi-Layer Memory Engine (Phase 2C)
 *
 * Manages 6 distinct memory layers:
 *   1. short_term    — recent conversational turns
 *   2. long_term     — lasting user preferences & facts
 *   3. project       — project specs, stack, & decisions
 *   4. contextual    — current active task/topic context
 *   5. knowledge     — distilled reference facts
 *   6. session       — ephemeral session state (expires automatically)
 *
 * Enforces relevance scoring with recency decay, Jaccard near-duplicate
 * deduplication, TTL expiration policies, conflict resolution, and
 * token-budgeted context compression.
 */

import type { MemoryNote } from '../../src/types/assistant.ts';
import type { VesperCoreModule } from './contracts.ts';

export type MemoryLayer =
  | 'short_term'
  | 'long_term'
  | 'project'
  | 'contextual'
  | 'knowledge'
  | 'session';

export interface LayeredMemoryEntry {
  id: string;
  ownerId: string;
  layer: MemoryLayer;
  content: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  importance: number; // 0..1
  accessCount: number;
  conflictKey?: string;
  projectId?: string;
}

export const DEFAULT_LAYER_TTL_MS: Record<MemoryLayer, number | null> = {
  short_term: 6 * 60 * 60 * 1000, // 6 hours
  session: 24 * 60 * 60 * 1000, // 24 hours
  contextual: 7 * 24 * 60 * 60 * 1000, // 7 days
  project: null, // persistent until deleted
  long_term: null, // persistent until superseded
  knowledge: null, // persistent until re-indexed
};

function tokenizeNormalized(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenizeNormalized(a);
  const setB = tokenizeNormalized(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function inferMemoryLayerFromCategory(category: MemoryNote['category']): MemoryLayer {
  switch (category) {
    case 'project':
      return 'project';
    case 'identity':
    case 'preference':
    case 'goal':
      return 'long_term';
    default:
      return 'contextual';
  }
}

export function inferConflictKey(content: string): string | undefined {
  const lower = content.trim().toLowerCase();
  if (lower.startsWith("user's name is ")) return 'identity:name';
  if (lower.startsWith('user is based in ')) return 'identity:location';
  const favMatch = lower.match(/^user's favorite\s+([a-z ]{2,24})\s+is\s+/);
  if (favMatch?.[1]) return `preference:favorite:${favMatch[1].trim()}`;
  return undefined;
}

export function mapMemoryNotesToLayers(notes: MemoryNote[]): LayeredMemoryEntry[] {
  return notes.map((n) => ({
    id: n.id,
    ownerId: n.ownerId,
    layer: inferMemoryLayerFromCategory(n.category),
    content: n.content,
    category: n.category,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
    importance: n.category === 'identity' ? 0.95 : n.category === 'project' ? 0.85 : 0.7,
    accessCount: 0,
    conflictKey: inferConflictKey(n.content),
  }));
}

export function pruneExpiredMemories(
  entries: LayeredMemoryEntry[],
  nowMs = Date.now(),
): { active: LayeredMemoryEntry[]; expiredCount: number } {
  const active: LayeredMemoryEntry[] = [];
  let expiredCount = 0;
  for (const entry of entries) {
    const explicitExp = entry.expiresAt ? Date.parse(entry.expiresAt) : NaN;
    if (Number.isFinite(explicitExp) && explicitExp <= nowMs) {
      expiredCount += 1;
      continue;
    }
    const layerTtl = DEFAULT_LAYER_TTL_MS[entry.layer];
    if (layerTtl !== null && !entry.expiresAt) {
      const updatedMs = Date.parse(entry.updatedAt) || Date.parse(entry.createdAt) || nowMs;
      if (nowMs - updatedMs > layerTtl) {
        expiredCount += 1;
        continue;
      }
    }
    active.push(entry);
  }
  return { active, expiredCount };
}

export function deduplicateAndCheckConsistency(
  entries: LayeredMemoryEntry[],
  similarityThreshold = 0.78,
): { consolidated: LayeredMemoryEntry[]; duplicatesRemoved: number; conflictsResolved: number } {
  // Process newest first so fresher records win conflict & near-duplicate resolution
  const sorted = [...entries].sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0),
  );

  const kept: LayeredMemoryEntry[] = [];
  const seenConflictKeys = new Set<string>();
  let duplicatesRemoved = 0;
  let conflictsResolved = 0;

  for (const entry of sorted) {
    const conflictKey = entry.conflictKey ?? inferConflictKey(entry.content);
    if (conflictKey) {
      const scopedKey = `${entry.ownerId}::${conflictKey}`;
      if (seenConflictKeys.has(scopedKey)) {
        conflictsResolved += 1;
        continue;
      }
      seenConflictKeys.add(scopedKey);
    }

    const isDup = kept.some(
      (k) =>
        k.ownerId === entry.ownerId &&
        k.layer === entry.layer &&
        (k.content.trim().toLowerCase() === entry.content.trim().toLowerCase() ||
          jaccardSimilarity(k.content, entry.content) >= similarityThreshold),
    );
    if (isDup) {
      duplicatesRemoved += 1;
      continue;
    }

    kept.push(entry);
  }

  return { consolidated: kept, duplicatesRemoved, conflictsResolved };
}

export function scoreMemoryRelevance(
  entry: LayeredMemoryEntry,
  query: string,
  nowMs = Date.now(),
): number {
  const qTokens = tokenizeNormalized(query);
  const mTokens = tokenizeNormalized(entry.content);
  let overlap = 0;
  for (const t of qTokens) {
    if (mTokens.has(t)) overlap += 1;
  }
  const lexical = qTokens.size > 0 ? overlap / qTokens.size : 0;
  const ageDays = Math.max(0, (nowMs - (Date.parse(entry.updatedAt) || nowMs)) / (24 * 60 * 60 * 1000));
  const recencyDecay = Math.exp(-ageDays / 45); // Gentle 45-day half-life decay
  const layerBoost =
    entry.layer === 'long_term' ? 0.25 : entry.layer === 'project' ? 0.2 : entry.layer === 'short_term' ? 0.15 : 0.1;

  return Number((lexical * 0.5 + entry.importance * 0.25 + recencyDecay * 0.15 + layerBoost).toFixed(4));
}

export function compressMemoriesToBudget(
  entries: LayeredMemoryEntry[],
  query: string,
  maxTokens = 600,
  nowMs = Date.now(),
): {
  selected: LayeredMemoryEntry[];
  formattedBlock: string;
  estimatedTokens: number;
  droppedCount: number;
  expiredCount: number;
  duplicatesRemoved: number;
  conflictsResolved: number;
} {
  const pruned = pruneExpiredMemories(entries, nowMs);
  const deduped = deduplicateAndCheckConsistency(pruned.active);

  const ranked = deduped.consolidated
    .map((entry) => ({
      entry,
      score: scoreMemoryRelevance(entry, query, nowMs),
    }))
    .sort((a, b) => b.score - a.score);

  const selected: LayeredMemoryEntry[] = [];
  const lines: string[] = [];
  let usedTokens = 0;

  for (const item of ranked) {
    const line = `- [${item.entry.layer}/${item.entry.category}] ${item.entry.content.trim()}`;
    const tokens = estimateTokens(line);
    if (usedTokens + tokens > maxTokens && selected.length > 0) {
      continue;
    }
    selected.push(item.entry);
    lines.push(line);
    usedTokens += tokens;
    if (usedTokens >= maxTokens) break;
  }

  return {
    selected,
    formattedBlock: lines.join('\n'),
    estimatedTokens: usedTokens,
    droppedCount: Math.max(0, deduped.consolidated.length - selected.length),
    expiredCount: pruned.expiredCount,
    duplicatesRemoved: deduped.duplicatesRemoved,
    conflictsResolved: deduped.conflictsResolved,
  };
}

export interface MemoryConflictAlert {
  conflictKey: string;
  newerNoteId: string;
  newerContent: string;
  olderNoteId: string;
  olderContent: string;
}

export function detectMemoryConflicts(notes: MemoryNote[]): MemoryConflictAlert[] {
  const sorted = [...notes].sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0),
  );
  const newestByKey = new Map<string, MemoryNote>();
  const conflicts: MemoryConflictAlert[] = [];

  for (const note of sorted) {
    const key = inferConflictKey(note.content);
    if (!key) continue;
    const scopedKey = `${note.ownerId}::${key}`;
    const existing = newestByKey.get(scopedKey);
    if (!existing) {
      newestByKey.set(scopedKey, note);
      continue;
    }
    if (existing.content.trim().toLowerCase() !== note.content.trim().toLowerCase()) {
      conflicts.push({
        conflictKey: key,
        newerNoteId: existing.id,
        newerContent: existing.content,
        olderNoteId: note.id,
        olderContent: note.content,
      });
    }
  }
  return conflicts;
}

export function searchMemoryNotes(
  notes: MemoryNote[],
  query: string,
  limit = 12,
): MemoryNote[] {
  const q = query.trim().toLowerCase();
  if (!q) return notes.slice(0, limit);
  const layered = mapMemoryNotesToLayers(notes);
  const byId = new Map(notes.map((n) => [n.id, n]));
  return layered
    .map((entry) => ({
      id: entry.id,
      score:
        (entry.content.toLowerCase().includes(q) ? 1 : 0) +
        scoreMemoryRelevance(entry, query),
    }))
    .filter((item) => item.score > 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => byId.get(item.id)!)
    .filter(Boolean);
}

export const memoryLayersModule: VesperCoreModule = {
  id: 'vesper-memory-engine',
  name: 'Vesper Multi-Layer Memory Engine',
  version: '2.0.0',
  category: 'memory',
  capabilities: [
    'six_layer_taxonomy',
    'jaccard_deduplication',
    'ttl_expiration_policy',
    'conflict_resolution',
    'relevance_decay_scoring',
    'context_compression',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: '6-layer memory scoring, dedup, expiration, and context compression active.',
    checkedAt: new Date().toISOString(),
  }),
};
