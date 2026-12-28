/**
 * Public Knowledge Document & Chunk Indexer
 *
 * Indexes Vesper's public verified facts into SQLite `knowledge_documents` and
 * `knowledge_chunks` using SHA-256 content-hash deduplication and heading-aware
 * chunking. Never touches private user documents (`owner_id = 'system'`,
 * `access_scope = 'public_reference'`).
 */

import crypto from 'node:crypto';
import type { VerifiedFact } from '../../src/types/assistant.ts';
import { chunkDocumentWithHeadings } from '../knowledgeIngestion.ts';
import { getSqliteDb } from '../sqliteDb.ts';
import { classifyKnowledgeTaxonomy } from './universalTaxonomy.ts';
import { assessSourceReliability } from './verificationEngine.ts';

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function safeHostname(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export interface DocumentSyncResult {
  documentsSynced: number;
  documentsSkippedUnchanged: number;
  chunksWritten: number;
  removedOrphanedDocs: number;
}

export function syncVerifiedFactsToDocumentStore(
  facts: VerifiedFact[],
): DocumentSyncResult {
  const db = getSqliteDb();
  const now = new Date().toISOString();

  const existingRows = db
    .prepare(
      `SELECT id, content_hash FROM knowledge_documents WHERE owner_id = 'system' AND access_scope = 'public_reference'`,
    )
    .all() as Array<{ id: string; content_hash: string }>;
  const existingMap = new Map(existingRows.map((r) => [r.id, r.content_hash]));
  const activeDocIds = new Set<string>();

  const upsertDoc = db.prepare(`
    INSERT INTO knowledge_documents (
      id, owner_id, project_id, title, source_type, source_url, publisher, version,
      license_status, access_scope, review_status, ingestion_status, quality_warnings_json,
      injection_detected, content_hash, raw_text, char_count, chunk_count, ingested_at, updated_at
    ) VALUES (?, 'system', NULL, ?, 'verified_fact', ?, ?, '1.0.0', 'public_reference', 'public_reference', 'approved', 'indexed', ?, 0, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      source_url = excluded.source_url,
      publisher = excluded.publisher,
      quality_warnings_json = excluded.quality_warnings_json,
      content_hash = excluded.content_hash,
      raw_text = excluded.raw_text,
      char_count = excluded.char_count,
      chunk_count = excluded.chunk_count,
      updated_at = excluded.updated_at
  `);

  const deleteChunksForDoc = db.prepare(
    'DELETE FROM knowledge_chunks WHERE document_id = ?',
  );
  const insertChunk = db.prepare(`
    INSERT INTO knowledge_chunks (
      id, document_id, owner_id, project_id, access_scope, chunk_index, heading, content, embedding_json, token_count, created_at
    ) VALUES (?, ?, 'system', NULL, 'public_reference', ?, ?, ?, NULL, ?, ?)
  `);

  let documentsSynced = 0;
  let documentsSkippedUnchanged = 0;
  let chunksWritten = 0;

  db.exec('BEGIN');
  try {
    for (const fact of facts) {
      const docId = `kdoc:${fact.id}`;
      activeDocIds.add(docId);

      const tax = classifyKnowledgeTaxonomy({
        title: fact.topic,
        summary: fact.summary,
        rawCategory: fact.category,
      });
      const rel = assessSourceReliability(fact.sourceUrls);
      const sourceLine =
        fact.sourceUrls.length > 0
          ? `\n\nSources:\n${fact.sourceUrls
              .map((u, idx) => `- ${fact.sourceTitles[idx] || safeHostname(u) || 'Source'}: ${u}`)
              .join('\n')}`
          : '';
      const rawText = `# ${fact.topic}\n\nDomain: ${tax.domainLabel} > ${tax.subcategoryLabel} (${tax.layer})\nReliability: ${rel.label}\n\n${fact.summary}${sourceLine}`;
      const contentHash = sha256(rawText);

      if (existingMap.get(docId) === contentHash) {
        documentsSkippedUnchanged += 1;
        continue;
      }

      const chunks = chunkDocumentWithHeadings(rawText, docId, 560, 80);
      const warnings = rel.tier === 'tier_4_unverified' ? ['unverified_source_tier'] : [];
      const primaryUrl = fact.sourceUrls[0] ?? null;
      const publisher = safeHostname(primaryUrl) ?? 'vesper_curated';

      upsertDoc.run(
        docId,
        fact.topic,
        primaryUrl,
        publisher,
        JSON.stringify(warnings),
        contentHash,
        rawText,
        rawText.length,
        chunks.length,
        fact.verifiedAt || now,
        fact.updatedAt || now,
      );

      deleteChunksForDoc.run(docId);
      for (const ch of chunks) {
        insertChunk.run(
          ch.id,
          docId,
          ch.chunkIndex,
          ch.heading,
          ch.content,
          ch.tokenCount,
          fact.verifiedAt || now,
        );
        chunksWritten += 1;
      }
      documentsSynced += 1;
    }

    // Remove orphaned system kdoc:* entries only (never touches private user docs)
    let removedOrphanedDocs = 0;
    const deleteDoc = db.prepare(
      `DELETE FROM knowledge_documents WHERE id = ? AND owner_id = 'system' AND source_type = 'verified_fact'`,
    );
    for (const [docId] of existingMap) {
      if (!activeDocIds.has(docId)) {
        deleteDoc.run(docId);
        removedOrphanedDocs += 1;
      }
    }

    db.exec('COMMIT');
    return {
      documentsSynced,
      documentsSkippedUnchanged,
      chunksWritten,
      removedOrphanedDocs,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
