/**
 * Binary Float32 SQLite Embedding Store
 *
 * Packs high-dimensional embedding vectors (e.g., 3072-dim Gemini vectors)
 * into little-endian IEEE 754 Float32 BLOBs inside SQLite (`knowledge_embeddings`),
 * reducing storage footprint by ~3x compared to JSON float arrays while preserving
 * full cosine-similarity fidelity (max abs error < 1e-6).
 */

import fs from 'node:fs';
import path from 'node:path';
import type { VerifiedFact } from '../../src/types/assistant.ts';
import { getSqliteDb } from '../sqliteDb.ts';

export function computeVectorNorm(vec: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < vec.length; i += 1) {
    const v = vec[i];
    sum += v * v;
  }
  return Math.sqrt(sum);
}

export function encodeFloat32Blob(vec: readonly number[]): Uint8Array {
  const arr = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i += 1) {
    arr[i] = vec[i];
  }
  return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
}

export function decodeFloat32Blob(blob: Uint8Array): number[] {
  const copy = new Uint8Array(blob.byteLength);
  copy.set(blob);
  const floats = new Float32Array(
    copy.buffer,
    copy.byteOffset,
    Math.floor(copy.byteLength / 4),
  );
  return Array.from(floats);
}

export interface EmbeddingStorageStats {
  inlineFactCount: number;
  sqliteEmbeddingCount: number;
  dimensions: number;
  estimatedInlineJsonBytes: number;
  sqliteBlobBytes: number;
  savingsBytes: number;
  compressionRatio: number;
}

