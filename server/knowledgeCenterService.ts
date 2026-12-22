import crypto from 'node:crypto';
import type {
  KnowledgeCitation,
  KnowledgeDocumentChunkRecord,
  KnowledgeDocumentRecord,
  KnowledgeFlashcard,
  KnowledgeFlashcardDeck,
  KnowledgeLibraryDocument,
  KnowledgeSynthesisMode,
  KnowledgeSynthesisResponse,
  VerifiedFact,
} from '../src/types/assistant.ts';
import { retrieveContextChunks } from './contextRetrieval.ts';
import {
  embedText,
  generateChatGptStyleReply,
  hasGeminiApiKey,
} from './gemini.ts';
import { ingestKnowledgeDocument } from './knowledgeIngestion.ts';
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import { isPrivateOrUnsafeHost } from './toolExecutor.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'can', 'will', 'would',
  'should', 'could', 'about', 'into', 'over', 'after', 'before', 'between',
  'their', 'there', 'they', 'them', 'what', 'when', 'where', 'which', 'while',
  'how', 'why', 'who', 'all', 'any', 'both', 'each', 'more', 'most', 'other',
  'some', 'such', 'than', 'then', 'also', 'only', 'just', 'very', 'been',
]);

export function estimateReadingMetrics(text: string): {
  wordCount: number;
  readingTimeMin: number;
  excerpt: string;
} {
  const clean = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean ? clean.split(' ').filter(Boolean) : [];
  const wordCount = words.length;
  const readingTimeMin = Math.max(1, Math.ceil(wordCount / 220));
  const excerpt = clean.slice(0, 220).trim() + (clean.length > 220 ? '…' : '');
  return { wordCount, readingTimeMin, excerpt };
}

export function enrichLibraryDocument(
  doc: KnowledgeDocumentRecord,
  rawText?: string,
): KnowledgeLibraryDocument {
  const metrics = estimateReadingMetrics(rawText || doc.title);
  const fallbackWords = Math.max(metrics.wordCount, Math.round(doc.charCount / 6));
  return {
    ...doc,
    excerpt: rawText ? metrics.excerpt : `${doc.sourceType.replace(/_/g, ' ')} · ${doc.chunkCount} indexed chunks`,
    wordCount: rawText ? metrics.wordCount : fallbackWords,
    readingTimeMin: Math.max(1, Math.ceil((rawText ? metrics.wordCount : fallbackWords) / 220)),
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 1114111
        ? String.fromCodePoint(code)
        : '';
    });
}

export function extractReadableTextFromHtml(
  html: string,
  fallbackTitle = 'Clipped Web Article',
): { title: string; text: string; publisher?: string } {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const siteMatch = html.match(
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
  );
  const title = decodeHtmlEntities(titleMatch?.[1] || fallbackTitle)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  const publisher = siteMatch?.[1]
    ? decodeHtmlEntities(siteMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 100)
    : undefined;

  let body = html;
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (articleMatch && articleMatch[1].length > 350) {
    body = articleMatch[1];
  } else if (mainMatch && mainMatch[1].length > 350) {
    body = mainMatch[1];
  }

  body = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|iframe|nav|footer|header|aside)[^>]*>[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<(p|div|section|br|tr)[^>]*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const lines = decodeHtmlEntities(body)
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const deduped: string[] = [];
  for (const line of lines) {
    if (deduped[deduped.length - 1] !== line) {
      deduped.push(line);
    }
  }

  return {
    title: title || fallbackTitle,
    text: deduped.join('\n\n').slice(0, 120000),
    publisher,
  };
}

