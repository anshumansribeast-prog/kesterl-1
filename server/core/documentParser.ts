/**
 * Pure-Node Office (DOCX / XLSX / PPTX), PDF, CSV & Text Document Extractor
 *
 * Implements standard PKZIP central-directory reading with `node:zlib.inflateRawSync`
 * for OOXML documents (.docx, .xlsx, .pptx) plus PDF stream/literal-string extraction,
 * with strict size bounds and zero external binary dependencies.
 */

import zlib from 'node:zlib';

const MAX_EXTRACTED_CHARS = 80_000;
const MAX_ZIP_ENTRIES = 250;

export interface ZipEntryData {
  name: string;
  data: Buffer;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    });
}

/**
 * Lightweight pure-Node PKZIP reader (supports Stored=0 and Deflate=8 entries).
 */
export function readZipEntries(buffer: Buffer): ZipEntryData[] {
  const entries: ZipEntryData[] = [];
  // Find End of Central Directory (PK\x05\x06) scanning backwards from tail
  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65560);
  for (let i = buffer.length - 22; i >= searchStart; i -= 1) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP/OOXML container: missing central directory.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  let ptr = cdOffset;

  for (let idx = 0; idx < Math.min(totalEntries, MAX_ZIP_ENTRIES); idx += 1) {
    if (ptr + 46 > buffer.length) break;
    if (
      buffer[ptr] !== 0x50 ||
      buffer[ptr + 1] !== 0x4b ||
      buffer[ptr + 2] !== 0x01 ||
      buffer[ptr + 3] !== 0x02
    ) {
      break;
    }
    const method = buffer.readUInt16LE(ptr + 10);
    const compSize = buffer.readUInt32LE(ptr + 20);
    const uncompSize = buffer.readUInt32LE(ptr + 24);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    const name = buffer.toString('utf8', ptr + 46, ptr + 46 + nameLen);

    ptr += 46 + nameLen + extraLen + commentLen;

    // Guard against zip-bombs
    if (uncompSize > 8 * 1024 * 1024 || compSize > 8 * 1024 * 1024) {
      continue;
    }

    if (localHeaderOffset + 30 <= buffer.length) {
      const lNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const lExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const slice = buffer.subarray(dataStart, Math.min(buffer.length, dataStart + compSize));

      try {
        let out: Buffer | null = null;
        if (method === 0) {
          out = Buffer.from(slice);
        } else if (method === 8) {
          out = zlib.inflateRawSync(slice);
        }
        if (out) {
          entries.push({ name, data: out });
        }
      } catch {
        // Skip corrupt zip entry safely
      }
    }
  }
  return entries;
}

export function extractDocxText(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const targets = entries
    .filter(
      (e) =>
        e.name === 'word/document.xml' ||
        e.name.startsWith('word/header') ||
        e.name.startsWith('word/footer'),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const chunks: string[] = [];
  for (const entry of targets) {
    const xml = entry.data.toString('utf8');
    const withBreaks = xml
      .replace(/<\/w:p>/gi, '\n')
      .replace(/<\/w:tr>/gi, '\n')
      .replace(/<\/w:tc>/gi, ' | ')
      .replace(/<w:tab\b[^>]*\/>/gi, '\t');
    const stripped = decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ''))
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (stripped) chunks.push(stripped);
  }
  return chunks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

export function extractXlsxText(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const sharedStringsEntry = entries.find((e) => e.name === 'xl/sharedStrings.xml');
  const sharedStrings: string[] = [];

  if (sharedStringsEntry) {
    const sXml = sharedStringsEntry.data.toString('utf8');
    const siMatches = sXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi);
    for (const m of siMatches) {
      const text = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      sharedStrings.push(text);
    }
  }

  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const out: string[] = [];
  for (const sheet of sheets) {
    const sheetLabel = sheet.name.replace('xl/worksheets/', '').replace('.xml', '');
    const xml = sheet.data.toString('utf8');
    const rows: string[] = [];

    for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
      const cells: string[] = [];
      for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
        const attrs = cellMatch[1] || '';
        const body = cellMatch[2] || '';
        const isShared = /\bt=["']s["']/i.test(attrs);
        const isInline = /\bt=["']inlineStr["']/i.test(attrs);
        let val = '';
        if (isInline) {
          val = decodeXmlEntities(body.replace(/<[^>]+>/g, ' ').trim());
        } else {
          const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
          if (vMatch?.[1]) {
            const rawVal = vMatch[1].trim();
            if (isShared) {
              const idx = Number(rawVal);
              val = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : rawVal;
            } else {
              val = decodeXmlEntities(rawVal);
            }
          }
        }
        if (val) cells.push(val);
      }
      if (cells.length > 0) rows.push(cells.join(' | '));
    }

    if (rows.length > 0) {
      out.push(`[${sheetLabel}]\n${rows.join('\n')}`);
    }
  }
  return out.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

