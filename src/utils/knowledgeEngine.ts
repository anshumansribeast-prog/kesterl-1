import type { VerifiedFact } from '../types/assistant.ts';
import { hasWebsiteBuildOrCopySignal } from './websiteReplication.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does',
  'for', 'from', 'had', 'has', 'have', 'how', 'i', 'in', 'is', 'it',
  'its', 'me', 'my', 'of', 'on', 'or', 'our', 'please', 'should', 'tell',
  'that', 'the', 'their', 'there', 'these', 'they', 'this', 'to', 'up',
  'was', 'we', 'what', 'when', 'where', 'which', 'who', 'why', 'will',
  'with', 'you', 'your', 'about', 'into', 'than', 'then', 'could', 'would',
  'क्या', 'कैसे', 'क्यों', 'कौन', 'कहाँ', 'कब', 'है', 'हैं', 'था', 'थे', 'का',
  'की', 'के', 'को', 'में', 'से', 'पर', 'और', 'या', 'यह', 'वह', 'इस', 'उस',
  'एक', 'बताओ', 'बताइए', 'समझाओ', 'करता', 'करते', 'होता', 'होते', 'लिखो', 'लिखें',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s._-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[._-]+|[._-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) {
      return 0;
    }
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 0) {
    return 0;
  }
  const sim = dot / denom;
  return Math.max(0, Math.min(1, Number(sim.toFixed(4))));
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi) ?? [];
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const trimmed = raw.replace(/[.,;:!?)'"]+$/, '');
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const normalized = parsed.toString();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          cleaned.push(normalized);
        }
      }
    } catch {
      // Skip invalid URLs
    }
  }
  return cleaned.slice(0, 5);
}

export function detectWebsiteIntent(query: string): boolean {
  if (hasWebsiteBuildOrCopySignal(query)) {
    return true;
  }
  const q = query.toLowerCase();
  const isAuditCommand =
    /\b(cosmso|cosmos|semicolon)\.punah\.pro\b/.test(q) ||
    /\b(audit|diagnose|scan|feed\s+data)\b/.test(q) ||
    /\b(review|inspect|check|analyze|analyse)\s+(my|our|the|this)\s+(website|site|webpage|domain|url|app)\b/.test(
      q,
    ) ||
    /\b(review|inspect|check|analyze|analyse)\s+https?:\/\//.test(q);

  if (isAuditCommand) {
    return false;
  }
  const hasBuildVerb =
    /(?:\b(?:create|build|make|design|generate|code|write|develop|craft|launch|banao|banaye|banakar)\b|बनाओ|बनाइए|बनाना|तैयार\s*करो|डिज़ाइन\s*करो)/i.test(
      q,
    );
  const hasWebTarget =
    /(?:\b(?:website|web page|webpage|landing page|portfolio|showcase|case stud(?:y|ies)|resume site|cv site|web app|app|application|software|system|platform|tool|dashboard|tracker|waitlist|pricing page|cmms|erp|crm|hrms|hms|pos|wms|lms|kanban|helpdesk|ticketing|billing|invoicing|inventory|maintenance|html|homepage|site|game|quiz|calculator|learning platform|e-?commerce platform|e-?commerce|ecommerce|online platform|web platform|marketplace|storefront|online store|online shop|boutique|shop|store|web portal|portal|blog(?!\s+post\b)|newsletter|magazine|publication|journal|digest|substack|devlog|essays|writeups|saas|gallery)\b|वेबसाइट|वेब\s*पेज|वेबपेज|पोर्टफोलियो|गेम|सॉफ्टवेयर|सिस्टम|ऐप)/i.test(
      q,
    );
  return hasBuildVerb && hasWebTarget;
}

