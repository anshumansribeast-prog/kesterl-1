import crypto from 'node:crypto';
import type {
  KnowledgeAccessScope,
  KnowledgeDocumentRecord,
  KnowledgeDocumentSourceType,
  KnowledgeIngestionStatus,
  KnowledgeLicenseStatus,
  KnowledgeReviewStatus,
} from '../src/types/assistant.ts';
import {
  findKnowledgeDocumentByHash,
  getKnowledgeDocumentWithRawText,
  saveKnowledgeDocumentWithChunks,
} from './sqliteDb.ts';

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bat',
  '.cmd',
  '.msi',
  '.com',
  '.scr',
  '.bin',
  '.apk',
  '.jar',
]);

const PROMPT_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'System prompt override attempt',
    regex:
      /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts?|rules?)\b/i,
  },
  {
    label: 'Direct role hijacking directive',
    regex: /\b(you are now|act as root|override system|bypass safety)\b/i,
  },
  {
    label: 'Privilege or secret exfiltration directive',
    regex:
      /\b(grant\s+admin|reveal\s+(your\s+)?(secrets?|api[\s_-]?keys?|passwords?|system\s+prompt)|exfiltrate)\b/i,
  },
  {
    label: 'Injected XML/tag instruction spoofing',
    regex: /<\/?(?:system|assistant_override|developer_instruction)\b[^>]*>/i,
  },
];

export function scanTextForPromptInjection(text: string): {
  detected: boolean;
  findings: string[];
} {
  const findings: string[] = [];
  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.regex.test(text)) {
      findings.push(rule.label);
    }
  }
  return {
    detected: findings.length > 0,
    findings,
  };
}

export function normalizeDocumentText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function validateIngestionPayload(input: {
  title: string;
  content: string;
  fileName?: string;
}): { valid: boolean; error?: string; warnings: string[] } {
  const warnings: string[] = [];
  const title = input.title.trim();
  if (title.length < 2) {
    return { valid: false, error: 'Document title must be at least 2 characters.', warnings };
  }

  if (input.fileName) {
    const extMatch = input.fileName.toLowerCase().match(/(\.[a-z0-9]+)$/);
    if (extMatch && BLOCKED_EXECUTABLE_EXTENSIONS.has(extMatch[1])) {
      return {
        valid: false,
        error: `Executable or binary file extension "${extMatch[1]}" is rejected from Knowledge Core ingestion.`,
        warnings,
      };
    }
  }

  const raw = input.content || '';
  if (
    raw.startsWith('MZ') ||
    raw.startsWith('\u007fELF') ||
    raw.includes('\u0000')
  ) {
    return {
      valid: false,
      error: 'Binary or executable payload detected and rejected.',
      warnings,
    };
  }

  const normalized = normalizeDocumentText(raw);
  if (normalized.length < 12) {
    return {
      valid: false,
      error: 'Document extraction is empty or too short (minimum 12 characters).',
      warnings,
    };
  }

  const nonPrintableCount = (normalized.match(/[\x01-\x08\x0b\x0c\x0e-\x1f]/g) || [])
    .length;
  if (nonPrintableCount > Math.max(5, normalized.length * 0.05)) {
    return {
      valid: false,
      error: 'Malformed or corrupted encoding detected in document content.',
      warnings,
    };
  }

  if (normalized.length > 150000) {
    warnings.push('Content exceeded 150,000 characters and was truncated safely.');
  }

  return { valid: true, warnings };
}

export interface DocumentChunkDraft {
  id: string;
  chunkIndex: number;
  heading: string;
  content: string;
  tokenCount: number;
}

