/**
 * Vesper Structured Output Engine
 *
 * Generates real, standards-compliant downloadable files on demand and when
 * requested in conversation:
 *   - .xlsx (OOXML SpreadsheetML Excel workbook)
 *   - .docx (OOXML WordprocessingML Word document)
 *   - .pptx (OOXML PresentationML PowerPoint deck)
 *   - .pdf  (Valid PDF 1.4 multi-page document)
 *   - .csv, .json, .md, .txt
 *
 * Built with pure Node (`node:zlib`) and standard PKZIP/PDF specs — zero fragile
 * external native binaries.
 */

import crypto from 'node:crypto';
import zlib from 'node:zlib';

export type ExportFormat = 'xlsx' | 'docx' | 'pptx' | 'pdf' | 'csv' | 'json' | 'md' | 'txt';

export interface StructuredExportFile {
  id: string;
  filename: string;
  format: ExportFormat;
  mimeType: string;
  buffer: Buffer;
  sizeBytes: number;
  rowCount: number;
  createdAt: string;
}

export const EXPORT_MIME_TYPES: Record<ExportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// CRC32 table for PKZIP creation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(files: Array<{ name: string; content: Buffer | string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const data = typeof file.content === 'string' ? Buffer.from(file.content, 'utf8') : file.content;
    const nameBuf = Buffer.from(file.name, 'utf8');
    const compressed = zlib.deflateRawSync(data);
    const sum = crc32(data);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, compressed);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function columnLetters(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export function extractTabularRowsFromContent(
  title: string,
  markdownText: string,
): { headers: string[]; rows: string[][] } {
  const lines = markdownText.split(/\r?\n/);

  // 1. Parse GitHub-flavored Markdown tables if present
  const tableLines = lines.filter((l) => /^\s*\|.+\|\s*$/.test(l));
  const dataLines = tableLines.filter((l) => !/^\s*\|[\s:-]+\|\s*$/.test(l.replace(/\|/g, '|')));
  if (dataLines.length >= 2) {
    const splitRow = (line: string) =>
      line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.replace(/\*\*/g, '').trim());
    const headers = splitRow(dataLines[0]);
    const rows = dataLines.slice(1).map(splitRow);
    if (headers.length > 0 && rows.length > 0) {
      return { headers, rows };
    }
  }

  // 2. Fallback: extract section headings + bullet/numbered points into clean structured rows
  const structuredRows: string[][] = [];
  let currentSection = title || 'Overview';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('```')) continue;
    const hMatch = line.match(/^#{1,4}\s+(.+)/);
    if (hMatch) {
      currentSection = hMatch[1].replace(/\*\*/g, '').trim();
      continue;
    }
    const clean = line.replace(/^[-*•\d.)]+\s+/, '').replace(/\*\*/g, '').trim();
    if (clean.length >= 4) {
      const colonIdx = clean.indexOf(':');
      if (colonIdx > 2 && colonIdx < 42) {
        structuredRows.push([
          currentSection,
          clean.slice(0, colonIdx).trim(),
          clean.slice(colonIdx + 1).trim(),
        ]);
      } else {
        structuredRows.push([currentSection, `Item ${structuredRows.length + 1}`, clean]);
      }
    }
  }

  if (structuredRows.length === 0) {
    structuredRows.push([title || 'Summary', 'Content', markdownText.trim().slice(0, 1500)]);
  }

  return {
    headers: ['Section', 'Topic / Field', 'Details'],
    rows: structuredRows,
  };
}

export function generateXlsxBuffer(input: {
  title: string;
  headers: string[];
  rows: string[][];
}): Buffer {
  const allRows = [input.headers, ...input.rows];
  const sharedStrings: string[] = [];
  const sharedMap = new Map<string, number>();

  const internString = (val: string): number => {
    const clean = String(val ?? '').slice(0, 4000);
    const hit = sharedMap.get(clean);
    if (hit !== undefined) return hit;
    const idx = sharedStrings.length;
    sharedStrings.push(clean);
    sharedMap.set(clean, idx);
    return idx;
  };

  const rowsXml = allRows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${columnLetters(cIdx)}${rIdx + 1}`;
          const trimmed = String(cell ?? '').trim();
          const asNum = Number(trimmed);
          if (rIdx > 0 && trimmed !== '' && Number.isFinite(asNum) && /^-?\d+(\.\d+)?$/.test(trimmed)) {
            return `<c r="${ref}"><v>${asNum}</v></c>`;
          }
          const sIdx = internString(trimmed);
          return `<c r="${ref}" t="s"><v>${sIdx}</v></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  const sharedStringsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">` +
    sharedStrings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join('') +
    `</sst>`;

  const sheetXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;

  const safeSheetTitle = escapeXml((input.title || 'Vesper Data').replace(/[\\/?*[\]:]/g, ' ').slice(0, 30) || 'Sheet1');

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${safeSheetTitle}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const wbRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    `</Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
    { name: 'xl/sharedStrings.xml', content: sharedStringsXml },
  ]);
}

export function generateDocxBuffer(input: { title: string; content: string }): Buffer {
  const lines = input.content.replace(/\r\n/g, '\n').split('\n');
  const paragraphsXml: string[] = [
    `<w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">${escapeXml(input.title)}</w:t></w:r></w:p>`,
    `<w:p><w:r><w:t xml:space="preserve"></w:t></w:r></w:p>`,
  ];

  for (const rawLine of lines) {
    const clean = rawLine.replace(/\*\*/g, '').replace(/`/g, '').trimEnd();
    if (!clean) {
      paragraphsXml.push(`<w:p/>`);
      continue;
    }
    const isHeading = /^#{1,4}\s+/.test(clean);
    const text = clean.replace(/^#{1,4}\s+/, '');
    if (isHeading) {
      paragraphsXml.push(
        `<w:p><w:r><w:rPr><w:b/><w:sz w:val="26"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`,
      );
    } else {
      paragraphsXml.push(
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`,
      );
    }
  }

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${paragraphsXml.join('')}<w:sectPr/></w:body></w:document>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