export function detectImageGenerationIntent(query: string): {
  isImage: boolean;
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  prompt: string;
} {
  const trimmed = query.trim();
  const q = trimmed.toLowerCase();

  let aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4' = '1:1';
  if (/\b16:9\b|\b(landscape|widescreen|banner|desktop wallpaper)\b/i.test(q)) {
    aspectRatio = '16:9';
  } else if (/\b9:16\b|\b(vertical|mobile wallpaper|story|reel cover|phone wallpaper)\b/i.test(q)) {
    aspectRatio = '9:16';
  } else if (/\b4:3\b/.test(q)) {
    aspectRatio = '4:3';
  } else if (/\b3:4\b|\bportrait\b/i.test(q)) {
    aspectRatio = '3:4';
  }

  if (/^\/imagine\s+/i.test(trimmed)) {
    return {
      isImage: true,
      aspectRatio,
      prompt: trimmed.replace(/^\/imagine\s+/i, '').trim() || trimmed,
    };
  }

  // Never hijack website, web app, or animated video requests into static image generation
  if (
    /\b(website|web page|webpage|landing page|portfolio|web app|html|video|animation|animated|movie|reel|clip)\b/i.test(
      q,
    ) ||
    /(?:वेबसाइट|वेबपेज|वीडियो|एनिमेशन)/.test(trimmed)
  ) {
    return { isImage: false, aspectRatio, prompt: trimmed };
  }

  const hasVisualVerb =
    /(?:\b(?:generate|create|make|draw|paint|sketch|render|illustrate|design|craft|show me|banao|banaye|chitra|tasveer)\b|बनाओ|बनाइए|तस्वीर|चित्र|पेंटिंग|ड्रॉ)/i.test(
      trimmed,
    );
  const hasVisualTarget =
    /(?:\b(?:image|picture|photo|illustration|artwork|painting|sketch|poster|wallpaper|logo|emblem|icon|diagram|concept art|digital art|portrait|landscape|avatar|cover art)\b|इमेज|फोटो|तस्वीर|चित्र|पोस्टर|लोगो|वॉलपेपर|कलाकृति)/i.test(
      trimmed,
    );

  return {
    isImage: hasVisualVerb && hasVisualTarget,
    aspectRatio,
    prompt: trimmed,
  };
}

export function detectConversationalIntent(query: string): boolean {
  const q = query.toLowerCase().trim().replace(/[!?.]+$/g, '');
  if (!q || q.length > 80) {
    return false;
  }
  return /^(?:(?:hi|hello|hey|yo|sup|good morning|good afternoon|good evening)(?:[,\s]+(?:there|vesper|kestrel|ai|assistant))*)?(?:[,\s]*(?:how are you|how are u|how's it going|hows it going|how r u|what's up|whats up|who are you|what can you do))?$|^thanks(?:\s+(?:vesper|kestrel|there|ai|assistant))?$|^thank you(?:\s+(?:vesper|kestrel|there|ai|assistant))?$|^(?:ok|okay|cool|nice|bye|goodbye)(?:\s+(?:vesper|kestrel|there|ai|assistant))?$/.test(
    q,
  );
}

