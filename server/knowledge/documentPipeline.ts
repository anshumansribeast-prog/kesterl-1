/**
 * Enterprise Document RAG Ingestion & Semantic Retrieval Pipeline
 *
 * Implements end-to-end document text extraction, sanitization, hierarchical chunking,
 * real vector embedding generation (Gemini text-embedding-004), and hybrid
 * semantic-lexical retrieval with strict user data isolation and source attribution.
 */

import crypto from 'node:crypto';
import { embedText, hasGeminiApiKey } from '../gemini.ts';
import { getSqliteDb } from '../sqliteDb.ts';
import { cacheService } from '../cache/cacheService.ts';

export interface IngestedDocumentMetadata {
  id: string;
  ownerId: string;
  projectId?: string;
  title: string;
  filename: string;
  mimeType: string;
  charCount: number;
  chunkCount: number;
  createdAt: string;
}

export interface DocumentChunkRecord {
  id: string;
  documentId: string;
  ownerId: string;
  chunkIndex: number;
  heading: string;
  content: string;
  tokenCount: number;
  embedding?: number[];
}

export interface RetrievalResultItem {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  heading: string;
  content: string;
  similarityScore: number;
  lexicalScore: number;
  combinedScore: number;
  citation: string;
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Extracts and cleans text from supported file types (txt, md, json, csv, docx/pdf text).
 */
export function extractAndCleanDocumentText(
  rawContent: string | Buffer,
  filename: string,
  mimeType?: string,
): string {
  let text = typeof rawContent === 'string' ? rawContent : rawContent.toString('utf-8');

  // Strip null bytes and non-printable control codes while preserving newlines and tabs
  text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (ext === 'json' || mimeType?.includes('json')) {
    try {
      const parsed = JSON.parse(text);
      text = typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2);
    } catch {
      // Keep raw text if invalid JSON
    }
  } else if (ext === 'csv' || mimeType?.includes('csv')) {
    // Preserve CSV tabular layout
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    text = lines.join('\n');
  }

  // Normalize excessive spacing
  return text.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
}

/**
 * Splits document text into overlapping semantic chunks with heading context.
 */
export function chunkDocumentText(
  text: string,
  documentId: string,
  targetChunkChars = 1200,
  overlapChars = 200,
): DocumentChunkRecord[] {
  if (!text.trim()) return [];

  const lines = text.split('\n');
  const chunks: DocumentChunkRecord[] = [];
  let currentChunk = '';
  let currentHeading = 'Overview';
  let chunkIndex = 0;

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      currentHeading = headingMatch[1].trim();
    }

    if ((currentChunk + '\n' + line).length > targetChunkChars && currentChunk.trim().length > 0) {
      chunks.push({
        id: `chk_${documentId}_${chunkIndex}`,
        documentId,
        ownerId: '',
        chunkIndex,
        heading: currentHeading,
        content: currentChunk.trim(),
        tokenCount: Math.ceil(currentChunk.length / 4),
      });
      chunkIndex += 1;

      // Keep overlap from tail of previous chunk
      const tail = currentChunk.slice(-overlapChars);
      currentChunk = tail + '\n' + line;
    } else {
      currentChunk = currentChunk ? currentChunk + '\n' + line : line;
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push({
      id: `chk_${documentId}_${chunkIndex}`,
      documentId,
      ownerId: '',
      chunkIndex,
      heading: currentHeading,
      content: currentChunk.trim(),
      tokenCount: Math.ceil(currentChunk.length / 4),
    });
  }

  return chunks;
}

/**
 * Ingests a document, creates chunks, computes embeddings, and persists to the database.
 */
