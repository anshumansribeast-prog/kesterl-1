/**
 * Vesper Shared Export Artifact Store
 *
 * Owner-isolated storage for dynamically generated structured exports
 * (.xlsx, .docx, .pptx, .pdf, .csv, .json, .md, .txt) created either via chat
 * turns or on-demand from UI export controls. Enforces owner scoping & TTL.
 */

import type { ExecutionFileArtifact } from '../../src/types/assistant.ts';
import type { StructuredExportFile } from './outputExporter.ts';

interface StoredExportEntry {
  ownerId: string;
  file: StructuredExportFile;
  expiresAtMs: number;
}

const MAX_STORED_EXPORTS = 120;
const EXPORT_TTL_MS = 2 * 60 * 60 * 1000;
const exportRegistry = new Map<string, StoredExportEntry>();

function pruneExpiredExports(nowMs = Date.now()): void {
  for (const [key, entry] of exportRegistry.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      exportRegistry.delete(key);
    }
  }
  while (exportRegistry.size > MAX_STORED_EXPORTS) {
    const oldestKey = exportRegistry.keys().next().value;
    if (!oldestKey) break;
    exportRegistry.delete(oldestKey);
  }
}

export function saveExportArtifact(
  ownerId: string,
  file: StructuredExportFile,
  moduleLabel = 'vesper-structured-export',
): ExecutionFileArtifact {
  pruneExpiredExports();
  exportRegistry.set(file.id, {
    ownerId,
    file,
    expiresAtMs: Date.now() + EXPORT_TTL_MS,
  });
  return {
    id: file.id,
    filename: file.filename,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    module: moduleLabel,
    rowCount: file.rowCount,
    downloadUrl: `/api/exports/${file.id}`,
    createdAt: file.createdAt,
  };
}

export function getExportArtifactForOwner(
  ownerId: string,
  exportId: string,
): StructuredExportFile | null {
  pruneExpiredExports();
  const entry = exportRegistry.get(exportId);
  if (!entry || entry.ownerId !== ownerId) {
    return null;
  }
  return entry.file;
}