export function extractPptxText(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const slides = entries
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.name))
    .sort((a, b) => {
      const na = Number(a.name.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.name.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  const out: string[] = [];
  for (const slide of slides) {
    const slideNum = slide.name.match(/slide(\d+)\.xml/i)?.[1] ?? '?';
    const xml = slide.data.toString('utf8');
    const paragraphs: string[] = [];
    for (const p of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi)) {
      const text = decodeXmlEntities(p[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
      if (text) paragraphs.push(text);
    }
    if (paragraphs.length > 0) {
      out.push(`Slide ${slideNum}:\n${paragraphs.join('\n')}`);
    }
  }
  return out.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractPdfOperatorsText(content: string): string {
  const lines: string[] = [];
  // Match BT ... ET text blocks
  const textBlocks = [...content.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)];
  const targets = textBlocks.length > 0 ? textBlocks.map((m) => m[1]) : [content];

  for (const block of targets) {
    const pieces: string[] = [];
    // Literal strings (...) Tj or TJ arrays [...] TJ
    for (const lit of block.matchAll(/\(([^()]*(?:\\.[^()]*)*)\)\s*(?:Tj|'|")/g)) {
      const decoded = unescapePdfString(lit[1]).trim();
      if (decoded) pieces.push(decoded);
    }
    for (const arrMatch of block.matchAll(/\[([^\]]+)\]\s*TJ/g)) {
      const subPieces: string[] = [];
      for (const lit of arrMatch[1].matchAll(/\(([^()]*(?:\\.[^()]*)*)\)/g)) {
        subPieces.push(unescapePdfString(lit[1]));
      }
      const joined = subPieces.join('').trim();
      if (joined) pieces.push(joined);
    }
    if (pieces.length > 0) {
      lines.push(pieces.join(' '));
    }
  }
  return lines.join('\n').replace(/\s+\n/g, '\n').trim();
}

export function extractPdfText(buffer: Buffer): string {
  const rawLatin = buffer.toString('latin1');
  const extractedChunks: string[] = [];

  // Inflate compressed FlateDecode streams first
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamsInspected = 0;
  while ((match = streamRegex.exec(rawLatin)) !== null && streamsInspected < 120) {
    streamsInspected += 1;
    const rawSlice = buffer.subarray(
      match.index + match[0].indexOf(match[1]),
      match.index + match[0].indexOf(match[1]) + match[1].length,
    );
    let candidateText = '';
    try {
      const inflated = zlib.inflateSync(rawSlice);
      candidateText = inflated.toString('latin1');
    } catch {
      try {
        const inflatedRaw = zlib.inflateRawSync(rawSlice);
        candidateText = inflatedRaw.toString('latin1');
      } catch {
        candidateText = match[1];
      }
    }
    if (candidateText.includes('Tj') || candidateText.includes('TJ') || candidateText.includes('BT')) {
      const t = extractPdfOperatorsText(candidateText);
      if (t) extractedChunks.push(t);
    }
  }

  // Fallback for uncompressed PDFs
  if (extractedChunks.length === 0) {
    const direct = extractPdfOperatorsText(rawLatin);
    if (direct) extractedChunks.push(direct);
  }

  return extractedChunks
    .join('\n')
    .replace(/[^\x20-\x7E\n\r\t\u00A0-\u024F\u0900-\u097F]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS);
}

export function extractStructuredDocumentText(input: {
  buffer: Buffer;
  mimeType: string;
  originalName?: string;
}): { text: string; format: string } {
  const mime = input.mimeType.toLowerCase().trim();
  const ext = (input.originalName || '').split('.').pop()?.toLowerCase() || '';

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'docx'
  ) {
    return { text: extractDocxText(input.buffer), format: 'docx' };
  }
  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    ext === 'xlsx'
  ) {
    return { text: extractXlsxText(input.buffer), format: 'xlsx' };
  }
  if (
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    ext === 'pptx'
  ) {
    return { text: extractPptxText(input.buffer), format: 'pptx' };
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return { text: extractPdfText(input.buffer), format: 'pdf' };
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/typescript' ||
    mime === 'application/csv' ||
    ['txt', 'md', 'csv', 'json', 'ts', 'tsx', 'js', 'py', 'html', 'css', 'sql', 'yaml', 'yml'].includes(ext)
  ) {
    return { text: input.buffer.toString('utf8').slice(0, MAX_EXTRACTED_CHARS), format: ext || 'text' };
  }

  return { text: '', format: mime || ext || 'unknown' };
}