export async function clipPublicWebUrl(rawUrl: string): Promise<{
  ok: boolean;
  error?: string;
  title?: string;
  content?: string;
  publisher?: string;
  finalUrl?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Please enter a valid http:// or https:// URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs can be clipped.' };
  }
  if (isPrivateOrUnsafeHost(parsed.toString())) {
    return { ok: false, error: 'Private, loopback, and internal network addresses are blocked.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'KestrelKnowledgeClipper/1.0 (+https://kestrel.local)',
        Accept: 'text/html,text/plain,text/markdown;q=0.9,*/*;q=0.5',
      },
    });
    if (!res.ok) {
      return { ok: false, error: `Source returned HTTP ${res.status}.` };
    }
    const finalUrl = res.url || parsed.toString();
    if (isPrivateOrUnsafeHost(finalUrl)) {
      return { ok: false, error: 'Redirect to private or internal host was blocked.' };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      !contentType.includes('text/') &&
      !contentType.includes('json') &&
      !contentType.includes('xml') &&
      contentType !== ''
    ) {
      return { ok: false, error: `Unsupported content type: ${contentType}` };
    }

    const rawText = (await res.text()).slice(0, 1_500_000);
    const hostname = new URL(finalUrl).hostname.replace(/^www\./, '');
    if (contentType.includes('html') || /<html|<body|<p>/i.test(rawText.slice(0, 1000))) {
      const extracted = extractReadableTextFromHtml(rawText, hostname);
      if (extracted.text.length < 40) {
        return {
          ok: false,
          error: 'Page did not contain enough readable text (it may require JavaScript rendering).',
        };
      }
      return {
        ok: true,
        title: extracted.title,
        content: extracted.text,
        publisher: extracted.publisher || hostname,
        finalUrl,
      };
    }

    const cleanPlain = rawText.trim().slice(0, 120000);
    if (cleanPlain.length < 20) {
      return { ok: false, error: 'Remote text file is empty or too short.' };
    }
    return {
      ok: true,
      title: parsed.pathname.split('/').pop() || hostname,
      content: cleanPlain,
      publisher: hostname,
      finalUrl,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Request timed out after 10 seconds.'
          : `Unable to fetch URL: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function tokenizeTerms(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

export function computeRelatedDocuments(
  target: { id: string; title: string; text: string },
  candidates: Array<{ id: string; title: string; text: string }>,
  limit = 4,
): Array<{ id: string; title: string; score: number }> {
  const targetTerms = tokenizeTerms(`${target.title} ${target.text.slice(0, 3000)}`);
  if (targetTerms.size === 0) return [];

  const scored = candidates
    .filter((c) => c.id !== target.id)
    .map((c) => {
      const cTerms = tokenizeTerms(`${c.title} ${c.text.slice(0, 3000)}`);
      let shared = 0;
      for (const t of targetTerms) {
        if (cTerms.has(t)) shared += 1;
      }
      const denom = Math.sqrt(targetTerms.size * Math.max(1, cTerms.size));
      return { id: c.id, title: c.title, score: denom > 0 ? shared / denom : 0 };
    })
    .filter((x) => x.score >= 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map((s) => ({ ...s, score: Number(s.score.toFixed(2)) }));
}

export function extractDeterministicKeyTakeaways(
  text: string,
  maxItems = 5,
): string[] {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\r\n/g, '\n');

  const bulletCandidates: string[] = [];
  const sentenceCandidates: string[] = [];

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      const item = bulletMatch[1].replace(/\*\*/g, '').trim();
      if (item.length >= 24 && item.length <= 220) bulletCandidates.push(item);
      continue;
    }
    const sentences = line
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.replace(/\*\*/g, '').trim())
      .filter((s) => s.length >= 35 && s.length <= 240);
    sentenceCandidates.push(...sentences);
  }

  const scoreSentence = (s: string): number => {
    let score = 0;
    if (/\d+%|\d{4}|\b\d+(\.\d+)?\b/.test(s)) score += 2.2;
    if (/\b(is|are|means|enables|requires|provides|defines|improves|reduces|key|core|primary|must|recommended)\b/i.test(s)) {
      score += 1.8;
    }
    if (s.includes(':')) score += 1.4;
    if (s.length >= 60 && s.length <= 165) score += 1.2;
    return score;
  };

  const merged = [...bulletCandidates, ...sentenceCandidates]
    .map((textItem) => ({ textItem, score: scoreSentence(textItem) }))
    .sort((a, b) => b.score - a.score);

  const unique: string[] = [];
  const seenPrefixes = new Set<string>();
  for (const item of merged) {
    const key = item.textItem.toLowerCase().slice(0, 42);
    if (seenPrefixes.has(key)) continue;
    seenPrefixes.add(key);
    unique.push(item.textItem);
    if (unique.length >= maxItems) break;
  }

  return unique;
}

export function buildDeterministicSynthesis(input: {
  mode: KnowledgeSynthesisMode;
  query: string;
  citations: KnowledgeCitation[];
  singleDocTitle?: string;
  singleDocText?: string;
}): { answer: string; keyTakeaways: string[] } {
  const { mode, query, citations, singleDocTitle, singleDocText } = input;

  if (mode === 'tldr' && singleDocText) {
    const takeaways = extractDeterministicKeyTakeaways(singleDocText, 5);
    const metrics = estimateReadingMetrics(singleDocText);
    const firstPara =
      singleDocText
        .split(/\n{2,}/)
        .map((p) => p.replace(/^#+\s*/g, '').replace(/\*\*/g, '').trim())
        .find((p) => p.length >= 50) || metrics.excerpt;
    const answer = [
      `### Executive Summary — ${singleDocTitle || 'Document'}`,
      '',
      firstPara.slice(0, 420),
      '',
      takeaways.length > 0 ? '### Key Takeaways' : '',
      ...takeaways.map((t) => `- ${t}`),
      '',
      `_Length: ~${metrics.wordCount} words (${metrics.readingTimeMin} min read)._`,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
    return { answer, keyTakeaways: takeaways };
  }

  if (citations.length === 0) {
    return {
      answer:
        `No indexed documents or verified facts matched **"${query}"** yet.\n\n` +
        `Use **Add & Import** to write a note, upload Markdown/text files, clip a web URL, or generate a sourced Research Brief.`,
      keyTakeaways: [],
    };
  }

  if (mode === 'gaps') {
    const thinCitations = citations.filter((c) => c.excerpt.length < 180);
    const missingUrls = citations.filter((c) => !c.sourceUrl);
    const queryTerms = Array.from(tokenizeTerms(query));
    const corpusText = citations.map((c) => `${c.title} ${c.excerpt}`).join(' ').toLowerCase();
    const missingTerms = queryTerms.filter((t) => !corpusText.includes(t));

    const gapLines: string[] = [];
    if (missingTerms.length > 0) {
      gapLines.push(`- **Uncovered concepts:** No direct matches found for ${missingTerms.map((t) => `\`${t}\``).join(', ')}.`);
    }
    if (thinCitations.length > 0) {
      gapLines.push(
        `- **Thin coverage (${thinCitations.length} source${thinCitations.length === 1 ? '' : 's'}):** ${thinCitations.map((c) => `"${c.title}" [${c.index}]`).join(', ')} contain brief excerpts — expand with detailed examples or data.`,
      );
    }
    if (missingUrls.length > 0) {
      gapLines.push(
        `- **Missing external provenance (${missingUrls.length}):** Add source URLs or citations to ${missingUrls.slice(0, 4).map((c) => `[${c.index}]`).join(', ')} to strengthen verification.`,
      );
    }
    if (citations.length < 3) {
      gapLines.push(`- **Limited source diversity:** Only ${citations.length} relevant source(s) found. Adding a second independent reference enables cross-checking.`);
    }
    gapLines.push('- **Suggested next step:** Generate a live Research Brief or clip an authoritative article on the missing angle above.');

    const answer = [
      `### Knowledge Gap Analysis — ${query}`,
      '',
      `Audited **${citations.length}** matching source(s) from your library:`,
      '',
      ...gapLines,
    ].join('\n');

    return {
      answer,
      keyTakeaways: gapLines.map((l) => l.replace(/^-\s+\*\*/g, '').replace(/\*\*/g, '')).slice(0, 5),
    };
  }

  if (mode === 'compare') {
    const rows = citations.slice(0, 5).map((c) => {
      const snippet = c.excerpt.replace(/\|/g, '/').replace(/\n+/g, ' ').slice(0, 140);
      const kind = c.sourceKind === 'verified_fact' ? 'Verified Fact' : 'Document';
      return `| [${c.index}] ${c.title.slice(0, 38)} | ${kind} | ${Math.round(c.score * 100)}% | ${snippet}… |`;
    });
    const answer = [
      `### Source Comparison — ${query}`,
      '',
      '| Source | Type | Relevance | Key Excerpt |',
      '| --- | --- | --- | --- |',
      ...rows,
      '',
      `Comparing **${citations.length}** relevant entries. Click any citation number below to inspect or edit the full record.`,
    ].join('\n');
    return {
      answer,
      keyTakeaways: citations.slice(0, 4).map((c) => `[${c.index}] ${c.title}: ${c.excerpt.slice(0, 110).replace(/\n+/g, ' ')}…`),
    };
  }

  // Default: cited answer
  const takeaways = extractDeterministicKeyTakeaways(
    citations.map((c) => c.excerpt).join('\n'),
    4,
  );
  const lines = [
    `### Synthesized Answer — ${query}`,
    '',
    `Based on **${citations.length}** matching source${citations.length === 1 ? '' : 's'} in your Knowledge Center:`,
    '',
    ...citations.slice(0, 5).map((c) => {
      const cleanExcerpt = c.excerpt.replace(/\s+/g, ' ').trim();
      return `- **${c.title}** [${c.index}]: ${cleanExcerpt.slice(0, 260)}${cleanExcerpt.length > 260 ? '…' : ''}`;
    }),
  ];
  return {
    answer: lines.join('\n'),
    keyTakeaways: takeaways,
  };
}

