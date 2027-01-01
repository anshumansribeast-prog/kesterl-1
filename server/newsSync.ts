import {
  detectCodingQueryIntent,
  detectNewsOrTimeSensitiveIntent,
  tokenize,
} from '../src/utils/knowledgeEngine.ts';
import { parseRssItems, type ParsedNewsItem } from '../src/utils/rssParser.ts';
import { BILINGUAL_CONCEPT_PAIRS, expandBilingualTokens } from './contextRetrieval.ts';
import {
  isTimeSensitiveLiveQuery,
  runLiveInternetSearchPipeline,
  type LiveDirectAnswer,
  type LiveSearchProviderId,
} from './liveInternetPipeline.ts';

export type { LiveDirectAnswer, LiveSearchProviderId };

function stripHtmlAndDecodeEntities(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanEvidenceSearchQuery(query: string): string {
  const unicodeClean = query
    .replace(/[^\p{L}\p{M}\p{N}\s&+/.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[?.!]+$/g, '')
    .trim();

  let stripped = unicodeClean;
  for (let pass = 0; pass < 2; pass += 1) {
    stripped = stripped
      .replace(
        /^(?:can\s+you\s+(?:please\s+)?|could\s+you\s+(?:please\s+)?|please\s+|tell\s+me\s+(?:about\s+)?|give\s+me\s+(?:an?\s+)?(?:overview\s+of\s+)?|show\s+me\s+)/i,
        '',
      )
      .replace(
        /^(?:what(?:'s|\s+is|\s+are|\s+does|\s+do|\s+were|\s+was)|who(?:'s|\s+is|\s+are|\s+was|\s+were)|where(?:'s|\s+is|\s+are)|when\s+(?:did|was|were|is)|why\s+(?:do|does|did|is|are)|how\s+(?:do|does|did|is|are)|define|describe|explain|compare|(?:the\s+)?(?:key\s+)?differences?\s+between|(?:the\s+)?comparison\s+(?:of|between)|overview\s+of|meaning\s+of)\s+/i,
        '',
      )
      .replace(
        /\s+(?:with\s+(?:a\s+)?(?:compact|short|brief|detailed|simple)?\s*(?:comparison\s+table|table|examples?|code|diagram|bullets?|bullet\s+points?|summary)|(?:in|as)\s+(?:a\s+)?(?:comparison\s+)?(?:table|bullet\s+points?|markdown|simple\s+terms|detail|plain\s+english)|step\s+by\s+step|like\s+i(?:'m|\s+am)\s+a\s+beginner|right\s+now|today|currently|now)[.\s]*$/i,
        '',
      )
      .replace(/^(?:the|a|an|my|our|your)\s+/i, '')
      .trim();
  }

  stripped = stripped
    .replace(/\s+(?:mean|means|work|works|do|does|act|function|functions)$/i, '')
    .replace(
      /(?:क्या\s+है|क्या\s+हैं|कैसे\s+होता\s+है|कैसे\s+काम\s+करता\s+है|कैसे\s+काम\s+करते\s+हैं|के\s+बारे\s+में\s+बताओ|के\s+बारे\s+में\s+बताइए|समझाओ|बताओ|बताइए)/g,
      ' ',
    )
    .replace(/^(?:the|a|an|my|our|your)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  return (stripped.length >= 2 ? stripped : unicodeClean).slice(0, 140);
}

export function splitComparisonEntities(cleanQuery: string, originalQuery: string): string[] {
  const isComparisonPrompt = /\b(difference|differences|compare|comparison|versus|vs\.?|trade-?offs?)\b/i.test(
    originalQuery,
  );
  const stripComparisonDecorators = (raw: string): string =>
    raw
      .replace(/^.*?\b(?:compare|comparison\s+(?:of|between)|differences?\s+between)\s+/i, '')
      .replace(/^(?:between|the|a|an)\s+/i, '')
      .replace(
        /\s+(?:briefly|shortly|simply|clearly|concisely|please|with\s+examples?|in\s+detail|step\s+by\s+step|pros\s+and\s+cons).*$/i,
        '',
      )
      .trim();

  const normalizedForComp = stripComparisonDecorators(cleanQuery);
  const vsSplit = normalizedForComp
    .split(/\s+(?:vs\.?|versus)\s+/i)
    .map((s) => stripComparisonDecorators(s))
    .filter((s) => s.length >= 2 && s.length <= 45);
  if (vsSplit.length >= 2 && vsSplit.length <= 3) {
    return vsSplit;
  }

  if (isComparisonPrompt) {
    const andSplit = normalizedForComp
      .split(/\s+(?:and|or|,|&)\s+/i)
      .map((s) => stripComparisonDecorators(s))
      .filter((s) => s.length >= 2 && s.length <= 45);
    if (andSplit.length >= 2 && andSplit.length <= 3) {
      return andSplit;
    }
  }

  return [];
}

const RELEVANCE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'between', 'from', 'that', 'this', 'what', 'which',
  'explain', 'compare', 'difference', 'differences', 'table', 'compact', 'overview',
  'meaning', 'guide', 'about', 'into', 'how', 'why', 'when', 'where', 'uses', 'used',
  'calculate', 'compute', 'briefly', 'shortly', 'simply', 'detail', 'please', 'find', 'of',
  'right', 'now', 'today', 'currently', 'live', 'current', 'latest',
]);

export function extractTopicFocusTokens(query: string): string[] {
  const comparisonEntities = splitComparisonEntities(cleanEvidenceSearchQuery(query), query);
  const targetText =
    comparisonEntities.length >= 2
      ? comparisonEntities.join(' ')
      : cleanEvidenceSearchQuery(query);
  const clean = targetText.toLowerCase();
  const raw = clean
    .split(/[^a-z0-9\u0900-\u097f_+#.-]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !RELEVANCE_STOP_WORDS.has(t));
  const nonNumeric = raw.filter((t) => !/^\d+(?:\.\d+)?$/.test(t));
  return Array.from(new Set(nonNumeric.length > 0 ? nonNumeric : raw));
}

export function isEvidenceRelevantToQuery(input: {
  title: string;
  bodyText: string;
  focusTokens: string[];
  entityQueries?: string[];
}): boolean {
  if (input.focusTokens.length === 0) return true;
  const titleLower = input.title.toLowerCase();
  const hay = `${titleLower} ${input.bodyText.slice(0, 800).toLowerCase()}`;

  // Strong check for short acronyms / explicit entities like TCP, UDP, DNS, SQL, CMMS
  const entities = (input.entityQueries ?? []).map((e) => e.toLowerCase().trim()).filter(Boolean);
  for (const ent of entities) {
    const aliasTitle = TECHNICAL_WIKI_ALIASES[ent]?.toLowerCase();
    if (
      titleLower === ent ||
      titleLower.includes(ent) ||
      (aliasTitle && (titleLower === aliasTitle || titleLower.includes(aliasTitle)))
    ) {
      return true;
    }
  }
  for (const tok of input.focusTokens) {
    const aliasTitle = TECHNICAL_WIKI_ALIASES[tok]?.toLowerCase();
    if (aliasTitle && (titleLower === aliasTitle || titleLower.includes(aliasTitle))) {
      return true;
    }
  }

  const matched = input.focusTokens.filter((tok) => {
    if (tok.length <= 3) {
      return new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hay);
    }
    return hay.includes(tok);
  });

  if (input.focusTokens.length === 1 || entities.length >= 2) {
    return matched.length >= 1;
  }
  // For multi-token queries (e.g. "HTTPS and TLS encryption"), require >= 2 focus tokens
  // across title+extract, OR at least 2 tokens when one matches in title — avoid single generic word hits like "Email encryption".
  const titleMatchCount = input.focusTokens.filter((tok) =>
    tok.length <= 3
      ? new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(titleLower)
      : titleLower.includes(tok),
  ).length;
  if (input.focusTokens.length >= 3) {
    return matched.length >= 2;
  }
  return titleMatchCount >= 1 || matched.length >= 2;
}

export function extractEnglishAndTechnicalSearchTerms(query: string): string {
  const clean = cleanEvidenceSearchQuery(query);
  const tokens = clean
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const technicalLatin = tokens.filter((t) => /^[a-z0-9_.+#/-]{2,}$/i.test(t));
  const bridged = new Set<string>(technicalLatin);

  const lower = clean.toLowerCase();
  for (const [hiWord, enList] of BILINGUAL_CONCEPT_PAIRS) {
    if (lower.includes(hiWord)) {
      for (const enWord of enList.slice(0, 2)) {
        bridged.add(enWord);
      }
    }
  }

  return Array.from(bridged).slice(0, 8).join(' ').trim();
}

export function buildBilingualSearchQueries(query: string): {
  primaryCleanQuery: string;
  hasHindiScript: boolean;
  englishTechnicalQuery: string;
  isCodingQuery: boolean;
  wantsNewsOrCurrentEvents: boolean;
  wantsIndiaRegionalNews: boolean;
} {
  const primaryCleanQuery = cleanEvidenceSearchQuery(query);
  const hasHindiScript = /[\u0900-\u097F]/.test(primaryCleanQuery || query);
  const englishTechnicalQuery = hasHindiScript
    ? extractEnglishAndTechnicalSearchTerms(primaryCleanQuery || query)
    : primaryCleanQuery;
  const isCodingQuery = detectCodingQueryIntent(query);
  const wantsNewsOrCurrentEvents = detectNewsOrTimeSensitiveIntent(query);
  const wantsIndiaRegionalNews =
    hasHindiScript ||
    /\b(india|indian|bharat|isro|chandrayaan|delhi|mumbai|bengaluru|rupee|rbi|cricket|ipl|upi|sebi|niti)\b/i.test(
      query,
    );

  return {
    primaryCleanQuery,
    hasHindiScript,
    englishTechnicalQuery,
    isCodingQuery,
    wantsNewsOrCurrentEvents,
    wantsIndiaRegionalNews,
  };
}

async function fetchFeed(
  url: string,
  defaultPublisher: string,
  maxItems = 6,
): Promise<ParsedNewsItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1750);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'KestrelPersonalAI/1.0 (+news-verification)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
      },
    });
    if (!res.ok) {
      return [];
    }
    const xml = await res.text();
    return parseRssItems(xml, defaultPublisher, maxItems);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveConfirmedNews(
  query: string,
): Promise<ParsedNewsItem[]> {
  const plan = buildBilingualSearchQueries(query);
  const noiseWords = new Set([
    'latest',
    'confirmed',
    'news',
    'today',
    'current',
    'right',
    'now',
    'updates',
    'update',
    'breaking',
    'give',
    'tell',
    'check',
    'verify',
    'developments',
    'ताज़ा',
    'ताजा',
    'आज',
    'समाचार',
    'खबर',
    'ख़बर',
    'बताओ',
    'बताइए',
  ]);

  const keywords = tokenize(query)
    .filter((t) => !noiseWords.has(t))
    .slice(0, 6);

  const searchPhrase =
    keywords.length > 0
      ? keywords.join(' ')
      : plan.hasHindiScript
        ? 'भारत प्रमुख समाचार'
        : 'world technology news';
  const englishSearchPhrase =
    plan.englishTechnicalQuery ||
    (plan.wantsIndiaRegionalNews ? 'India top news today' : searchPhrase);

  const wantsTech =
    /\b(ai|tech|technology|software|science|space|apple|google|microsoft|nvidia|meta|openai|isro)\b/i.test(
      `${query} ${englishSearchPhrase}`,
    ) || /(?:अंतरिक्ष|विज्ञान|तकनीक|तकनीकी|एआई)/.test(query);

  const feedTasks: Promise<ParsedNewsItem[]>[] = [];

  if (plan.hasHindiScript) {
    feedTasks.push(
      fetchFeed(
        `https://news.google.com/rss/search?q=${encodeURIComponent(
          searchPhrase,
        )}&hl=hi&gl=IN&ceid=IN:hi`,
        'Google News India (Hindi)',
        5,
      ),
    );
  }

  if (plan.wantsIndiaRegionalNews) {
    feedTasks.push(
      fetchFeed(
        `https://news.google.com/rss/search?q=${encodeURIComponent(
          englishSearchPhrase,
        )}&hl=en-IN&gl=IN&ceid=IN:en`,
        'Google News India',
        5,
      ),
    );
  } else {
    feedTasks.push(
      fetchFeed(
        `https://news.google.com/rss/search?q=${encodeURIComponent(
          englishSearchPhrase,
        )}&hl=en-US&gl=US&ceid=US:en`,
        'Google News Wire',
        6,
      ),
    );
  }

  feedTasks.push(
    fetchFeed(
      wantsTech
        ? 'https://feeds.bbci.co.uk/news/technology/rss.xml'
        : plan.wantsIndiaRegionalNews
          ? 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml'
          : 'https://feeds.bbci.co.uk/news/world/rss.xml',
      'BBC News',
      4,
    ),
    fetchFeed('https://feeds.npr.org/1001/rss.xml', 'NPR News', 3),
  );

  const feeds = await Promise.all(feedTasks);

  const merged: ParsedNewsItem[] = [];
  const seenLinks = new Set<string>();
  for (const list of feeds) {
    for (const item of list) {
      if (!seenLinks.has(item.link)) {
        seenLinks.add(item.link);
        merged.push(item);
      }
      if (merged.length >= 8) {
        return merged;
      }
    }
  }
  return merged;
}

interface WikiSearchItem {
  title?: string;
  snippet?: string;
}

const TECHNICAL_WIKI_ALIASES: Record<string, string> = {
  tcp: 'Transmission Control Protocol',
  udp: 'User Datagram Protocol',
  http: 'Hypertext Transfer Protocol',
  https: 'HTTPS',
  dns: 'Domain Name System',
  sql: 'SQL',
  sqlite: 'SQLite',
  postgresql: 'PostgreSQL',
  postgres: 'PostgreSQL',
  nosql: 'NoSQL',
  api: 'API',
  rest: 'Representational state transfer',
  grpc: 'gRPC',
  rag: 'Retrieval-augmented generation',
  llm: 'Large language model',
  ml: 'Machine learning',
  ai: 'Artificial intelligence',
  cmms: 'Computerized maintenance management system',
  erp: 'Enterprise resource planning',
  crm: 'Customer relationship management',
  cpu: 'Central processing unit',
  gpu: 'Graphics processing unit',
  ram: 'Random-access memory',
  jwt: 'JSON Web Token',
  oauth: 'OAuth',
};

async function fetchWikipediaSummaryNotes(input: {
  wikiHost: 'en.wikipedia.org' | 'hi.wikipedia.org' | 'simple.wikipedia.org';
  searchQuery: string;
  signal: AbortSignal;
  maxResults?: number;
}): Promise<{ title: string; uri: string; extract: string }[]> {
  if (!input.searchQuery || input.searchQuery.trim().length < 2) return [];
  const rawTrimmed = input.searchQuery.trim();
  const normalizedAlias =
    input.wikiHost === 'en.wikipedia.org'
      ? TECHNICAL_WIKI_ALIASES[rawTrimmed.toLowerCase()]
      : undefined;
  const effectiveSearchQuery = normalizedAlias || rawTrimmed;
  try {
    const fetchLimit = Math.max(input.maxResults ?? 2, 4);
    const searchRes = await fetch(
      `https://${input.wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        effectiveSearchQuery,
      )}&format=json&srlimit=${fetchLimit}`,
      {
        signal: input.signal,
        headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
      },
    ).catch(() => null);
    if (!searchRes || !searchRes.ok) return [];

    const wikiJson = (await searchRes.json().catch(() => null)) as {
      query?: { search?: WikiSearchItem[] };
    } | null;
    let hits = wikiJson?.query?.search ?? [];

    if (hits.length === 0) {
      const shortPhrase = effectiveSearchQuery
        .split(/[,:;()]|\band\b|\bvs\b|और|या/i)[0]
        ?.trim()
        .split(/\s+/)
        .slice(0, 4)
        .join(' ');
      if (
        shortPhrase &&
        shortPhrase.length >= 3 &&
        shortPhrase.toLowerCase() !== effectiveSearchQuery.toLowerCase()
      ) {
        const fallbackRes = await fetch(
          `https://${input.wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            shortPhrase,
          )}&format=json&srlimit=3`,
          {
            signal: input.signal,
            headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
          },
        ).catch(() => null);
        if (fallbackRes && fallbackRes.ok) {
          const fallbackJson = (await fallbackRes.json().catch(() => null)) as {
            query?: { search?: WikiSearchItem[] };
          } | null;
          hits = fallbackJson?.query?.search ?? [];
        }
      }
    }

    const qLower = effectiveSearchQuery.toLowerCase();
    const rankedTitles = hits
      .map((h) => h.title?.trim())
      .filter((t): t is string => Boolean(t))
      .sort((a, b) => {
        const aExact = a.toLowerCase() === qLower ? -3 : a.toLowerCase().startsWith(qLower) ? -1 : 0;
        const bExact = b.toLowerCase() === qLower ? -3 : b.toLowerCase().startsWith(qLower) ? -1 : 0;
        if (aExact !== bExact) return aExact - bExact;
        return a.length - b.length;
      });

    const topTitles = rankedTitles.slice(0, input.maxResults ?? 2);

    if (topTitles.length === 0) return [];

    // Prefer full multi-paragraph MediaWiki plaintext extracts (richer than 1-sentence REST leads)
    const extractRes = await fetch(
      `https://${input.wikiHost}/w/api.php?action=query&prop=extracts|info&inprop=url&explaintext=1&exchars=2600&redirects=1&titles=${encodeURIComponent(
        topTitles.join('|'),
      )}&format=json`,
      {
        signal: input.signal,
        headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
      },
    ).catch(() => null);

    if (extractRes && extractRes.ok) {
      const extractJson = (await extractRes.json().catch(() => null)) as {
        query?: {
          pages?: Record<
            string,
            {
              title?: string;
              extract?: string;
              fullurl?: string;
              missing?: string;
            }
          >;
        };
      } | null;
      const titleRank = new Map<string, number>();
      topTitles.forEach((t, idx) => titleRank.set(t.toLowerCase(), idx));
      const cleanQueryLower = input.searchQuery.trim().toLowerCase();

      const pages = Object.values(extractJson?.query?.pages ?? {})
        .filter((p) => p && p.missing === undefined && p.extract && p.extract.trim().length > 60)
        .map((p) => {
          const pageTitle = (p.title || topTitles[0]).trim();
          const uri =
            p.fullurl ||
            `https://${input.wikiHost}/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`;
          return {
            title: pageTitle,
            uri,
            extract: stripHtmlAndDecodeEntities(p.extract!).slice(0, 2400),
          };
        })
        .sort((a, b) => {
          const aExact = a.title.toLowerCase() === cleanQueryLower ? -1 : 0;
          const bExact = b.title.toLowerCase() === cleanQueryLower ? -1 : 0;
          if (aExact !== bExact) return aExact - bExact;
          return (
            (titleRank.get(a.title.toLowerCase()) ?? 99) -
            (titleRank.get(b.title.toLowerCase()) ?? 99)
          );
        });
      if (pages.length > 0) {
        return pages.slice(0, input.maxResults ?? 2);
      }
    }

    // Fallback to REST v1 summary endpoint if Action API extracts returned empty
    const summaries = await Promise.all(
      topTitles.map(async (title) => {
        try {
          const sumRes = await fetch(
            `https://${input.wikiHost}/api/rest_v1/page/summary/${encodeURIComponent(
              title.replace(/ /g, '_'),
            )}`,
            {
              signal: input.signal,
              headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
            },
          );
          if (!sumRes.ok) return null;
          const payload = (await sumRes.json()) as {
            title?: string;
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
          };
          if (!payload?.extract) return null;
          const pageTitle = payload.title || title;
          const uri =
            payload.content_urls?.desktop?.page ||
            `https://${input.wikiHost}/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`;
          return {
            title: pageTitle,
            uri,
            extract: stripHtmlAndDecodeEntities(payload.extract).slice(0, 1800),
          };
        } catch {
          return null;
        }
      }),
    );

    return summaries.filter(
      (item): item is { title: string; uri: string; extract: string } => Boolean(item),
    );
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoInstantAnswer(
  searchQuery: string,
  signal: AbortSignal,
): Promise<{ title: string; uri: string; text: string } | null> {
  if (!searchQuery || searchQuery.trim().length < 2) return null;
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(
        searchQuery.trim(),
      )}&format=json&no_html=1&skip_disambig=1`,
      {
        signal,
        headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+research-verification)' },
      },
    ).catch(() => null);
    if (!res || !res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
      RelatedTopics?: Array<{
        Text?: string;
        FirstURL?: string;
        Topics?: Array<{ Text?: string; FirstURL?: string }>;
      }>;
    } | null;
    if (!data) return null;

    if (data.AbstractText && data.AbstractURL) {
      return {
        title: `${data.AbstractSource || 'DuckDuckGo Reference'} — ${data.Heading || searchQuery}`,
        uri: data.AbstractURL,
        text: stripHtmlAndDecodeEntities(data.AbstractText).slice(0, 1500),
      };
    }

    const flattenedRelated: Array<{ Text?: string; FirstURL?: string }> = [];
    for (const item of data.RelatedTopics ?? []) {
      if (item.Text && item.FirstURL) flattenedRelated.push(item);
      if (Array.isArray(item.Topics)) {
        for (const sub of item.Topics) {
          if (sub.Text && sub.FirstURL) flattenedRelated.push(sub);
        }
      }
    }
    const firstRelated = flattenedRelated.find((t) => t.Text && t.FirstURL);
    if (firstRelated?.Text && firstRelated?.FirstURL) {
      return {
        title: data.Heading ? `DuckDuckGo — ${data.Heading}` : 'DuckDuckGo Reference',
        uri: firstRelated.FirstURL,
        text: stripHtmlAndDecodeEntities(firstRelated.Text).slice(0, 1100),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchMdnDocsEvidence(
  searchQuery: string,
  signal: AbortSignal,
): Promise<{ title: string; uri: string; summary: string }[]> {
  if (!searchQuery || searchQuery.trim().length < 2) return [];
  try {
    const res = await fetch(
      `https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(
        searchQuery.trim(),
      )}&locale=en-US`,
      {
        signal,
        headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+dev-docs-grounding)' },
      },
    ).catch(() => null);
    if (!res || !res.ok) return [];

    const data = (await res.json().catch(() => null)) as {
      documents?: Array<{
        title?: string;
        summary?: string;
        mdn_url?: string;
      }>;
    } | null;

    const docs = data?.documents ?? [];
    return docs
      .filter((d) => d.title && d.mdn_url)
      .slice(0, 2)
      .map((d) => ({
        title: `MDN Web Docs — ${d.title}`,
        uri: d.mdn_url!.startsWith('http')
          ? d.mdn_url!
          : `https://developer.mozilla.org${d.mdn_url}`,
        summary: stripHtmlAndDecodeEntities(d.summary || d.title || '').slice(0, 800),
      }));
  } catch {
    return [];
  }
}

