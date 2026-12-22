import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  pgDeleteUploadedFile,
  pgGetUploadedFileById,
  pgListUploadedFiles,
  pgSaveUploadedFile,
} from '../src/db/postgresRepo.ts';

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

function extractTextFromBuffer(buffer: Buffer, mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (
    lower.startsWith('text/') ||
    lower === 'application/json' ||
    lower === 'application/xml' ||
    lower === 'application/javascript' ||
    lower === 'application/typescript' ||
    lower === 'application/csv'
  ) {
    return buffer.toString('utf8').slice(0, 40_000);
  }
  return '';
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

  // Strip optional data URI prefix
  const rawB64 = input.base64Data.includes(',')
    ? input.base64Data.slice(input.base64Data.indexOf(',') + 1)
    : input.base64Data;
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

  fs.writeFileSync(fullPath, buffer, { mode: 0o600 });
  const extractedText = extractTextFromBuffer(buffer, input.mimeType);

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
    if (fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
    }
  } catch {
    // Metadata removed; ignore missing disk file
  }
  return true;
}