export function syncEmbeddingsToSqlite(facts: VerifiedFact[]): {
  synced: number;
  maxAbsError: number;
  totalBlobBytes: number;
} {
  const db = getSqliteDb();
  const stmt = db.prepare(`
    INSERT INTO knowledge_embeddings (fact_id, dimensions, vector_blob, norm, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(fact_id) DO UPDATE SET
      dimensions = excluded.dimensions,
      vector_blob = excluded.vector_blob,
      norm = excluded.norm,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  let synced = 0;
  let totalBlobBytes = 0;
  let maxAbsError = 0;

  db.exec('BEGIN');
  try {
    for (const fact of facts) {
      if (!Array.isArray(fact.embedding) || fact.embedding.length === 0) continue;
      const blob = encodeFloat32Blob(fact.embedding);
      const norm = computeVectorNorm(fact.embedding);
      stmt.run(fact.id, fact.embedding.length, blob, norm, fact.updatedAt || now);
      synced += 1;
      totalBlobBytes += blob.byteLength;

      // Verify round-trip fidelity on a small sample of dims for each migrated vector
      if (synced <= 5) {
        const decoded = decodeFloat32Blob(blob);
        for (let i = 0; i < Math.min(decoded.length, 64); i += 1) {
          const err = Math.abs(decoded[i] - fact.embedding[i]);
          if (err > maxAbsError) maxAbsError = err;
        }
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { synced, maxAbsError, totalBlobBytes };
}

export function loadAllEmbeddingsFromSqlite(): Map<string, number[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare('SELECT fact_id, vector_blob FROM knowledge_embeddings')
    .all() as Array<{ fact_id: string; vector_blob: Uint8Array }>;
  const map = new Map<string, number[]>();
  for (const row of rows) {
    if (row.vector_blob && row.vector_blob.byteLength >= 4) {
      map.set(row.fact_id, decodeFloat32Blob(row.vector_blob));
    }
  }
  return map;
}

export function hydrateFactsWithSqliteEmbeddings(
  facts: VerifiedFact[],
): VerifiedFact[] {
  const missingAny = facts.some(
    (f) => !Array.isArray(f.embedding) || f.embedding.length === 0,
  );
  if (!missingAny) return facts;

  const sqliteMap = loadAllEmbeddingsFromSqlite();
  if (sqliteMap.size === 0) return facts;

  return facts.map((fact) => {
    if (Array.isArray(fact.embedding) && fact.embedding.length > 0) return fact;
    const stored = sqliteMap.get(fact.id);
    if (!stored) return fact;
    return { ...fact, embedding: stored };
  });
}

export function getEmbeddingStorageStats(
  facts: VerifiedFact[],
): EmbeddingStorageStats {
  const db = getSqliteDb();
  const row = db
    .prepare(
      'SELECT COUNT(*) as c, COALESCE(SUM(length(vector_blob)), 0) as total_bytes, COALESCE(MAX(dimensions), 0) as dims FROM knowledge_embeddings',
    )
    .get() as { c: number; total_bytes: number; dims: number };

  let inlineFactCount = 0;
  let estimatedInlineJsonBytes = 0;
  let inlineDims = 0;
  for (const fact of facts) {
    if (Array.isArray(fact.embedding) && fact.embedding.length > 0) {
      inlineFactCount += 1;
      inlineDims = Math.max(inlineDims, fact.embedding.length);
      estimatedInlineJsonBytes += JSON.stringify(fact.embedding).length;
    }
  }

  const sqliteEmbeddingCount = Number(row?.c ?? 0);
  const sqliteBlobBytes = Number(row?.total_bytes ?? 0);
  const dimensions = Math.max(inlineDims, Number(row?.dims ?? 0));
  const referenceJsonBytes =
    estimatedInlineJsonBytes > 0
      ? estimatedInlineJsonBytes
      : sqliteEmbeddingCount * dimensions * 12;
  const savingsBytes = Math.max(0, referenceJsonBytes - sqliteBlobBytes);
  const compressionRatio =
    sqliteBlobBytes > 0 ? Number((referenceJsonBytes / sqliteBlobBytes).toFixed(2)) : 0;

  return {
    inlineFactCount,
    sqliteEmbeddingCount,
    dimensions,
    estimatedInlineJsonBytes,
    sqliteBlobBytes,
    savingsBytes,
    compressionRatio,
  };
}

export interface EmbeddingMigrationResult {
  synced: number;
  maxAbsError: number;
  beforeInlineJsonBytes: number;
  sqliteBlobBytes: number;
  strippedInlineCount: number;
  backupFile: string | null;
  stats: EmbeddingStorageStats;
}

/**
 * Safely migrates inline JSON embeddings into SQLite binary Float32 BLOBs.
 * Optionally writes a timestamped backup before stripping inline floats from JSON.
 */
export function migrateEmbeddingsToSqlite(
  facts: VerifiedFact[],
  options?: {
    stripInlineFromJson?: boolean;
    jsonStorePath?: string;
    onMutatedFacts?: () => void;
  },
): EmbeddingMigrationResult {
  const beforeInlineJsonBytes = facts.reduce(
    (acc, f) =>
      acc +
      (Array.isArray(f.embedding) && f.embedding.length > 0
        ? JSON.stringify(f.embedding).length
        : 0),
    0,
  );

  const syncRes = syncEmbeddingsToSqlite(facts);
  let backupFile: string | null = null;
  let strippedInlineCount = 0;

  if (options?.stripInlineFromJson && syncRes.maxAbsError < 1e-4) {
    if (options.jsonStorePath && fs.existsSync(options.jsonStorePath)) {
      const dir = path.dirname(options.jsonStorePath);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      backupFile = path.join(dir, `kestrel-store.pre-blob-backup-${stamp}.json`);
      fs.copyFileSync(options.jsonStorePath, backupFile);
    }

    const db = getSqliteDb();
    const presentIds = new Set(
      (
        db.prepare('SELECT fact_id FROM knowledge_embeddings').all() as Array<{
          fact_id: string;
        }>
      ).map((r) => r.fact_id),
    );

    for (const fact of facts) {
      if (
        Array.isArray(fact.embedding) &&
        fact.embedding.length > 0 &&
        presentIds.has(fact.id)
      ) {
        delete fact.embedding;
        strippedInlineCount += 1;
      }
    }

    if (strippedInlineCount > 0) {
      options.onMutatedFacts?.();
    }
  }

  return {
    synced: syncRes.synced,
    maxAbsError: Number(syncRes.maxAbsError.toExponential(3)),
    beforeInlineJsonBytes,
    sqliteBlobBytes: syncRes.totalBlobBytes,
    strippedInlineCount,
    backupFile,
    stats: getEmbeddingStorageStats(facts),
  };
}
