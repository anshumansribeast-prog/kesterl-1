/**
 * Pure, zero-dependency HTML/CSS/JS splitter and PKZIP (STORE) archive builder
 * for exporting generated websites from the live Website Builder.
 */

import {
  generateDefaultSitemapPages,
  generateXmlSitemap,
  generateJsonSitemap,
} from './sitemapGenerator.ts';

export interface SplitWebsiteFiles {
  slug: string;
  indexHtml: string;
  stylesCss: string;
  scriptJs: string;
  hasModuleScript: boolean;
  sitemapXml: string;
  sitemapJson: string;
}

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
}

export interface ParsedZipEntry {
  name: string;
  content: string;
  crc32: number;
  size: number;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function slugifyWebsiteTitle(title?: string): string {
  const cleaned = (title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'vesper-website';
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function dedentBlock(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!normalized) return '';
  const lines = normalized.split('\n');
  let minIndent = Infinity;
  for (const line of lines) {
    if (!line.trim()) continue;
    const match = line.match(/^(\s+)/);
    const len = match ? match[1].length : 0;
    if (len < minIndent) minIndent = len;
  }
  if (!Number.isFinite(minIndent) || minIndent === 0) return normalized;
  return lines.map((line) => (line.length >= minIndent ? line.slice(minIndent) : line)).join('\n');
}

function isExecutableInlineScript(attrString: string): { executable: boolean; isModule: boolean } {
  if (/\bsrc\s*=/i.test(attrString)) {
    return { executable: false, isModule: false };
  }
  const typeMatch = attrString.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const rawType = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').trim().toLowerCase();
  if (!rawType) {
    return { executable: true, isModule: false };
  }
  if (rawType === 'module') {
    return { executable: true, isModule: true };
  }
  if (
    rawType === 'text/javascript' ||
    rawType === 'application/javascript' ||
    rawType === 'text/ecmascript' ||
    rawType === 'application/ecmascript'
  ) {
    return { executable: true, isModule: false };
  }
  return { executable: false, isModule: false };
}

/**
 * Splits a single-file HTML document into linked `index.html`, `styles.css`, and `script.js`.
 * External stylesheets/scripts and non-JS data scripts (e.g., `application/ld+json`) stay inline in HTML.
 */
export function splitHtmlProjectFiles(rawHtml: string, title?: string): SplitWebsiteFiles {
  const slug = slugifyWebsiteTitle(title);
  const cssBlocks: string[] = [];
  const jsBlocks: string[] = [];
  let hasModuleScript = false;

  let html = (rawHtml || '').replace(/\r\n/g, '\n');

  // Extract inline <style> blocks
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (match, attrs: string, body: string) => {
    if (/\bdata-keep-inline\b/i.test(attrs)) {
      return match;
    }
    const cleaned = dedentBlock(body);
    if (cleaned) cssBlocks.push(cleaned);
    return '';
  });

  // Extract inline executable <script> blocks (preserving external src & JSON/data blocks)
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match, attrs: string, body: string) => {
    const { executable, isModule } = isExecutableInlineScript(attrs);
    if (!executable) {
      return match;
    }
    const cleaned = dedentBlock(body);
    if (cleaned) {
      if (isModule) hasModuleScript = true;
      jsBlocks.push(cleaned);
    }
    return '';
  });

  // Collapse excessive blank lines left after removing inline tags
  html = html.replace(/\n{3,}/g, '\n\n').trim();

  const stylesCss =
    cssBlocks.length > 0
      ? `${cssBlocks.join('\n\n')}\n`
      : '/* Add custom styles for your website here */\n';

  const scriptJs =
    jsBlocks.length > 0
      ? `${jsBlocks.join('\n\n')}\n`
      : '// Add custom JavaScript interactions for your website here\n';

  const cssLinkTag = '  <link rel="stylesheet" href="./styles.css">';
  const jsScriptTag = hasModuleScript
    ? '  <script type="module" src="./script.js"></script>'
    : '  <script src="./script.js" defer></script>';

  const hasDocType = /<!doctype\s+html/i.test(html);
  const hasHtmlTag = /<html\b/i.test(html);

  const sitemapPages = generateDefaultSitemapPages(title || 'Vesper Website', 'Advanced Web Project');
  const sitemapXml = generateXmlSitemap(sitemapPages);
  const sitemapJson = generateJsonSitemap(sitemapPages, title || 'Vesper Website', 'Advanced Web Project');

  if (!hasHtmlTag) {
    const safeTitle = escapeHtmlAttr(title?.trim() || 'Vesper Website');
    const indexHtml = [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="UTF-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
      `  <title>${safeTitle}</title>`,
      cssLinkTag,
      '</head>',
      '<body>',
      html,
      jsScriptTag,
      '</body>',
      '</html>',
      '',
    ].join('\n');
    return { slug, indexHtml, stylesCss, scriptJs, hasModuleScript, sitemapXml, sitemapJson };
  }

  let finalHtml = hasDocType ? html : `<!DOCTYPE html>\n${html}`;

  if (!/href\s*=\s*["'](?:\.\/)?styles\.css["']/i.test(finalHtml)) {
    if (/<\/head>/i.test(finalHtml)) {
      finalHtml = finalHtml.replace(/<\/head>/i, `${cssLinkTag}\n</head>`);
    } else if (/<html\b[^>]*>/i.test(finalHtml)) {
      finalHtml = finalHtml.replace(
        /<html\b[^>]*>/i,
        (tag) => `${tag}\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n${cssLinkTag}\n</head>`,
      );
    } else {
      finalHtml = `${cssLinkTag}\n${finalHtml}`;
    }
  }

  if (!/src\s*=\s*["'](?:\.\/)?script\.js["']/i.test(finalHtml)) {
    if (/<\/body>/i.test(finalHtml)) {
      finalHtml = finalHtml.replace(/<\/body>/i, `${jsScriptTag}\n</body>`);
    } else if (/<\/html>/i.test(finalHtml)) {
      finalHtml = finalHtml.replace(/<\/html>/i, `${jsScriptTag}\n</html>`);
    } else {
      finalHtml = `${finalHtml}\n${jsScriptTag}`;
    }
  }

  if (!finalHtml.endsWith('\n')) finalHtml += '\n';

  return { slug, indexHtml: finalHtml, stylesCss, scriptJs, hasModuleScript, sitemapXml, sitemapJson };
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

function writeU16(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
}

function writeU32(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
  target[offset + 2] = (value >>> 16) & 0xff;
  target[offset + 3] = (value >>> 24) & 0xff;
}

function readU16(src: Uint8Array, offset: number): number {
  return src[offset] | (src[offset + 1] << 8);
}

function readU32(src: Uint8Array, offset: number): number {
  return (
    (src[offset] |
      (src[offset + 1] << 8) |
      (src[offset + 2] << 16) |
      (src[offset + 3] << 24)) >>>
    0
  );
}

function sanitizeZipPath(name: string): string {
  return name
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/');
}

/**
 * Builds a spec-compliant PKZIP archive using uncompressed STORE method (method 0)
 * with accurate CRC-32 checksums and UTF-8 filename flags.
 */
export function buildZipArchive(
  entries: ZipEntryInput[],
  timestamp: Date = new Date(),
): Uint8Array {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = toDosDateTime(timestamp);
  const utf8Flag = 0x0800;

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = sanitizeZipPath(entry.name);
    if (!safeName) continue;
    const nameBytes = encoder.encode(safeName);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = computeCrc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    writeU32(localHeader, 0, 0x04034b50); // signature
    writeU16(localHeader, 4, 20); // version needed (2.0)
    writeU16(localHeader, 6, utf8Flag); // general purpose bit flag
    writeU16(localHeader, 8, 0); // compression method: STORE
    writeU16(localHeader, 10, dosTime);
    writeU16(localHeader, 12, dosDate);
    writeU32(localHeader, 14, crc);
    writeU32(localHeader, 18, size);
    writeU32(localHeader, 22, size);
    writeU16(localHeader, 26, nameBytes.length);
    writeU16(localHeader, 28, 0); // extra field length
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    writeU32(centralHeader, 0, 0x02014b50); // signature
    writeU16(centralHeader, 4, 20); // version made by
    writeU16(centralHeader, 6, 20); // version needed
    writeU16(centralHeader, 8, utf8Flag);
    writeU16(centralHeader, 10, 0); // STORE
    writeU16(centralHeader, 12, dosTime);
    writeU16(centralHeader, 14, dosDate);
    writeU32(centralHeader, 16, crc);
    writeU32(centralHeader, 20, size);
    writeU32(centralHeader, 24, size);
    writeU16(centralHeader, 28, nameBytes.length);
    writeU16(centralHeader, 30, 0); // extra field len
    writeU16(centralHeader, 32, 0); // comment len
    writeU16(centralHeader, 34, 0); // disk start
    writeU16(centralHeader, 36, 0); // internal attr
    writeU32(centralHeader, 38, 0); // external attr
    writeU32(centralHeader, 42, offset); // relative offset of local header
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralDirOffset = offset;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  writeU32(eocd, 0, 0x06054b50);
  writeU16(eocd, 4, 0); // disk number
  writeU16(eocd, 6, 0); // disk with central dir
  writeU16(eocd, 8, centralParts.length);
  writeU16(eocd, 10, centralParts.length);
  writeU32(eocd, 12, centralDirSize);
  writeU32(eocd, 16, centralDirOffset);
  writeU16(eocd, 20, 0); // comment len

  const totalLength = offset + centralDirSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

/**
 * Unpacks entries from a STORE-encoded PKZIP archive for roundtrip validation and tests.
 */
export function parseZipArchiveEntries(zipBytes: Uint8Array): ParsedZipEntry[] {
  const decoder = new TextDecoder();
  const entries: ParsedZipEntry[] = [];
  let cursor = 0;
  while (cursor + 30 <= zipBytes.length) {
    const sig = readU32(zipBytes, cursor);
    if (sig !== 0x04034b50) break;
    const method = readU16(zipBytes, cursor + 8);
    if (method !== 0) {
      throw new Error(`Unsupported compression method: ${method}`);
    }
    const crc = readU32(zipBytes, cursor + 14);
    const compressedSize = readU32(zipBytes, cursor + 18);
    const nameLen = readU16(zipBytes, cursor + 26);
    const extraLen = readU16(zipBytes, cursor + 28);
    const nameStart = cursor + 30;
    const nameEnd = nameStart + nameLen;
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBytes.length) {
      throw new Error('Truncated ZIP archive entry.');
    }
    const name = decoder.decode(zipBytes.subarray(nameStart, nameEnd));
    const rawData = zipBytes.subarray(dataStart, dataEnd);
    const actualCrc = computeCrc32(rawData);
    if (actualCrc !== crc) {
      throw new Error(`CRC-32 mismatch for entry "${name}".`);
    }
    entries.push({
      name,
      content: decoder.decode(rawData),
      crc32: crc,
      size: compressedSize,
    });
    cursor = dataEnd;
  }
  return entries;
}

export function createWebsiteProjectZipBytes(html: string, title?: string): {
  filename: string;
  zipBytes: Uint8Array;
  files: SplitWebsiteFiles;
} {
  const files = splitHtmlProjectFiles(html, title);
  const zipBytes = buildZipArchive([
    { name: 'index.html', content: files.indexHtml },
    { name: 'styles.css', content: files.stylesCss },
    { name: 'script.js', content: files.scriptJs },
    { name: 'sitemap.xml', content: files.sitemapXml },
    { name: 'sitemap.json', content: files.sitemapJson },
  ]);
  return {
    filename: `${files.slug}.zip`,
    zipBytes,
    files,
  };
}

export function downloadWebsiteProjectZip(html: string, title?: string): {
  filename: string;
  byteLength: number;
} {
  const { filename, zipBytes } = createWebsiteProjectZipBytes(html, title);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  const blob = new Blob([copy], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { filename, byteLength: zipBytes.byteLength };
}