export function detectCodingQueryIntent(query: string): boolean {
  const q = query.toLowerCase();
  if (
    /\b(code|coding|program|programming|function|method|class|interface|algorithm|data structure|quicksort|mergesort|binary search|linked list|dynamic programming|recursion|async|await|promise|closure|typescript|javascript|python|java|c\+\+|cpp|rust|golang|go\b|sql|postgres|postgresql|sqlite|mongodb|react|next\.js|nextjs|node\.js|nodejs|express|html|css|flexbox|grid|api|rest|graphql|grpc|regex|docker|kubernetes|git|debug|bug|error|exception|stack\s*trace|compile|runtime|complexity|big\s*o|o\(n|refactor|unit test|vitest|jest)\b/.test(
      q,
    ) ||
    /(?:कोड|कोडिंग|प्रोग्रामिंग|प्रोग्राम|फंक्शन|एल्गोरिदम|डेटाबेस|डिबग|एरर|पायथन|जावास्क्रिप्ट|टाइपस्क्रिप्ट|रिएक्ट|एचटीएमएल|सीएसएस|एसक्यूएल)/.test(
      query,
    ) ||
    /```/.test(query)
  ) {
    return true;
  }
  return false;
}

export function detectNewsOrTimeSensitiveIntent(query: string): boolean {
  const q = query.toLowerCase();
  return (
    /\b(news|latest|breaking|today|today's|yesterday|this week|this month|current|currently|right now|headline|headlines|recent|update|updates|confirm|confirmed|verify|election|score|live score|match|winner|won|price|stock|weather|forecast|release|released|launched|announced|happened|2025|2026|google search|search online|search web|look up|official docs|documentation|latest version|changelog|release notes|who is the current)\b/.test(
      q,
    ) ||
    /(?:ताज़ा|ताजा|आज की|आज का|अभी का|नवीनतम|समाचार|खबर|ख़बर|चुनाव|मौसम|क्रिकेट|स्कोर|कीमत|गूगल सर्च|इंटरनेट पर खोजो|ऑनलाइन खोजो|वेब पर खोजो|अंतरिक्ष समाचार)/.test(
      query,
    )
  );
}

export function needsLiveWebEvidenceQuery(
  query: string,
  topRagScore: number,
  options?: { shouldSearchLiveWeb?: boolean; voiceMode?: boolean },
): boolean {
  if (options?.voiceMode) return false;
  if (options?.shouldSearchLiveWeb) return true;
  if (topRagScore >= 0.65) return false;
  if (detectConversationalIntent(query)) return false;

  const q = query.toLowerCase().trim();
  // Pure creative writing, formatting, translation, or transformation prompts don't need Wikipedia/DDG scraping
  if (
    /^(?:write|compose|draft|create|generate|rewrite|rephrase|paraphrase|summarize|summarise|translate|convert|format|proofread)\s+(?:a|an|the|this|my|some)?\s*(?:poem|story|haiku|essay|song|lyrics|joke|email|letter|tweet|caption|blog|post|message|summary|code|function|component|script|query|regex|test|tests)\b/i.test(
      q,
    )
  ) {
    return false;
  }

  // Coding / debugging / implementation prompts without time-sensitive or library-docs lookup are faster without web scraping
  if (
    detectCodingQueryIntent(query) &&
    !/\b(explain|what is|what are|how does|compare|difference between|consensus|protocol|spec|standard|rfc|docs|documentation|latest|version|changelog)\b/i.test(
      q,
    )
  ) {
    return false;
  }

  // Skip scraping for ambiguous pronoun follow-ups ("meaning of this", "explain that")
  if (
    /\b(meaning of this|what does this mean|what is this|explain this|tell me about this|about that)\b/i.test(
      q,
    )
  ) {
    return false;
  }

  // Trigger live internet lookup whenever the prompt is a factual/informational query outside strong local DB hits
  if (
    /\b(latest|today|yesterday|news|score|weather|price|stock|release|version|changelog|who is|who was|when did|where is|why do|why does|why is|history of|population of|capital of|founded|biography|election|president|prime minister|nasa|isro|rfc|documentation|docs|explain|define|describe|overview|meaning of|what is|what are|what does|what do|what's|how does|how do|compare|difference between|consensus|protocol|spec|standard|tell me about)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  // Also check the internet for substantive 1-2+ word factual noun lookups (excluding trivial ack words)
  const words = q.replace(/[?!.,;:]+$/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  if (
    words.length === 1 &&
    /^(ok|okay|yes|no|yeah|nope|yep|sure|cool|nice|great|thanks|thank|test|testing|hmm|lol|wow|hi|hey|hello|bye)$/.test(
      words[0],
    )
  ) {
    return false;
  }
  return q.includes('?') || words.length >= 2 || (words[0].length >= 4 && /^[a-z\u0900-\u097f-]+$/i.test(words[0]));
}

const CONCEPT_SYNONYMS: Record<string, string[]> = {
  js: ['javascript', 'ecmascript'],
  javascript: ['js', 'ecmascript'],
  ts: ['typescript'],
  typescript: ['ts'],
  py: ['python'],
  python: ['py'],
  postgres: ['postgresql', 'sql', 'rdbms'],
  postgresql: ['postgres', 'sql', 'rdbms'],
  db: ['database', 'sql', 'storage', 'schema'],
  database: ['db', 'sql', 'storage', 'schema'],
  sql: ['database', 'postgresql', 'sqlite', 'query'],
  auth: ['authentication', 'login', 'oauth', 'session', 'jwt'],
  authentication: ['auth', 'login', 'oauth', 'session', 'jwt'],
  k8s: ['kubernetes', 'container'],
  kubernetes: ['k8s', 'container'],
  perf: ['performance', 'latency', 'caching', 'optimization'],
  performance: ['perf', 'latency', 'caching', 'optimization'],
  llm: ['model', 'transformer', 'genai'],
  ai: ['artificial', 'intelligence', 'model'],
  ml: ['machine', 'learning', 'training'],
  api: ['endpoint', 'rest', 'http', 'webhook'],
  billing: ['payment', 'stripe', 'subscription', 'checkout', 'invoice'],
  payment: ['billing', 'stripe', 'subscription', 'checkout'],
  stripe: ['billing', 'payment', 'checkout', 'subscription'],
  css: ['styling', 'tailwind', 'layout', 'flexbox', 'grid'],
  ui: ['interface', 'frontend', 'design', 'component'],
  ux: ['usability', 'experience', 'accessibility'],
  rag: ['retrieval', 'semantic', 'embedding', 'knowledge'],
  security: ['encryption', 'vulnerability', 'xss', 'csrf', 'ssrf'],
};

export function expandQueryTokens(tokens: string[]): { primary: string[]; expanded: string[] } {
  const primary = Array.from(new Set(tokens));
  const primarySet = new Set(primary);
  const expandedSet = new Set<string>();
  for (const token of primary) {
    const synonyms = CONCEPT_SYNONYMS[token];
    if (!synonyms) continue;
    for (const syn of synonyms) {
      if (!primarySet.has(syn)) {
        expandedSet.add(syn);
      }
    }
  }
  return { primary, expanded: Array.from(expandedSet) };
}

function buildBigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    out.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return out;
}

export function scoreVerifiedFactMatch(
  query: string,
  fact: VerifiedFact,
  queryEmbedding?: number[],
): number {
  const rawQueryTokens = tokenize(query);
  const { primary: queryTokens, expanded: synonymTokens } = expandQueryTokens(rawQueryTokens);
  let lexicalScore = 0;

  if (queryTokens.length > 0) {
    const titleRaw = tokenize(fact.topic);
    const titleTokens = new Set(titleRaw);
    const categoryTokens = new Set(tokenize(fact.category));
    const tagTokens = new Set(fact.sourceTitles.flatMap((tag) => tokenize(tag)));
    const summaryRaw = tokenize(fact.summary);
    const contentTokens = new Set(summaryRaw);

    let weightedHits = 0;
    const stemOf = (t: string): string => {
      if (t.length >= 5 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
      if (t.length >= 5 && /(ches|shes|xes|zes|ses)$/.test(t)) return t.slice(0, -2);
      if (t.length >= 4 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us')) return t.slice(0, -1);
      return t;
    };
    const titleStems = new Set(titleRaw.map(stemOf));
    const contentStems = new Set(summaryRaw.map(stemOf));
    for (const token of queryTokens) {
      const tokenStem = stemOf(token);
      if (titleTokens.has(token) || titleStems.has(tokenStem)) {
        weightedHits += 1.5;
      } else if (tagTokens.has(token) || categoryTokens.has(token)) {
        weightedHits += 1.25;
      } else if (contentTokens.has(token) || contentStems.has(tokenStem)) {
        weightedHits += 1.0;
      } else {
        const hasPartial = Array.from(contentTokens).some(
          (ct) =>
            ct.length >= 4 &&
            token.length >= 4 &&
            (ct.startsWith(token.slice(0, 4)) || token.startsWith(ct.slice(0, 4))),
        );
        if (hasPartial) {
          weightedHits += 0.55;
        }
      }
    }

    // Calibrated concept/synonym boost (always lower weight than exact query token hits)
    let synonymHits = 0;
    for (const syn of synonymTokens) {
      if (titleTokens.has(syn)) {
        synonymHits += 0.5;
      } else if (contentTokens.has(syn) || tagTokens.has(syn) || categoryTokens.has(syn)) {
        synonymHits += 0.35;
      }
    }
    const cappedSynonymBoost = Math.min(0.4, synonymHits * 0.45);

    const normalizedQuery = query.toLowerCase().trim();
    const normalizedBody = `${fact.topic} ${fact.summary}`.toLowerCase();
    let phraseBoost = 0;
    if (normalizedQuery.length >= 8 && normalizedBody.includes(normalizedQuery)) {
      phraseBoost = 0.25;
    } else if (rawQueryTokens.length >= 2) {
      const qBigrams = buildBigrams(rawQueryTokens);
      const docBigrams = buildBigrams([...titleRaw, ...summaryRaw]);
      let bigramMatches = 0;
      for (const bg of qBigrams) {
        if (docBigrams.has(bg)) bigramMatches += 1;
      }
      if (bigramMatches > 0) {
        phraseBoost = Math.min(0.22, bigramMatches * 0.11);
      }
    }

    lexicalScore = Math.min(
      1,
      (weightedHits + cappedSynonymBoost) / Math.max(queryTokens.length, 1) + phraseBoost,
    );
  }

  if (
    queryEmbedding &&
    fact.embedding &&
    fact.embedding.length === queryEmbedding.length
  ) {
    const semanticScore = cosineSimilarity(queryEmbedding, fact.embedding);
    const blended = Math.max(
      lexicalScore,
      lexicalScore * 0.55 + semanticScore * 0.65,
    );
    return Math.min(1, Number(blended.toFixed(3)));
  }

  return Math.min(1, Number(lexicalScore.toFixed(3)));
}

export function findMatchingVerifiedFacts(
  query: string,
  facts: VerifiedFact[],
  queryEmbedding?: number[],
  minScore = 0.32,
): { fact: VerifiedFact; score: number }[] {
  return facts
    .filter((f) => Array.isArray(f.sourceUrls) && f.sourceUrls.length > 0)
    .map((fact) => ({
      fact,
      score: scoreVerifiedFactMatch(query, fact, queryEmbedding),
    }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export function extractHtmlArtifact(
  markdownText: string,
): { title: string; html: string } | null {
  const htmlFenceRegex = /```html\s*\n([\s\S]*?)```/i;
  const match = markdownText.match(htmlFenceRegex);
  if (!match || !match[1]) {
    return null;
  }

  const rawHtml = match[1].trim();
  if (
    !rawHtml.includes('<html') &&
    !rawHtml.includes('<!DOCTYPE') &&
    !rawHtml.includes('<body') &&
    !rawHtml.includes('<main') &&
    !rawHtml.includes('<section')
  ) {
    return null;
  }

  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = rawHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const cleanTitle = (
    titleMatch?.[1] ||
    h1Match?.[1]?.replace(/<[^>]+>/g, '') ||
    'Generated Website'
  )
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .trim()
    .slice(0, 64);

  const completeHtml =
    rawHtml.toLowerCase().includes('<!doctype') ||
    rawHtml.toLowerCase().includes('<html')
      ? rawHtml
      : `<!doctype html>\n<html lang="en">\n<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${cleanTitle}</title></head>\n<body>\n${rawHtml}\n</body>\n</html>`;

  return {
    title: cleanTitle || 'Generated Website',
    html: completeHtml,
  };
}
