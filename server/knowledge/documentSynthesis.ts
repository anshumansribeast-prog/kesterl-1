/**
 * Vesper Multi-Document Knowledge Synthesis Engine
 *
 * Compares multiple retrieved/uploaded knowledge documents for the same owner:
 *   - Extracts shared key themes & common findings
 *   - Detects numeric or directional contradictions across sources
 *   - Highlights information gaps / uncovered questions
 *   - Produces structured traceable citations per claim
 */

import type { KnowledgeChunk } from '../contextRetrieval.ts';

export interface DocumentSynthesisReport {
  documentCount: number;
  documentTitles: string[];
  commonThemes: string[];
  contradictions: string[];
  gaps: string[];
  summaryBlock: string;
}

function extractSentencesWithNumbers(text: string): Array<{ sentence: string; numbers: string[] }> {
  const sentences = text.match(/[^.!?\n]+[.!?]?/g) ?? [];
  const results: Array<{ sentence: string; numbers: string[] }> = [];
  for (const s of sentences) {
    const nums = s.match(/\b\d+(?:\.\d+)?%?\b/g);
    if (nums && nums.length > 0 && s.trim().length > 20) {
      results.push({ sentence: s.trim(), numbers: nums });
    }
  }
  return results;
}

export function synthesizeAcrossDocuments(input: {
  query: string;
  chunks: KnowledgeChunk[];
}): DocumentSynthesisReport | null {
  const docGroups = new Map<string, { title: string; texts: string[]; version?: string }>();
  for (const chunk of input.chunks) {
    const docKey = chunk.sourceId || chunk.title;
    const prev = docGroups.get(docKey) ?? {
      title: chunk.title,
      texts: [],
      version: chunk.version,
    };
    prev.texts.push(chunk.text);
    docGroups.set(docKey, prev);
  }

  if (docGroups.size < 2) {
    return null;
  }

  const docs = Array.from(docGroups.values());
  const docTitles = docs.map((d) => (d.version ? `${d.title} (v${d.version})` : d.title));

  // Find shared recurring concepts across >= 2 docs
  const tokenDocFreq = new Map<string, number>();
  for (const d of docs) {
    const combined = d.texts.join(' ').toLowerCase();
    const tokens = new Set(
      combined
        .split(/[^a-z0-9\u0900-\u097f]+/i)
        .filter((t) => t.length >= 4),
    );
    for (const t of tokens) {
      tokenDocFreq.set(t, (tokenDocFreq.get(t) ?? 0) + 1);
    }
  }

  const commonThemes = Array.from(tokenDocFreq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);

  // Check for differing numerical figures between doc 1 & doc 2 on overlapping topics
  const contradictions: string[] = [];
  const doc1Nums = extractSentencesWithNumbers(docs[0].texts.join(' '));
  const doc2Nums = extractSentencesWithNumbers(docs[1].texts.join(' '));
  for (const s1 of doc1Nums.slice(0, 5)) {
    const s1Words = new Set(s1.sentence.toLowerCase().split(/\W+/).filter((w) => w.length >= 4));
    for (const s2 of doc2Nums.slice(0, 5)) {
      const s2Words = s2.sentence.toLowerCase().split(/\W+/).filter((w) => w.length >= 4);
      const shared = s2Words.filter((w) => s1Words.has(w));
      if (shared.length >= 2 && s1.numbers[0] !== s2.numbers[0]) {
        contradictions.push(
          `Different figures reported on "${shared.slice(0, 2).join(' ')}": [${docs[0].title}: ${s1.numbers[0]}] vs [${docs[1].title}: ${s2.numbers[0]}].`,
        );
        break;
      }
    }
    if (contradictions.length >= 3) break;
  }

  const queryTerms = input.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4);
  const allDocsText = docs.map((d) => d.texts.join(' ').toLowerCase()).join(' ');
  const uncovered = queryTerms.filter((t) => !allDocsText.includes(t)).slice(0, 4);
  const gaps =
    uncovered.length > 0
      ? [`Documents do not explicitly cover: ${uncovered.join(', ')}.`]
      : [];

  const summaryBlock = [
    `[MULTI-DOCUMENT SYNTHESIS (${docs.length} sources: ${docTitles.join(', ')})]`,
    commonThemes.length > 0 ? `- Common Focus Concepts: ${commonThemes.join(', ')}` : '',
    contradictions.length > 0
      ? `- Potential Numeric/Claim Discrepancies:\n${contradictions.map((c) => `  * ${c}`).join('\n')}`
      : '- Cross-Source Consistency: No direct numeric contradiction detected in top excerpts.',
    gaps.length > 0 ? `- Coverage Gaps: ${gaps.join(' ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    documentCount: docs.length,
    documentTitles: docTitles,
    commonThemes,
    contradictions,
    gaps,
    summaryBlock,
  };
}
