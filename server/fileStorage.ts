import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  pgDeleteUploadedFile,
  pgGetUploadedFileById,
  pgListUploadedFiles,
  pgSaveUploadedFile,
} from '../src/db/postgresRepo.ts';

import { extractStructuredDocumentText } from './core/documentParser.ts';
import { chunkDocumentWithHeadings } from './knowledgeIngestion.ts';
import { saveKnowledgeDocumentWithChunks } from './sqliteDb.ts';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'data', 'uploads');
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_PREFIXES = [
  'text/',
  'application/json',
  'application/pdf',
  'application/xml',
  'application/javascript',
  'application/typescript',
  'application/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];

export function resolveSafeUploadPath(storedName: string): string {
  const safeBase = path.basename(storedName);
  const candidate = path.resolve(UPLOADS_ROOT, safeBase);
  const rootWithSep = UPLOADS_ROOT.endsWith(path.sep) ? UPLOADS_ROOT : UPLOADS_ROOT + path.sep;
  if (!candidate.startsWith(rootWithSep)) {
    throw new Error('Invalid file storage path.');
  }
  return candidate;
}

export function isAllowedMimeType(mimeType: string): boolean {
  const clean = mimeType.trim().toLowerCase();
  if (!clean) return false;
  return ALLOWED_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? clean.startsWith(prefix) : clean === prefix,
  );
}

function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'upload.txt');
  return base.replace(/[^\w.\- ]+/g, '_').slice(0, 160) || 'upload.txt';
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /disregard\s+(?:your|the|all)\s+system\s+prompt/i,
  /<\|(?:system|im_start|im_end)\|>/i,
  /<\/retrieved_document_chunk>/i,
  /\byou\s+are\s+now\s+(?:in\s+)?developer\s+mode\b/i,
];

export function detectUntrustedPromptInjection(text: string): boolean {
  if (!text) return false;
  return PROMPT_INJECTION_PATTERNS.some((re) => re.test(text));
}

function assertNotSymlink(filePath: string): void {
  if (fs.existsSync(filePath) && fs.lstatSync(filePath).isSymbolicLink()) {
    throw new Error('Symbolic links are not permitted in upload storage.');
  }
}

function extractTextFromBuffer(
  buffer: Buffer,
  mimeType: string,
  originalName?: string,
): string {
  try {
    return extractStructuredDocumentText({ buffer, mimeType, originalName }).text;
  } catch {
    return '';
  }
}

export async function saveUserUploadedFile(input: {
  ownerId: string;
  projectId?: string | null;
  originalName: string;
  mimeType: string;
  base64Data: string;
}) {
  if (!isAllowedMimeType(input.mimeType)) {
    throw new Error(`Unsupported file type: ${input.mimeType}`);
  }

  // Strip optional data URI prefix and validate base64 bounds before allocation
  const rawB64 = (input.base64Data.includes(',')
    ? input.base64Data.slice(input.base64Data.indexOf(',') + 1)
    : input.base64Data
  ).replace(/\s+/g, '');
  if (!rawB64 || rawB64.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4) || !/^[A-Za-z0-9+/=_-]+$/.test(rawB64)) {
    throw new Error('Uploaded file payload is malformed or exceeds upload limit.');
  }
  const buffer = Buffer.from(rawB64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded file payload is empty.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File exceeds maximum allowed size (${MAX_UPLOAD_BYTES / (1024 * 1024)} MB).`);
  }

  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  const safeOriginal = sanitizeOriginalFilename(input.originalName);
  const ext = path.extname(safeOriginal).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
  const fileId = `file-${crypto.randomUUID().slice(0, 12)}`;
  const storedName = `${fileId}${ext}`;
  const fullPath = resolveSafeUploadPath(storedName);
  assertNotSymlink(fullPath);

  fs.writeFileSync(fullPath, buffer, { mode: 0o600, flag: 'wx' });
  const extractedText = extractTextFromBuffer(buffer, input.mimeType, safeOriginal);
  const injectionDetected = detectUntrustedPromptInjection(extractedText);

  // Index extracted document text into private owner-scoped SQLite RAG store
  if (extractedText.trim().length >= 20) {
    try {
      const contentHash = crypto.createHash('sha256').update(extractedText).digest('hex');
      const chunks = chunkDocumentWithHeadings(extractedText, fileId, 520, 75);
      saveKnowledgeDocumentWithChunks({
        id: fileId,
        ownerId: input.ownerId,
        projectId: input.projectId ?? null,
        title: safeOriginal,
        sourceType: 'uploaded_file',
        version: '1.0.0',
        licenseStatus: 'user_owned',
        accessScope: 'private_user',
        reviewStatus: 'approved',
        ingestionStatus: 'indexed',
        qualityWarnings: injectionDetected
          ? ['Suspicious instruction-like phrasing detected in document; isolated strictly as untrusted data.']
          : [],
        injectionDetected,
        contentHash,
        rawText: extractedText,
        chunks: chunks.map((c) => ({
          id: c.id,
          chunkIndex: c.chunkIndex,
          heading: c.heading,
          content: c.content,
          tokenCount: c.tokenCount,
        })),
      });
    } catch {
      // Do not fail file upload if secondary RAG chunking hits a transient SQLite lock
    }
  }

  const record = await pgSaveUploadedFile({
    id: fileId,
    ownerId: input.ownerId,
    projectId: input.projectId ?? null,
    originalName: safeOriginal,
    storedName,
    mimeType: input.mimeType.trim().toLowerCase(),
    sizeBytes: buffer.length,
    storagePath: fullPath,
    extractedText,
  });

  return (
    record ?? {
      id: fileId,
      ownerId: input.ownerId,
      projectId: input.projectId ?? null,
      originalName: safeOriginal,
      storedName,
      mimeType: input.mimeType.trim().toLowerCase(),
      sizeBytes: buffer.length,
      storagePath: fullPath,
      extractedText,
      createdAt: new Date(),
    }
  );
}

export async function listUserFiles(ownerId: string) {
  return pgListUploadedFiles(ownerId);
}

export async function readUserFileContent(ownerId: string, fileId: string) {
  const meta = await pgGetUploadedFileById(ownerId, fileId);
  if (!meta) return null;
  const safePath = resolveSafeUploadPath(meta.storedName);
  assertNotSymlink(safePath);
  const exists = fs.existsSync(safePath);
  return {
    meta,
    exists,
    buffer: exists ? fs.readFileSync(safePath) : null,
  };
}

export async function removeUserUploadedFile(ownerId: string, fileId: string): Promise<boolean> {
  const deleted = await pgDeleteUploadedFile(ownerId, fileId);
  if (!deleted) return false;
  try {
    const safePath = resolveSafeUploadPath(deleted.storedName);
    assertNotSymlink(safePath);
    if (fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
    }
  } catch {
    // Metadata removed; ignore missing disk file
  }
  return true;
}