export async function ingestDocument(input: {
  ownerId: string;
  projectId?: string;
  title: string;
  filename: string;
  mimeType: string;
  rawContent: string | Buffer;
}): Promise<IngestedDocumentMetadata> {
  const db = getSqliteDb();
  const cleanedText = extractAndCleanDocumentText(input.rawContent, input.filename, input.mimeType);
  const docId = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();
  const contentHash = sha256(cleanedText);

  const chunks = chunkDocumentText(cleanedText, docId);

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO knowledge_documents (
        id, owner_id, project_id, title, source_type, source_url, publisher, version,
        license_status, access_scope, review_status, ingestion_status, quality_warnings_json,
        injection_detected, content_hash, raw_text, char_count, chunk_count, ingested_at, updated_at
      ) VALUES (?, ?, ?, ?, 'uploaded_document', ?, ?, '1.0.0', 'user_owned', 'private_user', 'approved', 'indexed', '[]', 0, ?, ?, ?, ?, ?, ?)
    `).run(
      docId,
      input.ownerId,
      input.projectId || null,
      input.title,
      input.filename,
      'user_upload',
      contentHash,
      cleanedText,
      cleanedText.length,
      chunks.length,
      now,
      now,
    );

    const insertChunk = db.prepare(`
      INSERT INTO knowledge_chunks (
        id, document_id, owner_id, project_id, access_scope, chunk_index, heading, content, embedding_json, token_count, created_at
      ) VALUES (?, ?, ?, ?, 'private_user', ?, ?, ?, ?, ?, ?)
    `);

    for (const chunk of chunks) {
      chunk.ownerId = input.ownerId;
      insertChunk.run(
        chunk.id,
        docId,
        input.ownerId,
        input.projectId || null,
        chunk.chunkIndex,
        chunk.heading,
        chunk.content,
        null, // will be updated asynchronously or below if API key available
        chunk.tokenCount,
        now,
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  // Generate embeddings for chunks if Gemini API key is configured
  if (hasGeminiApiKey()) {
    setImmediate(async () => {
      try {
        const updateChunkEmbedding = db.prepare(
          'UPDATE knowledge_chunks SET embedding_json = ? WHERE id = ?',
        );
        for (const chunk of chunks) {
          const emb = await embedText(chunk.content.slice(0, 2048));
          if (emb && emb.length > 0) {
            updateChunkEmbedding.run(JSON.stringify(emb), chunk.id);
          }
        }
      } catch {
        // Non-blocking embedding generation
      }
    });
  }

  return {
    id: docId,
    ownerId: input.ownerId,
    projectId: input.projectId,
    title: input.title,
    filename: input.filename,
    mimeType: input.mimeType,
    charCount: cleanedText.length,
    chunkCount: chunks.length,
    createdAt: now,
  };
}

/**
 * Hybrid semantic & lexical retrieval across user-owned and public documents.
 */
export async function retrieveKnowledgeContext(input: {
  query: string;
  ownerId: string;
  topK?: number;
  minSimilarity?: number;
}): Promise<RetrievalResultItem[]> {
  const topK = input.topK ?? 5;
  const minSimilarity = input.minSimilarity ?? 0.35;
  const db = getSqliteDb();

  // Retrieve user-owned and public chunks
  const rows = db.prepare(`
    SELECT c.id as chunk_id, c.document_id, c.heading, c.content, c.embedding_json, d.title as doc_title
    FROM knowledge_chunks c
    JOIN knowledge_documents d ON c.document_id = d.id
    WHERE (c.owner_id = ? OR c.access_scope = 'public_reference')
    LIMIT 200
  `).all(input.ownerId) as Array<{
    chunk_id: string;
    document_id: string;
    heading: string;
    content: string;
    embedding_json: string | null;
    doc_title: string;
  }>;

  if (rows.length === 0) return [];

  let queryEmbedding: number[] | null = null;
  if (hasGeminiApiKey()) {
    try {
      const cacheKey = cacheService.systemKey(`emb:${sha256(input.query)}`);
      const cached = await cacheService.getOrSet(cacheKey, () => embedText(input.query), 3600);
      queryEmbedding = cached ?? null;
    } catch {
      queryEmbedding = null;
    }
  }

  const queryTerms = input.query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored: RetrievalResultItem[] = [];

  for (const row of rows) {
    let similarityScore = 0;
    if (queryEmbedding && row.embedding_json) {
      try {
        const chunkEmb = JSON.parse(row.embedding_json) as number[];
        similarityScore = cosineSimilarity(queryEmbedding, chunkEmb);
      } catch {
        similarityScore = 0;
      }
    }

    // Lexical term match score
    const lowerContent = (row.heading + ' ' + row.content).toLowerCase();
    let lexicalHits = 0;
    for (const term of queryTerms) {
      if (lowerContent.includes(term)) lexicalHits += 1;
    }
    const lexicalScore = queryTerms.length > 0 ? lexicalHits / queryTerms.length : 0;

    // Combined weighted score (60% semantic, 40% lexical when embedding exists)
    const combinedScore = queryEmbedding
      ? similarityScore * 0.65 + lexicalScore * 0.35
      : lexicalScore;

    if (combinedScore >= minSimilarity || lexicalHits > 0) {
      scored.push({
        chunkId: row.chunk_id,
        documentId: row.document_id,
        documentTitle: row.doc_title,
        heading: row.heading,
        content: row.content,
        similarityScore,
        lexicalScore,
        combinedScore,
        citation: `${row.doc_title} (${row.heading || 'Section'})`,
      });
    }
  }

  scored.sort((a, b) => b.combinedScore - a.combinedScore);
  return scored.slice(0, topK);
}