export async function synthesizeKnowledgeLibrary(input: {
  mode: KnowledgeSynthesisMode;
  query: string;
  verifiedFacts: VerifiedFact[];
  knowledgeChunks: KnowledgeDocumentChunkRecord[];
  singleDoc?: { id: string; title: string; rawText: string };
}): Promise<KnowledgeSynthesisResponse> {
  const mode = input.mode;
  const query = input.query.trim() || input.singleDoc?.title || 'Knowledge Library Overview';

  let citations: KnowledgeCitation[] = [];
  if (mode === 'tldr' && input.singleDoc) {
    citations = [
      {
        index: 1,
        id: input.singleDoc.id,
        sourceKind: 'document',
        title: input.singleDoc.title,
        excerpt: input.singleDoc.rawText.slice(0, 280),
        score: 1,
      },
    ];
  } else {
    const retrieved = retrieveContextChunks({
      query,
      verifiedFacts: input.verifiedFacts,
      knowledgeChunks: input.knowledgeChunks,
      topK: 6,
      minScore: 0.14,
    });
    citations = retrieved.map((chunk, idx) => ({
      index: idx + 1,
      id: chunk.sourceId || chunk.id,
      sourceKind: chunk.sourceType === 'verified_fact' ? 'verified_fact' : 'document',
      title: chunk.title,
      heading: chunk.heading,
      excerpt: chunk.text.slice(0, 360),
      sourceUrl: chunk.sourceUrl,
      score: Number(chunk.score.toFixed(2)),
    }));
  }

  // Try real Gemini synthesis when configured; fallback cleanly to extractive synthesis
  if (hasGeminiApiKey() && (citations.length > 0 || input.singleDoc)) {
    try {
      const sourceBlock =
        mode === 'tldr' && input.singleDoc
          ? `[1] ${input.singleDoc.title}\n${input.singleDoc.rawText.slice(0, 8000)}`
          : citations
              .map(
                (c) =>
                  `[${c.index}] Title: ${c.title}${c.heading ? ` (${c.heading})` : ''}\n${c.excerpt}`,
              )
              .join('\n\n');

      const instruction =
        mode === 'tldr'
          ? 'Summarize the document below in Markdown with a crisp 2-sentence executive summary followed by 4-5 concise bullet Key Takeaways.'
          : mode === 'gaps'
            ? `Analyze the knowledge base excerpts below for the topic "${query}". Identify what is well covered, what specific facts/perspectives/data are missing, and recommend 3 concrete documents to add next. Cite sources using [1], [2], etc.`
            : mode === 'compare'
              ? `Compare and contrast the sources below regarding "${query}". Highlight agreements, nuances, or differences in a clean Markdown table or structured bullets. Cite sources with [1], [2].`
              : `Answer "${query}" strictly grounded in the sources below. Use inline citations like [1], [2] after claims. If something is not covered in the sources, state that clearly instead of guessing.`;

      const reply = await generateChatGptStyleReply({
        systemInstruction:
          'You are Kestrel Knowledge Desk — a rigorous, citation-first research librarian. Never fabricate citations outside the provided numbered sources.',
        history: [],
        userText: `${instruction}\n\n---\nSOURCES:\n${sourceBlock}`,
      });

      if (reply && reply.text.trim().length > 40) {
        const takeaways = extractDeterministicKeyTakeaways(reply.text, 5);
        return {
          mode,
          query,
          answer: reply.text.trim(),
          keyTakeaways: takeaways,
          citations,
          providerUsed: 'gemini',
          generatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Gracefully fall through to deterministic extractive synthesis
    }
  }

  const fallback = buildDeterministicSynthesis({
    mode,
    query,
    citations,
    singleDocTitle: input.singleDoc?.title,
    singleDocText: input.singleDoc?.rawText,
  });

  return {
    mode,
    query,
    answer: fallback.answer,
    keyTakeaways: fallback.keyTakeaways,
    citations,
    providerUsed: 'extractive',
    generatedAt: new Date().toISOString(),
  };
}

export function buildDeterministicFlashcards(input: {
  topic: string;
  sourceTitle: string;
  text: string;
  maxCards?: number;
}): KnowledgeFlashcard[] {
  const maxCards = Math.min(10, Math.max(2, input.maxCards ?? 6));
  const cards: KnowledgeFlashcard[] = [];
  const usedQuestions = new Set<string>();

  const pushCard = (question: string, answer: string, hint?: string) => {
    const cleanQ = question.replace(/\*\*/g, '').replace(/^#+\s*/, '').trim();
    const cleanA = answer.replace(/\*\*/g, '').trim();
    if (cleanQ.length < 10 || cleanA.length < 18) return;
    const key = cleanQ.toLowerCase().slice(0, 48);
    if (usedQuestions.has(key)) return;
    usedQuestions.add(key);
    cards.push({
      id: `fc-${crypto.createHash('sha1').update(`${input.sourceTitle}:${cleanQ}`).digest('hex').slice(0, 10)}`,
      question: cleanQ,
      answer: cleanA.slice(0, 420),
      sourceTitle: input.sourceTitle,
      hint,
    });
  };

  // 1. Heading -> following paragraph cards
  const sections = input.text.split(/\n(?=#{1,3}\s+)/);
  for (const section of sections) {
    if (cards.length >= maxCards) break;
    const match = section.match(/^#{1,3}\s+([^\n]+)\n+([\s\S]+)/);
    if (!match) continue;
    const heading = match[1].trim();
    const body = match[2]
      .replace(/```[\s\S]*?```/g, '')
      .replace(/\n+/g, ' ')
      .trim();
    if (heading.length >= 4 && heading.length <= 72 && body.length >= 30) {
      pushCard(
        `What does "${heading}" cover in ${input.sourceTitle}?`,
        body.slice(0, 320),
        heading.split(' ').slice(0, 2).join(' '),
      );
    }
  }

  // 2. Definition bullet cards ("- **Term**: explanation")
  for (const rawLine of input.text.split('\n')) {
    if (cards.length >= maxCards) break;
    const defMatch = rawLine.trim().match(/^[-*•]\s+\*{0,2}([^:*]{3,52})\*{0,2}:\s+(.{20,})$/);
    if (defMatch) {
      pushCard(`Define or explain: ${defMatch[1].trim()}`, defMatch[2].trim());
    }
  }

  // 3. Key takeaway sentence completion cards
  if (cards.length < maxCards) {
    const takeaways = extractDeterministicKeyTakeaways(input.text, maxCards * 2);
    for (const sentence of takeaways) {
      if (cards.length >= maxCards) break;
      const isMatch = sentence.match(/^([A-Z][^.?!:]{3,48})\s+(is|are|refers to|means|provides|enables)\s+(.{18,})/i);
      if (isMatch) {
        pushCard(`What ${isMatch[2].toLowerCase()} ${isMatch[1].trim()}?`, sentence);
      } else {
        pushCard(`Recall a key point about ${input.topic || input.sourceTitle}:`, sentence);
      }
    }
  }

  return cards.slice(0, maxCards);
}

export async function generateStudyFlashcards(input: {
  topic: string;
  documentId?: string;
  sourceTitle: string;
  text: string;
  maxCards?: number;
}): Promise<KnowledgeFlashcardDeck> {
  const maxCards = Math.min(10, Math.max(3, input.maxCards ?? 6));

  if (hasGeminiApiKey() && input.text.trim().length > 60) {
    try {
      const reply = await generateChatGptStyleReply({
        systemInstruction:
          'You create active-recall study flashcards from source notes. Respond ONLY with a valid JSON array of objects: [{"question": string, "answer": string, "hint": string}].',
        history: [],
        userText: `Create ${maxCards} concise, accurate flashcards strictly from the text below about "${input.sourceTitle}".\n\n${input.text.slice(0, 6500)}`,
      });
      const jsonMatch = reply?.text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as Array<{
          question?: string;
          answer?: string;
          hint?: string;
        }>;
        const validCards: KnowledgeFlashcard[] = parsed
          .filter((c) => c && typeof c.question === 'string' && typeof c.answer === 'string')
          .slice(0, maxCards)
          .map((c, idx) => ({
            id: `fc-g-${idx}-${crypto.randomUUID().slice(0, 6)}`,
            question: c.question!.trim(),
            answer: c.answer!.trim(),
            sourceTitle: input.sourceTitle,
            hint: typeof c.hint === 'string' ? c.hint.trim() : undefined,
          }));
        if (validCards.length >= 2) {
          return {
            topic: input.topic,
            documentId: input.documentId,
            cards: validCards,
            providerUsed: 'gemini',
            generatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback to deterministic card extraction
    }
  }

  return {
    topic: input.topic,
    documentId: input.documentId,
    cards: buildDeterministicFlashcards({
      topic: input.topic,
      sourceTitle: input.sourceTitle,
      text: input.text,
      maxCards,
    }),
    providerUsed: 'extractive',
    generatedAt: new Date().toISOString(),
  };
}

export async function generateAndSaveResearchBrief(input: {
  topic: string;
  ownerId: string;
  isAdmin?: boolean;
  projectId?: string | null;
}): Promise<{
  ok: boolean;
  error?: string;
  document?: KnowledgeDocumentRecord;
  providerUsed?: 'gemini' | 'extractive';
  sourceCount?: number;
}> {
  const topic = input.topic.trim();
  if (topic.length < 2) {
    return { ok: false, error: 'Please enter a research topic (at least 2 characters).' };
  }

  const evidence = await fetchWikipediaAndGoogleEvidence(topic);
  const sources = evidence.sources || [];
  const rawContext = evidence.contextText || '';

  let briefMarkdown = '';
  let providerUsed: 'gemini' | 'extractive' = 'extractive';

  if (hasGeminiApiKey() && rawContext.trim().length > 40) {
    try {
      const reply = await generateChatGptStyleReply({
        systemInstruction:
          'You write clean, well-structured Markdown research briefs grounded strictly in verified evidence. Include Overview, Key Facts, How It Works / Core Ideas, and Sources.',
        history: [],
        userText: `Write a concise, information-dense Markdown research brief on "${topic}" strictly from this live web/Wikipedia evidence:\n\n${rawContext.slice(0, 8000)}`,
      });
      if (reply && reply.text.trim().length > 100) {
        briefMarkdown = reply.text.trim();
        providerUsed = 'gemini';
      }
    } catch {
      // Fall back to deterministic brief
    }
  }

  if (!briefMarkdown) {
    const cleanSummary = rawContext.trim();
    const takeaways = extractDeterministicKeyTakeaways(cleanSummary, 6);
    const sourceLines = sources.map((s) => `- [${s.title}](${s.uri})`);
    briefMarkdown = [
      `# ${topic}`,
      '',
      '## Overview',
      cleanSummary
        ? cleanSummary.slice(0, 1400)
        : `Research brief placeholder created for **${topic}**. Live web search returned no immediate excerpts; edit this note or clip specific reference URLs to enrich it.`,
      ...(takeaways.length > 0
        ? ['', '## Key Points', ...takeaways.map((t) => `- ${t}`)]
        : []),
      ...(sourceLines.length > 0 ? ['', '## Sources', ...sourceLines] : []),
    ].join('\n');
  } else if (sources.length > 0 && !briefMarkdown.toLowerCase().includes('## sources')) {
    briefMarkdown += `\n\n## Sources\n${sources.map((s) => `- [${s.title}](${s.uri})`).join('\n')}`;
  }

  const ingested = await ingestKnowledgeDocument({
    ownerId: input.ownerId,
    isAdmin: input.isAdmin,
    projectId: input.projectId || null,
    title: `Brief: ${topic}`.slice(0, 140),
    content: briefMarkdown,
    sourceType: 'public_reference',
    sourceUrl: sources[0]?.uri,
    publisher: sources.length > 0 ? 'Kestrel Research Brief' : 'Personal Note',
    licenseStatus: sources.length > 0 ? 'public_domain' : 'user_owned',
    accessScope: 'private_user',
    embedFn: hasGeminiApiKey() ? embedText : undefined,
  });

  if (!ingested.ok || !ingested.document) {
    return { ok: false, error: ingested.error || 'Unable to save research brief.' };
  }

  return {
    ok: true,
    document: ingested.document,
    providerUsed,
    sourceCount: sources.length,
  };
}