async function fetchStackOverflowEvidence(
  searchQuery: string,
  signal: AbortSignal,
): Promise<{ title: string; uri: string; summary: string }[]> {
  if (!searchQuery || searchQuery.trim().length < 2) return [];
  try {
    const res = await fetch(
      `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=votes&q=${encodeURIComponent(
        searchQuery.trim(),
      )}&accepted=True&pagesize=2&site=stackoverflow`,
      {
        signal,
        headers: { 'User-Agent': 'KestrelPersonalAI/1.0 (+dev-docs-grounding)' },
      },
    ).catch(() => null);
    if (!res || !res.ok) return [];

    const data = (await res.json().catch(() => null)) as {
      items?: Array<{
        title?: string;
        link?: string;
        score?: number;
        tags?: string[];
      }>;
    } | null;

    return (data?.items ?? [])
      .filter((item) => item.title && item.link)
      .slice(0, 2)
      .map((item) => {
        const cleanTitle = stripHtmlAndDecodeEntities(item.title!);
        const tags = (item.tags ?? []).slice(0, 4).join(', ');
        return {
          title: `StackOverflow — ${cleanTitle.slice(0, 100)}`,
          uri: item.link!,
          summary: `Accepted community Q&A (${item.score ?? 0} votes${tags ? `; tags: ${tags}` : ''}): ${cleanTitle}`,
        };
      });
  } catch {
    return [];
  }
}