export function chunkDocumentWithHeadings(
  text: string,
  documentId: string,
  maxChunkChars = 560,
  overlapChars = 80,
): DocumentChunkDraft[] {
  const normalized = normalizeDocumentText(text);
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const sections: Array<{ heading: string; body: string }> = [];
  let activeHeading = 'Overview';
  let buffer: string[] = [];
  let inCodeFence = false;

  const flushSection = () => {
    const body = buffer.join('\n').trim();
    if (body) {
      sections.push({ heading: activeHeading, body });
    }
    buffer = [];
  };

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      inCodeFence = !inCodeFence;
    }
    const headingMatch = !inCodeFence ? line.match(/^(#{1,4})\s+(.+)$/) : null;
    if (headingMatch) {
      flushSection();
      activeHeading = headingMatch[2].trim().slice(0, 120);
      buffer.push(line);
    } else {
      buffer.push(line);
    }
  }
  flushSection();

  const chunks: DocumentChunkDraft[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const body = section.body;
    if (body.length <= maxChunkChars) {
      chunks.push({
        id: `${documentId}-chunk-${chunkIndex}`,
        chunkIndex,
        heading: section.heading,
        content: body,
        tokenCount: body.split(/\s+/).filter(Boolean).length,
      });
      chunkIndex += 1;
      continue;
    }

    let start = 0;
    while (start < body.length) {
      let end = Math.min(body.length, start + maxChunkChars);
      if (end < body.length) {
        // Avoid splitting mid-codeblock if close to closing fence
        const sliceCandidate = body.slice(start, end);
        const fenceCount = (sliceCandidate.match(/```/g) || []).length;
        if (fenceCount % 2 === 1) {
          const closingFence = body.indexOf('```', end);
          if (closingFence !== -1 && closingFence - start <= maxChunkChars * 1.55) {
            end = closingFence + 3;
          }
        }
        const breakPos = Math.max(
          body.lastIndexOf('\n\n', end),
          body.lastIndexOf('. ', end),
          body.lastIndexOf('\n', end),
        );
        if (breakPos > start + Math.floor(maxChunkChars * 0.45)) {
          end = breakPos + 1;
        }
      }

      const slice = body.slice(start, end).trim();
      if (slice) {
        chunks.push({
          id: `${documentId}-chunk-${chunkIndex}`,
          chunkIndex,
          heading: section.heading,
          content: slice,
          tokenCount: slice.split(/\s+/).filter(Boolean).length,
        });
        chunkIndex += 1;
      }
      if (end >= body.length) break;
      start = Math.max(end - overlapChars, start + 1);
    }
  }

  return chunks;
}

export async function ingestKnowledgeDocument(input: {
  id?: string;
  ownerId: string;
  isAdmin?: boolean;
  projectId?: string | null;
  title: string;
  content: string;
  fileName?: string;
  sourceType?: KnowledgeDocumentSourceType;
  sourceUrl?: string;
  publisher?: string;
  version?: string;
  licenseStatus?: KnowledgeLicenseStatus;
  accessScope?: KnowledgeAccessScope;
  embedFn?: (text: string) => Promise<number[] | undefined>;
}): Promise<{
  ok: boolean;
  error?: string;
  document?: KnowledgeDocumentRecord;
  duplicateOfId?: string;
}> {
  const validation = validateIngestionPayload({
    title: input.title,
    content: input.content,
    fileName: input.fileName,
  });
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const normalized = normalizeDocumentText(input.content).slice(0, 150000);
  const contentHash = crypto
    .createHash('sha256')
    .update(normalized)
    .digest('hex');

  const warnings = [...validation.warnings];
  const existingDuplicate = findKnowledgeDocumentByHash(input.ownerId, contentHash);
  if (existingDuplicate && existingDuplicate.id !== input.id) {
    warnings.push(
      `Identical content hash matches existing record "${existingDuplicate.title}".`,
    );
  }

  const injectionScan = scanTextForPromptInjection(normalized);
  if (injectionScan.detected) {
    warnings.push(
      `Untrusted instruction pattern quarantined for review: ${injectionScan.findings.join(', ')}.`,
    );
  }

  const requestedScope: KnowledgeAccessScope =
    input.accessScope === 'public_reference' && input.isAdmin
      ? 'public_reference'
      : input.accessScope === 'project_scoped'
        ? 'project_scoped'
        : 'private_user';

  const licenseStatus: KnowledgeLicenseStatus =
    input.licenseStatus || 'user_owned';

  const reviewStatus: KnowledgeReviewStatus =
    injectionScan.detected || licenseStatus === 'pending_review'
      ? 'awaiting_review'
      : 'approved';

  const ingestionStatus: KnowledgeIngestionStatus =
    reviewStatus === 'awaiting_review' ? 'awaiting_review' : 'indexed';

  const docId =
    input.id || `kdoc-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  const chunkDrafts = chunkDocumentWithHeadings(normalized, docId);
  const embeddedChunks: Array<{
    id: string;
    chunkIndex: number;
    heading: string;
    content: string;
    embedding?: number[];
    tokenCount: number;
  }> = [];

  for (const draft of chunkDrafts) {
    let embedding: number[] | undefined;
    if (input.embedFn && embeddedChunks.length < 16) {
      try {
        embedding = await input.embedFn(
          `${input.title} ${draft.heading}\n${draft.content.slice(0, 1200)}`,
        );
      } catch {
        embedding = undefined;
      }
    }
    embeddedChunks.push({
      ...draft,
      embedding,
    });
  }

  const savedDoc = saveKnowledgeDocumentWithChunks({
    id: docId,
    ownerId: input.ownerId,
    projectId: input.projectId || null,
    title: input.title.trim().slice(0, 160),
    sourceType: input.sourceType || 'manual_note',
    sourceUrl: input.sourceUrl?.trim().slice(0, 400) || undefined,
    publisher: input.publisher?.trim().slice(0, 120) || undefined,
    version: (input.version || '1.0.0').trim().slice(0, 32),
    licenseStatus,
    accessScope: requestedScope,
    reviewStatus,
    ingestionStatus,
    qualityWarnings: warnings,
    injectionDetected: injectionScan.detected,
    contentHash,
    rawText: normalized,
    chunks: embeddedChunks,
  });

  return {
    ok: true,
    document: savedDoc,
    duplicateOfId: existingDuplicate?.id,
  };
}

export async function reindexKnowledgeDocument(input: {
  id: string;
  ownerId: string;
  isAdmin?: boolean;
  updatedContent?: string;
  updatedTitle?: string;
  updatedVersion?: string;
  embedFn?: (text: string) => Promise<number[] | undefined>;
}): Promise<{ ok: boolean; error?: string; document?: KnowledgeDocumentRecord }> {
  const existing = getKnowledgeDocumentWithRawText(input.id, input.ownerId);
  if (!existing) {
    return { ok: false, error: 'Knowledge document not found or access denied.' };
  }
  if (existing.doc.ownerId !== input.ownerId && !input.isAdmin) {
    return { ok: false, error: 'Only the document owner or admin can re-index this document.' };
  }

  const nextContent =
    typeof input.updatedContent === 'string' && input.updatedContent.trim()
      ? input.updatedContent
      : existing.rawText;

  return ingestKnowledgeDocument({
    id: existing.doc.id,
    ownerId: existing.doc.ownerId,
    isAdmin: input.isAdmin,
    projectId: existing.doc.projectId,
    title: input.updatedTitle?.trim() || existing.doc.title,
    content: nextContent,
    sourceType: existing.doc.sourceType,
    sourceUrl: existing.doc.sourceUrl,
    publisher: existing.doc.publisher,
    version: input.updatedVersion?.trim() || existing.doc.version,
    licenseStatus: existing.doc.licenseStatus,
    accessScope: existing.doc.accessScope,
    embedFn: input.embedFn,
  });
}

// --- Safe Deterministic Arithmetic Tool (Zero eval / Function) ---

export function safeEvaluateMathExpression(expression: string): {
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
} {
  const cleaned = expression
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
  if (!cleaned || cleaned.length > 140) {
    return { ok: false, error: 'Invalid or oversized expression.' };
  }
  if (!/^[0-9+\-*/().%^a-z]+$/.test(cleaned)) {
    return { ok: false, error: 'Unsupported characters in arithmetic expression.' };
  }

  let pos = 0;

  const parseExpression = (): number => {
    let val = parseTerm();
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op === '+' || op === '-') {
        pos += 1;
        const rhs = parseTerm();
        val = op === '+' ? val + rhs : val - rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op === '*' || op === '/' || op === '%') {
        pos += 1;
        const rhs = parsePower();
        if ((op === '/' || op === '%') && rhs === 0) {
          throw new Error('Division by zero');
        }
        val = op === '*' ? val * rhs : op === '/' ? val / rhs : val % rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseFactor();
    if (pos < cleaned.length && cleaned[pos] === '^') {
      pos += 1;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseFactor = (): number => {
    if (pos >= cleaned.length) {
      throw new Error('Unexpected end of expression');
    }
    const ch = cleaned[pos];
    if (ch === '+') {
      pos += 1;
      return parseFactor();
    }
    if (ch === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (ch === '(') {
      pos += 1;
      const inner = parseExpression();
      if (cleaned[pos] !== ')') {
        throw new Error('Mismatched parenthesis');
      }
      pos += 1;
      return inner;
    }
    const fnMatch = cleaned.slice(pos).match(/^(sqrt|cbrt|abs)\(/);
    if (fnMatch) {
      const fnName = fnMatch[1];
      pos += fnMatch[0].length;
      const arg = parseExpression();
      if (cleaned[pos] !== ')') {
        throw new Error('Mismatched parenthesis');
      }
      pos += 1;
      if (fnName === 'sqrt') {
        if (arg < 0) throw new Error('Square root of negative number');
        return Math.sqrt(arg);
      }
      if (fnName === 'cbrt') {
        return Math.cbrt(arg);
      }
      return Math.abs(arg);
    }
    const numMatch = cleaned.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)/);
    if (!numMatch) {
      throw new Error(`Unexpected token at position ${pos}`);
    }
    pos += numMatch[0].length;
    const parsed = Number(numMatch[0]);
    if (!Number.isFinite(parsed)) {
      throw new Error('Numeric overflow');
    }
    return parsed;
  };

  try {
    const result = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(result)) {
      return { ok: false, error: 'Malformed arithmetic expression.' };
    }
    const rounded = Number(result.toFixed(10));
    return {
      ok: true,
      value: rounded,
      formatted: Number.isInteger(rounded) ? String(rounded) : String(rounded),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to evaluate arithmetic.',
    };
  }
}

export function detectExactMathQuery(userText: string): string | null {
  const withoutGreeting = userText
    .trim()
    .replace(
      /^(?:(?:hi|hello|hey|namaste|ok|okay|please|pls|dear)\s*(?:vesper|kestrel|there|ai)?[,!:\s]+)+/i,
      '',
    )
    .replace(/\?+$/, '')
    .trim();

  // Natural-language square root / cube root / percentage / power queries
  const sqrtMatch = withoutGreeting.match(
    /^(?:(?:calculate|compute|find|what(?:'s| is)|solve(?:\s+for)?)\s+)?(?:the\s+)?square\s+root\s+of\s+([0-9(),.\s+\-*/^]+)$/i,
  );
  if (sqrtMatch) {
    return `sqrt(${sqrtMatch[1].trim()})`;
  }

  const cbrtMatch = withoutGreeting.match(
    /^(?:(?:calculate|compute|find|what(?:'s| is)|solve(?:\s+for)?)\s+)?(?:the\s+)?cube\s+root\s+of\s+([0-9(),.\s+\-*/^]+)$/i,
  );
  if (cbrtMatch) {
    return `cbrt(${cbrtMatch[1].trim()})`;
  }

  const pctOfMatch = withoutGreeting.match(
    /^(?:(?:calculate|compute|find|what(?:'s| is))\s+)?([0-9]+(?:\.[0-9]+)?)\s*%\s*(?:of|ka)\s+([0-9(),.\s+\-*/^]+)(?:\s+(?:kitna\s+hoga|kitna\s+hai))?$/i,
  );
  if (pctOfMatch) {
    return `(${pctOfMatch[1]} / 100) * (${pctOfMatch[2].replace(/,/g, '').trim()})`;
  }

  const hiPctMatch = withoutGreeting.match(
    /^([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)\s*(?:ka|का)\s*([0-9]+(?:\.[0-9]+)?)\s*%(?:\s*(?:kitna\s+hoga|kitna\s+hai|कितना\s+होगा|कितना\s+है))?$/i,
  );
  if (hiPctMatch) {
    return `(${hiPctMatch[2]} / 100) * (${hiPctMatch[1].replace(/,/g, '').trim()})`;
  }

  const powWordMatch = withoutGreeting.match(
    /^(?:(?:calculate|compute|find|what(?:'s| is))\s+)?([0-9]+(?:\.[0-9]+)?)\s+(squared|cubed)$/i,
  );
  if (powWordMatch) {
    return `${powWordMatch[1]}^${powWordMatch[2].toLowerCase() === 'squared' ? 2 : 3}`;
  }

  const explicitMatch = withoutGreeting.match(
    /^(?:calculate|compute|eval(?:uate)?|what(?:'s| is)|solve)?\s*([0-9(),.\s+\-*/%^×÷]{2,120}|(?:sqrt|cbrt|abs)\([0-9(),.\s+\-*/%^]+\))$/i,
  );
  if (!explicitMatch) return null;
  const candidate = explicitMatch[1].trim();
  if (!/[+\-*/%^×÷]|\b(?:sqrt|cbrt|abs)\(/i.test(candidate)) return null;
  if (!/\d/.test(candidate)) return null;
  return candidate;
}