export function generatePptxBuffer(input: { title: string; content: string }): Buffer {
  // Split content into slides by headings or 6-line chunks
  const rawSections = input.content
    .replace(/\r\n/g, '\n')
    .split(/\n(?=#{1,3}\s+)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const slidesData: Array<{ heading: string; bullets: string[] }> = [];
  if (rawSections.length >= 2) {
    for (const sec of rawSections.slice(0, 12)) {
      const lines = sec.split('\n').filter((l) => l.trim());
      const heading = lines[0].replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '').trim();
      const bullets = lines
        .slice(1)
        .map((l) => l.replace(/^[-*•\d.)]+\s+/, '').replace(/\*\*/g, '').trim())
        .filter(Boolean)
        .slice(0, 8);
      slidesData.push({ heading, bullets: bullets.length ? bullets : [heading] });
    }
  } else {
    const lines = input.content
      .split('\n')
      .map((l) => l.replace(/^[-*•#]+\s*/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean);
    for (let i = 0; i < Math.max(1, lines.length); i += 6) {
      slidesData.push({
        heading: i === 0 ? input.title : `${input.title} (Part ${Math.floor(i / 6) + 1})`,
        bullets: lines.slice(i, i + 6),
      });
    }
  }

  const files: Array<{ name: string; content: string }> = [];
  const slideOverrides: string[] = [];
  const presSlideRels: string[] = [];
  const presSlideIds: string[] = [];

  const slideLayoutXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="titleAndObj" preserve="1"><p:cSld name="Title and Content"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sldLayout>`;

  const slideMasterXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;

  const slideMasterRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`;

  const slideLayoutRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;

  slidesData.forEach((s, idx) => {
    const n = idx + 1;
    const bodyParas = s.bullets
      .map(
        (b) =>
          `<a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>${escapeXml(`• ${b.slice(0, 220)}`)}</a:t></a:r></a:p>`,
      )
      .join('');

    const slideXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:cSld><p:spTree>` +
      `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
      `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="457200" y="274638"/><a:ext cx="8229600" cy="900000"/></a:xfrm></p:spPr>` +
      `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2800" b="1"/><a:t>${escapeXml(s.heading.slice(0, 120))}</a:t></a:r></a:p></p:txBody></p:sp>` +
      `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="457200" y="1300000"/><a:ext cx="8229600" cy="4800000"/></a:xfrm></p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${bodyParas}</p:txBody></p:sp>` +
      `</p:spTree></p:cSld></p:sld>`;

    files.push({ name: `ppt/slides/slide${n}.xml`, content: slideXml });
    files.push({
      name: `ppt/slides/_rels/slide${n}.xml.rels`,
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
    });

    slideOverrides.push(
      `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    );
    presSlideRels.push(
      `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/>`,
    );
    presSlideIds.push(`<p:sldId id="${255 + n}" r:id="rId${n + 1}"/>`);
  });

  const presentationXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
    `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
    `<p:sldIdLst>${presSlideIds.join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;

  const presRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
    `${presSlideRels.join('')}</Relationships>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
    `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
    `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
    `${slideOverrides.join('')}</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'ppt/presentation.xml', content: presentationXml },
    { name: 'ppt/_rels/presentation.xml.rels', content: presRels },
    { name: 'ppt/slideMasters/slideMaster1.xml', content: slideMasterXml },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', content: slideMasterRels },
    { name: 'ppt/slideLayouts/slideLayout1.xml', content: slideLayoutXml },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', content: slideLayoutRels },
    ...files,
  ]);
}

function escapePdfLiteral(text: string): string {
  // Replace unsupported non-latin1 chars with safe ASCII transliteration/fallback
  const ascii = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapTextLines(text: string, maxChars = 84): string[] {
  const out: string[] = [];
  for (const rawLine of text.replace(/\r\n/g, '\n').split('\n')) {
    const clean = rawLine.replace(/\*\*/g, '').replace(/`/g, '').trimEnd();
    if (!clean) {
      out.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxChars) {
        if (current) out.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export function generatePdfBuffer(input: { title: string; content: string }): Buffer {
  const lines = [input.title, '='.repeat(Math.min(60, input.title.length)), '', ...wrapTextLines(input.content, 82)];
  const linesPerPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([input.title]);

  // Objects: 1=Catalog, 2=Pages, 3=Font, then pairs (PageObj, ContentObj)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(''); // placeholder for 2 0 obj (Pages)
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);

  let nextObjId = 4;
  for (const pageLines of pages) {
    const pageId = nextObjId;
    const contentId = nextObjId + 1;
    nextObjId += 2;
    pageObjIds.push(pageId);

    const streamOps: string[] = ['BT', '/F1 11 Tf', '50 755 Td', '15 TL'];
    pageLines.forEach((line, idx) => {
      const escaped = escapePdfLiteral(line);
      if (idx === 0) {
        streamOps.push(`(${escaped}) Tj`);
      } else {
        streamOps.push(`T* (${escaped}) Tj`);
      }
    });
    streamOps.push('ET');
    const streamBody = streamOps.join('\n');

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`;

  const parts: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let cursor = Buffer.byteLength(parts[0], 'utf8');
  for (const obj of objects) {
    offsets.push(cursor);
    parts.push(obj);
    cursor += Buffer.byteLength(obj, 'utf8');
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer =
    `${xrefLines.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  parts.push(trailer);

  return Buffer.from(parts.join(''), 'utf8');
}

function escapeCsvField(val: string): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateStructuredExport(input: {
  title: string;
  content: string;
  format: ExportFormat;
}): StructuredExportFile {
  const slug =
    input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'vesper-export';
  const id = `exp-${crypto.randomUUID().slice(0, 8)}`;
  const table = extractTabularRowsFromContent(input.title, input.content);

  let buffer: Buffer;
  let rowCount = table.rows.length;

  switch (input.format) {
    case 'xlsx':
      buffer = generateXlsxBuffer({ title: input.title, headers: table.headers, rows: table.rows });
      break;
    case 'docx':
      buffer = generateDocxBuffer({ title: input.title, content: input.content });
      break;
    case 'pptx':
      buffer = generatePptxBuffer({ title: input.title, content: input.content });
      break;
    case 'pdf':
      buffer = generatePdfBuffer({ title: input.title, content: input.content });
      break;
    case 'csv': {
      const csvLines = [table.headers, ...table.rows].map((r) => r.map(escapeCsvField).join(','));
      buffer = Buffer.from(csvLines.join('\r\n'), 'utf8');
      break;
    }
    case 'json': {
      const objects = table.rows.map((row) => {
        const obj: Record<string, string> = {};
        table.headers.forEach((h, idx) => {
          obj[h] = row[idx] ?? '';
        });
        return obj;
      });
      buffer = Buffer.from(
        JSON.stringify(
          {
            title: input.title,
            generatedAt: new Date().toISOString(),
            rows: objects,
            rawContent: input.content,
          },
          null,
          2,
        ),
        'utf8',
      );
      break;
    }
    case 'md':
      rowCount = input.content.split('\n').length;
      buffer = Buffer.from(`# ${input.title}\n\n${input.content}\n`, 'utf8');
      break;
    default:
      rowCount = input.content.split('\n').length;
      buffer = Buffer.from(`${input.title}\n${'='.repeat(input.title.length)}\n\n${input.content}\n`, 'utf8');
      break;
  }

  return {
    id,
    filename: `${slug}.${input.format}`,
    format: input.format,
    mimeType: EXPORT_MIME_TYPES[input.format],
    buffer,
    sizeBytes: buffer.length,
    rowCount,
    createdAt: new Date().toISOString(),
  };
}

export function detectRequestedExportFormat(userText: string): ExportFormat | null {
  const lower = userText.toLowerCase();
  if (!/\b(export|download|save as|convert to|make this into|generate an?|create an?|turn this into)\b/i.test(lower)) {
    return null;
  }
  if (/\b(excel|xlsx|spreadsheet)\b/i.test(lower)) return 'xlsx';
  if (/\b(word doc|docx|\.docx|word file|ms word)\b/i.test(lower)) return 'docx';
  if (/\b(powerpoint|pptx|slide deck|presentation slides)\b/i.test(lower)) return 'pptx';
  if (/\b(pdf|\.pdf)\b/i.test(lower)) return 'pdf';
  if (/\b(csv|cmms format|cmms export)\b/i.test(lower)) return 'csv';
  if (/\b(json file|as json|\.json)\b/i.test(lower)) return 'json';
  if (/\b(markdown|\.md)\b/i.test(lower)) return 'md';
  return null;
}