const LIVE_EVIDENCE_CACHE_TTL_MS = 300 * 1000;
const LIVE_EVIDENCE_CACHE_MAX = 120;
const liveEvidenceCache = new Map<
  string,
  {
    expiresAt: number;
    value: {
      contextText: string;
      sources: { title: string; uri: string; publishedAt?: string; fetchedAt?: string }[];
      fetchedAt?: string;
      directAnswer?: LiveDirectAnswer;
      liveProviders?: string[];
      isTimeSensitive?: boolean;
    };
  }
>();

export async function fetchWikipediaAndGoogleEvidence(
  query: string,
  options?: { maxTimeoutMs?: number },
): Promise<{
  contextText: string;
  sources: { title: string; uri: string; publishedAt?: string; fetchedAt?: string }[];
  fetchedAt?: string;
  directAnswer?: LiveDirectAnswer;
  liveProviders?: string[];
  isTimeSensitive?: boolean;
}> {
  const plan = buildBilingualSearchQueries(query);
  const cleanQuery = plan.primaryCleanQuery;
  const fetchedAt = new Date().toISOString();
  const isTimeSensitive = isTimeSensitiveLiveQuery(query) || plan.wantsNewsOrCurrentEvents;
  if (!cleanQuery) {
    return { contextText: '', sources: [], fetchedAt, isTimeSensitive };
  }

  const cacheKey = `${plan.hasHindiScript ? 'hi' : 'en'}:${cleanQuery.toLowerCase()}`;
  if (!isTimeSensitive) {
    const cached = liveEvidenceCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() && cached.value.sources.length > 0) {
      return cached.value;
    }
  }

  const sources: { title: string; uri: string; publishedAt?: string; fetchedAt?: string }[] = [];
  const seenUris = new Set<string>();
  const notes: string[] = [];
  const succeededProviders = new Set<string>();
  let directAnswer: LiveDirectAnswer | undefined;

  const addSource = (title: string, uri: string, publishedAt?: string) => {
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
      const cleanUri = parsed.toString();
      if (seenUris.has(cleanUri)) return;
      seenUris.add(cleanUri);
      sources.push({
        title: title.trim().slice(0, 140) || parsed.hostname,
        uri: cleanUri,
        ...(publishedAt ? { publishedAt } : {}),
        fetchedAt,
      });
    } catch {
      // Ignore malformed URI
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.maxTimeoutMs ?? 2400);

  const rawKeywords = tokenize(query).filter(
    (t) =>
      t.length >= 3 &&
      !['kestrel', 'summon', 'design', 'build', 'create', 'write', 'explain', 'schema'].includes(
        t,
      ),
  );
  const { primaryTokens, bridgeTokens } = expandBilingualTokens(rawKeywords);
  const filterKeywords = Array.from(new Set([...primaryTokens, ...bridgeTokens]));
  const focusTokens = extractTopicFocusTokens(query);
  const comparisonEntities = splitComparisonEntities(cleanQuery, query);

  const codingSearchQuery = plan.englishTechnicalQuery || cleanQuery;
  const liveSearchQuery = query.trim().length >= 2 && isTimeSensitive ? query.trim() : cleanQuery;
  const isDirectRealtimeQuery =
    /\b(weather|forecast|temperature|temp|raining|humidity|climate\s+today)\b/i.test(query) ||
    /\b(usd|eur|gbp|inr|jpy|cny|cad|aud|chf|sgd|aed|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b(?:\s+(?:to|in|into|=|vs\.?)\s+|\s*\/\s*)\b(usd|eur|gbp|inr|jpy|cny|cad|aud|chf|sgd|aed|dollars?|rupees?|euros?|pounds?|yen|dirhams?|yuan|rmb)\b/i.test(query) ||
    (/\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|bnb|litecoin|ltc)\b/i.test(query) &&
      /\b(price|value|worth|cost|rate|trading|market|usd|inr|eur|gbp|today|now|live|current)\b/i.test(query));

  try {
    const enWikiQueries =
      isDirectRealtimeQuery
        ? []
        : comparisonEntities.length >= 2
          ? comparisonEntities
          : [plan.hasHindiScript ? plan.englishTechnicalQuery || '' : cleanQuery];

    const [
      livePipelineRes,
      hiWikiResults,
      enWikiGroups,
      mdnResults,
      soResults,
    ] = await Promise.all([
      runLiveInternetSearchPipeline(liveSearchQuery, {
        isHindi: plan.hasHindiScript,
        isIndiaRegional: plan.wantsIndiaRegionalNews,
        isTechOrCoding: plan.isCodingQuery,
        maxResults: isTimeSensitive ? 8 : 6,
        bypassCache: isTimeSensitive,
      }).catch(() => ({
        query: liveSearchQuery,
        fetchedAt,
        isTimeSensitive,
        results: [],
        providersQueried: [] as LiveSearchProviderId[],
        providersSucceeded: [] as LiveSearchProviderId[],
        fromCache: false,
        directAnswer: undefined as LiveDirectAnswer | undefined,
      })),
      plan.hasHindiScript && !isDirectRealtimeQuery
        ? fetchWikipediaSummaryNotes({
            wikiHost: 'hi.wikipedia.org',
            searchQuery: cleanQuery,
            signal: controller.signal,
            maxResults: 2,
          })
        : Promise.resolve([]),
      Promise.all(
        enWikiQueries
          .filter(Boolean)
          .map((qItem) =>
            fetchWikipediaSummaryNotes({
              wikiHost: 'en.wikipedia.org',
              searchQuery: qItem,
              signal: controller.signal,
              maxResults: comparisonEntities.length >= 2 ? 1 : 3,
            }),
          ),
      ),
      plan.isCodingQuery && !isDirectRealtimeQuery
        ? fetchMdnDocsEvidence(codingSearchQuery, controller.signal)
        : Promise.resolve([]),
      plan.isCodingQuery && !isDirectRealtimeQuery
        ? fetchStackOverflowEvidence(codingSearchQuery, controller.signal)
        : Promise.resolve([]),
    ]);

    for (const p of livePipelineRes.providersSucceeded) {
      succeededProviders.add(p);
    }

    // 1. Prepend structured Direct Real-Time Answer (Weather / FX / Crypto) when available
    if (livePipelineRes.directAnswer) {
      directAnswer = livePipelineRes.directAnswer;
      addSource(directAnswer.sourceTitle, directAnswer.sourceUri, directAnswer.fetchedAt);
      notes.push(
        `Live Direct Answer (${directAnswer.headline}): ${directAnswer.summary} ${directAnswer.details.join(' · ')}`,
      );
    }

    // 2. Add Wikipedia structured reference notes (skipped when a direct live Weather/FX/Crypto answer already satisfied the query)
    const enWikiResults = enWikiGroups.flat();
    const combinedWiki = directAnswer
      ? []
      : [...hiWikiResults, ...enWikiResults].filter((item) =>
          isEvidenceRelevantToQuery({
            title: item.title,
            bodyText: item.extract,
            focusTokens,
            entityQueries: comparisonEntities,
          }),
        );

    if (
      combinedWiki.length === 0 &&
      livePipelineRes.results.length === 0 &&
      !directAnswer &&
      codingSearchQuery.length >= 2
    ) {
      const simpleWikiFallback = await fetchWikipediaSummaryNotes({
        wikiHost: 'simple.wikipedia.org',
        searchQuery: comparisonEntities[0] || codingSearchQuery,
        signal: controller.signal,
        maxResults: 2,
      });
      for (const item of simpleWikiFallback) {
        if (
          isEvidenceRelevantToQuery({
            title: item.title,
            bodyText: item.extract,
            focusTokens,
            entityQueries: comparisonEntities,
          })
        ) {
          combinedWiki.push(item);
        }
      }
    }

    if (combinedWiki.length > 0) {
      succeededProviders.add('wikipedia');
    }

    // For time-sensitive queries, place live web/news evidence BEFORE evergreen Wikipedia background.
    // When a direct live answer (Weather/FX/Crypto) exists, only attach relevant news/HN items (no generic web noise).
    const liveItemsToShow = directAnswer
      ? livePipelineRes.results.filter(
          (item) => item.provider === 'bing_news' || item.provider === 'hacker_news',
        )
      : livePipelineRes.results;

    const appendLivePipelineItems = () => {
      for (const item of liveItemsToShow.slice(0, isTimeSensitive ? 6 : 4)) {
        addSource(
          item.provider === 'bing_news'
            ? `${item.publisher}: ${item.title}`
            : item.provider === 'hacker_news'
              ? `Hacker News: ${item.title}`
              : `${item.publisher} — ${item.title}`,
          item.uri,
          item.publishedAt || item.fetchedAt,
        );
        const prefix =
          item.provider === 'bing_news'
            ? `Live News (${item.publisher}${item.publishedAt ? `, ${item.publishedAt.slice(0, 16)}` : ''})`
            : item.provider === 'hacker_news'
              ? `Hacker News (${item.publishedAt ? item.publishedAt.slice(0, 10) : 'live'})`
              : `Live Web (${item.publisher})`;
        notes.push(`${prefix}: ${item.title} — ${item.snippet}`);
      }
    };

    if (isTimeSensitive) {
      appendLivePipelineItems();
    }

    for (const s of combinedWiki) {
      addSource(`Wikipedia — ${s.title}`, s.uri, fetchedAt);
      notes.push(`Wikipedia (${s.title}, retrieved ${fetchedAt.slice(0, 10)}): ${s.extract}`);
    }

    if (!isTimeSensitive) {
      appendLivePipelineItems();
    }

    if (mdnResults.length > 0) succeededProviders.add('mdn');
    for (const m of mdnResults) {
      addSource(m.title, m.uri, fetchedAt);
      notes.push(`${m.title}: ${m.summary}`);
    }

    if (soResults.length > 0) succeededProviders.add('stackoverflow');
    for (const so of soResults) {
      addSource(so.title, so.uri, fetchedAt);
      notes.push(`${so.title}: ${so.summary}`);
    }

    // Fallback to BBC/NPR RSS only if this is a news query and Bing News returned nothing
    if (
      plan.wantsNewsOrCurrentEvents &&
      !livePipelineRes.providersSucceeded.includes('bing_news') &&
      livePipelineRes.results.length === 0
    ) {
      const fallbackFeeds = await Promise.all([
        fetchFeed(
          plan.wantsIndiaRegionalNews
            ? 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml'
            : 'https://feeds.bbci.co.uk/news/world/rss.xml',
          'BBC News',
          4,
        ),
        fetchFeed('https://feeds.npr.org/1001/rss.xml', 'NPR News', 3),
      ]);
      const rawNewsItems = fallbackFeeds.flat();
      const newsItems = rawNewsItems.filter((item) => {
        if (filterKeywords.length === 0) return true;
        const hay = `${item.title} ${item.snippet}`.toLowerCase();
        return filterKeywords.some((k) => hay.includes(k));
      });
      const effectiveNews = newsItems.length > 0 ? newsItems : rawNewsItems.slice(0, 2);
      if (effectiveNews.length > 0) succeededProviders.add('bbc_npr_rss');
      for (const item of effectiveNews.slice(0, 3)) {
        addSource(`${item.publisher}: ${item.title}`, item.link, item.pubDate || fetchedAt);
        notes.push(
          `Live News (${item.publisher}, ${item.pubDate}): ${stripHtmlAndDecodeEntities(item.title)} — ${stripHtmlAndDecodeEntities(item.snippet)}`,
        );
      }
    }
  } finally {
    clearTimeout(timer);
  }

  const resultPayload = {
    contextText: notes.join('\n\n'),
    sources: sources.slice(0, 8),
    fetchedAt,
    ...(directAnswer ? { directAnswer } : {}),
    liveProviders: Array.from(succeededProviders),
    isTimeSensitive,
  };
  if (!isTimeSensitive && resultPayload.sources.length > 0 && resultPayload.contextText.trim().length > 0) {
    if (liveEvidenceCache.size >= LIVE_EVIDENCE_CACHE_MAX) {
      const oldestKey = liveEvidenceCache.keys().next().value;
      if (oldestKey) liveEvidenceCache.delete(oldestKey);
    }
    liveEvidenceCache.set(cacheKey, {
      expiresAt: Date.now() + LIVE_EVIDENCE_CACHE_TTL_MS,
      value: resultPayload,
    });
  }
  return resultPayload;
}
