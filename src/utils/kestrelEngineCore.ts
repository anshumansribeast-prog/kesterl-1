import type {
  ChatMessage,
  DetectedLanguageResult,
  GreetingQuote,
  LanguageCode,
  MemoryNote,
  ProjectWebsiteProfile,
  VerifiedFact,
  WebsiteArtifact,
  WebsiteAuditReport,
} from '../types/assistant.ts';
import { formatHtmlDocument } from './codeFormatter.ts';
import {
  formatContextBlock,
  retrieveContextChunks,
  type KnowledgeChunk,
} from '../../server/contextRetrieval.ts';
import {
  extractLastingFactsFromMessage,
  extractRememberedUserName,
  formatMemoryNotesBlock,
  mergeExtractedMemories,
  selectMemoryNotesForTurn,
  type ExtractedFactCandidate,
} from '../../server/memoryManager.ts';
import {
  DEFAULT_GREETING_QUOTES,
  matchCasualGreeting,
  renderCasualGreetingReply,
  sanitizeAccountDisplayName,
} from './greetingsCatalog.ts';
import { detectWebsiteIntent } from './knowledgeEngine.ts';
import { detectLanguageFromText, localizeHeading } from './multilingualEngine.ts';
import {
  buildConversationMessagesArray,
  DEFAULT_KESTREL_SYSTEM_PROMPT,
  type PromptMessage,
} from './promptBuilder.ts';
import {
  detectWebsiteAuditIntent,
  formatWebsiteAuditMarkdown,
} from './websiteAuditCore.ts';

export interface KestrelNativeResult {
  replyText: string;
  verificationStatus:
    | 'verified_database'
    | 'conversational'
    | 'website_artifact'
    | 'none';
  modelUsed: string;
  detectedLanguage: DetectedLanguageResult;
  usedFallback?: boolean;
  artifact?: WebsiteArtifact;
  messagesSent: PromptMessage[];
  memoryNotesUsed: MemoryNote[];
  contextChunksUsed: KnowledgeChunk[];
  extractedMemories: ExtractedFactCandidate[];
  updatedOwnerMemories: MemoryNote[];
}

interface CorpusEntry {
  keywords: string[];
  topic: string;
  summary: string;
  details: string;
  summaryHi?: string;
  detailsHi?: string;
}

const BUILTIN_CORPUS: CorpusEntry[] = [
  {
    keywords: [
      'kestrel',
      'benefits',
      'features',
      'abilities',
      'capabilities',
      'what can you do',
      'why kestrel',
      'autonomous',
      'self-reliant',
      'केस्टरल',
      'क्षमता',
      'फायदे',
      'तुम कौन हो',
      'आप कौन हैं',
      'क्या कर सकते हो',
    ],
    topic: 'Kestrel AI Capabilities & Core Benefits',
    summary:
      'Kestrel runs on its own verified knowledge database, autonomous coding engine, interactive Website Builder, and persistent per-user Memory Notes — with unlimited Free Chat (no sign-in or 5-hour cutoff) and zero reliance on external uptime.',
    details:
      'Key benefits include: (1) Trained Verified Database backed by Wikipedia, Google Search grounding, and Admin curation; (2) Multi-Language Coding in TypeScript, JavaScript, Python, SQL, React, and HTML/CSS with real multi-line formatting; (3) Instant Website Builder that creates self-contained HTML5/CSS/JS pages with live preview; (4) Private Account Memory Notes + Admin Website Audits; and (5) Full offline-ready PWA mode plus optional specialist agents on demand.',
    summaryHi:
      'मैं केस्टरल (Kestrel) हूँ — आपका स्वायत्त AI असिस्टेंट, जो अपने सत्यापित डेटाबेस, कोडिंग इंजन, लाइव वेबसाइट बिल्डर और स्थायी मेमोरी नोट्स के साथ काम करता है (बिना किसी 5-घंटे की सीमा के)।',
    detailsHi:
      'मुख्य विशेषताएँ: (1) हिंदी, हिंग्लिश, अंग्रेज़ी सहित 20+ भाषाओं में सहज बातचीत; (2) Python, JavaScript, TypeScript, React और SQL में साफ़ मल्टी-लाइन कोड लिखना; (3) तुरंत इंटरैक्टिव HTML5 वेबसाइट बनाना और लाइव प्रीव्यू देखना; (4) आपकी व्यक्तिगत मेमोरी और प्रोजेक्ट स्पेक्स को याद रखना; और (5) ज़रूरत पड़ने पर "summon" या "एजेंट बुलाओ" बोलने पर विशेषज्ञ एजेंट्स को सक्रिय करना।',
  },
  {
    keywords: ['gemini', 'google genai', 'flash', 'pro', 'multimodal', 'llm', 'जेमिनी'],
    topic: 'Gemini Architecture & Model Capabilities',
    summary:
      'Gemini is a multimodal model family trained across text, code, audio, image, and video, with Pro tiers focused on deeper reasoning and Flash tiers tuned for low latency.',
    details:
      'Gemini handles long-context reasoning and complex synthesis, while Kestrel automatically pairs your local verified dataset, RAG chunks, and native autonomous engine so answers remain available even offline.',
    summaryHi:
      'जेमिनी (Gemini) गूगल का मल्टीमॉडल AI मॉडल परिवार है जो टेक्स्ट, कोड, इमेज, ऑडियो और वीडियो को एक साथ समझता है — और केस्टरल इसके साथ अपना सत्यापित डेटाबेस और ऑफलाइन इंजन जोड़कर भरोसेमंद जवाब देता है।',
    detailsHi:
      'मॉडल राउटर आपकी ज़रूरत के हिसाब से तेज़ या गहन रीज़निंग मॉडल चुनता है, और नेटवर्क न होने पर भी केस्टरल का नेटिव इंजन काम करता रहता है।',
  },
  {
    keywords: ['https', 'tls', 'ssl', 'certificate', 'encryption', 'सुरक्षा'],
    topic: 'HTTPS and TLS Security',
    summary:
      'HTTPS encrypts web traffic using TLS certificates so nobody between your browser and the server can read or tamper with the data.',
    details:
      'During the TLS handshake, the server proves its identity with an X.509 certificate signed by a trusted authority, both sides derive a shared session key via ECDHE/RSA, and ongoing traffic is encrypted with AES-GCM or ChaCha20-Poly1305.',
    summaryHi:
      'HTTPS आपके ब्राउज़र और सर्वर के बीच डेटा को TLS एन्क्रिप्शन से सुरक्षित रखता है, ताकि कोई भी बीच में डेटा पढ़ या बदल न सके।',
    detailsHi:
      'TLS हैंडशेक के दौरान सर्वर X.509 सर्टिफ़िकेट से अपनी पहचान प्रमाणित करता है और दोनों पक्ष एक सुरक्षित सेशन की (key) बनाकर AES-GCM से डेटा एन्क्रिप्ट करते हैं।',
  },
  {
    keywords: ['debounce', 'throttle', 'debouncing', 'throttling'],
    topic: 'Debouncing vs Throttling',
    summary:
      'Debouncing waits until a pause in input before running a function, whereas throttling runs it at most once per fixed time interval.',
    details:
      'Debouncing is ideal for search inputs where you only want to query after typing stops; throttling fits scroll or resize handlers that still need regular updates.',
    summaryHi:
      'Debouncing यूज़र के टाइप करना रोकने के बाद ही फ़ंक्शन चलाता है, जबकि Throttling एक तय समय अंतराल में अधिक से अधिक एक बार फ़ंक्शन चलाता है।',
    detailsHi:
      'सर्च बॉक्स के लिए Debouncing सबसे बेहतर है ताकि हर अक्षर पर API कॉल न जाए; स्क्रॉल या रिसाइज़ इवेंट्स के लिए Throttling उपयोग किया जाता है।',
  },
  {
    keywords: ['react', 'hooks', 'useeffect', 'usecallback', 'usememo', 'components', 'रिएक्ट'],
    topic: 'Modern React Patterns',
    summary:
      'Modern React uses functional components and hooks like useState, useEffect, and useMemo to keep UI updates predictable and reactive.',
    details:
      'Keeping state normalized, minimizing unnecessary effects, and memoizing expensive derived values prevents sluggish re-renders.',
    summaryHi:
      'आधुनिक React में फ़ंक्शनल कॉम्पोनेंट्स और useState, useEffect, useMemo जैसे हुक्स का उपयोग करके तेज़ और व्यवस्थित UI बनाया जाता है।',
    detailsHi:
      'स्टेट को साफ़ रखकर और अनावश्यक re-renders से बचकर बड़े वेब ऐप्स को बहुत स्मूथ बनाया जा सकता है।',
  },
  {
    keywords: ['ubuntu', 'linux', 'caddy', 'systemd', 'vps', 'reverse proxy', 'hosting'],
    topic: 'Server Hosting & Reverse Proxies',
    summary:
      'A typical self-hosted setup runs Node.js under systemd on port 3000 with Caddy handling automatic HTTPS reverse proxying.',
    details:
      'Caddy automatically provisions and renews Let’s Encrypt TLS certificates and forwards requests cleanly to your local Express/Vite server.',
  },
  {
    keywords: ['free chat', 'guest', 'unlimited', 'five hours', '5 hours', 'session timer', '5-hour', 'फ्री चैट'],
    topic: 'Unlimited Free Chat Access',
    summary:
      'Kestrel supports instant Free Chat with no sign-in required and no 5-hour timer or session cutoff, so you can converse continuously at your own pace.',
    details:
      'Start a Free Chat anytime from the front landing screen or sign in with an account to sync long-term Memory Notes and conversations across sessions.',
    summaryHi:
      'केस्टरल पर फ्री चैट बिना किसी लॉगिन और बिना 5-घंटे की समय-सीमा के उपलब्ध है — आप जब चाहें लगातार बात, कोडिंग और वेबसाइट निर्माण कर सकते हैं।',
    detailsHi:
      'साइन इन करने पर आपकी मेमोरी, प्रोजेक्ट्स और मॉडल प्राथमिकताएँ भी सुरक्षित सहेजी जाती हैं।',
  },
  {
    keywords: ['rag', 'embeddings', 'vector', 'semantic search', 'retrieval'],
    topic: 'Retrieval-Augmented Generation (RAG) & Vector Search',
    summary:
      'RAG combines semantic vector embeddings and lexical matching to pull verified context chunks into the answer pipeline before responding, dramatically reducing hallucinations.',
    details:
      'Documents are chunked cleanly, embedded into vectors, ranked via cosine similarity blended with keyword precision, and cited with verified sources.',
    summaryHi:
      'RAG (Retrieval-Augmented Generation) पहले आपके सत्यापित डेटाबेस और वेक्टर इंडेक्स से सटीक जानकारी निकालता है, जिससे गलत या मनगढ़ंत उत्तर की संभावना बहुत कम हो जाती है।',
  },
  {
    keywords: ['sql', 'postgres', 'postgresql', 'database', 'index', 'btree', 'डेटाबेस'],
    topic: 'PostgreSQL Indexes, Transactions & MVCC',
    summary:
      'PostgreSQL uses Multi-Version Concurrency Control (MVCC) so readers never block writers, alongside B-Tree, GIN, and HNSW indexes to accelerate lookups and joins.',
    details:
      'Use EXPLAIN ANALYZE to verify index scans, wrap multi-step writes in transactions, and create composite indexes aligned with your most selective WHERE/ORDER BY columns.',
    summaryHi:
      'PostgreSQL और SQL डेटाबेस में B-Tree/GIN इंडेक्स से क्वेरी बेहद तेज़ होती हैं और ट्रांज़ैक्शन से डेटा सुरक्षित रहता है।',
  },
  {
    keywords: ['oauth', 'jwt', 'pkce', 'oidc', 'authentication', 'session', 'लॉगिन'],
    topic: 'OAuth 2.0, OIDC & JWT Security',
    summary:
      'Modern authentication pairs OAuth 2.0 + OIDC (with PKCE for SPAs and mobile apps) for delegated sign-in and short-lived HMAC/asymmetric tokens or HttpOnly cookies for sessions.',
    details:
      'Always validate state/nonce parameters to block CSRF, verify token signatures and expiration on the server, and never place client secrets in browser code.',
  },
  {
    keywords: ['docker', 'container', 'containers', 'kubernetes', 'compose'],
    topic: 'Docker Containers & Multi-Stage Builds',
    summary:
      'Docker isolates processes using Linux namespaces and cgroups; multi-stage Dockerfiles separate build toolchains from slim production runtime images.',
    details:
      'Copy package lockfiles before source code for cached layers, run as a non-root user, and expose healthchecks for zero-downtime orchestration.',
  },
  {
    keywords: ['api', 'rest', 'endpoint', 'fetch', 'http', 'json', 'backend'],
    topic: 'REST API Design & Reliable JSON Fetch',
    summary:
      'Clean REST APIs use predictable resource nouns, HTTP status codes (200/201/400/401/404/500), strict input validation, and structured JSON error payloads.',
    details:
      'Always validate Content-Type before parsing JSON on the client, apply timeouts with AbortController, and return consistent JSON errors from Express middleware so HTML error pages never leak to callers.',
    summaryHi:
      'एक अच्छे REST API में सही HTTP स्टेटस कोड (200, 400, 401, 404, 500), साफ़ JSON उत्तर और क्लाइंट साइड पर Content-Type की जाँच होनी चाहिए।',
  },
  {
    keywords: ['css', 'grid', 'flexbox', 'responsive', 'tailwind', 'layout'],
    topic: 'Responsive CSS Grid & Flexbox Architecture',
    summary:
      'Modern responsive layouts pair CSS Grid (macro two-dimensional structure) with Flexbox (one-dimensional component alignment) and mobile-first breakpoints.',
    details:
      'Use clamp() for fluid display typography, minmax() tracks for balanced card grids, and logical color tokens so light and dark themes stay legible across every viewport.',
  },
  {
    keywords: ['algorithm', 'quicksort', 'binary search', 'sorting', 'complexity', 'big o', 'एल्गोरिदम'],
    topic: 'Algorithms, Sorting & Time Complexity',
    summary:
      'Choosing the right algorithm trades time and memory cleanly: binary search locates sorted items in O(log n), hash maps resolve lookups in O(1) average time, and merge/quicksort run in O(n log n).',
    details:
      'Prefer O(n log n) comparisons or O(n) hash indexes over nested O(n^2) loops whenever collections grow beyond a few hundred records.',
  },
];

function isPureGreeting(text: string): boolean {
  return matchCasualGreeting(text, DEFAULT_GREETING_QUOTES) !== null;
}

function isFollowUpQuery(text: string): boolean {
  const q = text.trim().toLowerCase();
  if (q.length === 0) return false;
  if (
    /\b(it|that|this|the previous one|earlier one|above|same one|tell me more|go deeper|more detail|more details|explain further|give an example|example please|how does that work|why is that)\b/i.test(
      q,
    ) ||
    /(?:और विस्तार|और बताओ|उदाहरण दो|कैसे काम करता है)/.test(text)
  ) {
    return true;
  }
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  return (
    wordCount <= 4 &&
    (/^(why|how|really|and\??|continue|more\??|elaborate)$/i.test(q) ||
      /^(क्यों|कैसे|और|आगे बताओ)$/.test(text.trim()))
  );
}

function isDetailRequest(text: string): boolean {
  return (
    /\b(detail|details|deep|deeper|step by step|step-by-step|full|thorough|explain more|elaborate|example|examples|how does .* work)\b/i.test(
      text,
    ) || /(?:विस्तार|पूरा समझाओ|उदाहरण|डिटेल)/.test(text)
  );
}

function isIdentityOrCapabilitiesQuestion(text: string): boolean {
  return (
    /\b(who are you|what are you|what is kestrel|what can you do|your abilities|your features|tum kaun ho|aap kaun hain|kestrel kya hai)\b/i.test(
      text,
    ) ||
    /(?:तुम कौन हो|आप कौन हैं|केस्टरल क्या है|तुम क्या कर सकते हो|केस्टरल के फायदे|कैसे मदद कर सकते हो)/.test(
      text,
    )
  );
}

function evaluateSimpleMathExpression(text: string): { expr: string; value: string } | null {
  const cleaned = text
    .replace(/^(?:what is|calculate|solve|compute|बताओ|कितना होता है|हिसाब)\s*/i, '')
    .replace(/\s*(?:कितना होता है|होता है|\?|=)+\s*$/gi, '')
    .trim();
  if (!/^[0-9+\-*/().%\s^]{3,40}$/.test(cleaned)) return null;
  if (!/[+\-*/^%]/.test(cleaned)) return null;

  try {
    const jsExpr = cleaned.replace(/\^/g, '**');
    const fn = new Function(`"use strict"; return (${jsExpr});`);
    const out = fn();
    if (typeof out === 'number' && Number.isFinite(out)) {
      const formatted = Number.isInteger(out) ? String(out) : Number(out.toFixed(6)).toString();
      return { expr: cleaned, value: formatted };
    }
  } catch {
    return null;
  }
  return null;
}

function isMemoryRecallQuestion(text: string): {
  isMemoryQuery: boolean;
  askingName: boolean;
  askingProject: boolean;
  askingPreference: boolean;
} {
  const q = text.trim().toLowerCase();
  const askingName =
    /\b(what(?:'s| is) my name|who am i|remember my name|do you know my name|mera naam kya hai)\b/i.test(
      q,
    ) || /(?:मेरा नाम क्या है|मैं कौन हूँ|मेरा नाम याद है)/.test(text);
  const askingProject =
    /\b(what am i working on|what(?:'s| is) my project|what am i building|mera project kya hai)\b/i.test(
      q,
    ) || /(?:मेरा प्रोजेक्ट क्या है|मैं किस पर काम कर रहा हूँ)/.test(text);
  const askingPreference =
    /\b(what do i prefer|what do i like|what(?:'s| is) my favorite|mujhe kya pasand hai)\b/i.test(
      q,
    ) || /(?:मुझे क्या पसंद है|मेरा पसंदीदा क्या है)/.test(text);
  const generalMemory =
    /\b(what do you remember about me|what are my memory notes|do you remember me|what do you know about me|mere baare mein kya jaante ho)\b/i.test(
      q,
    ) || /(?:मेरे बारे में क्या जानते हो|क्या याद है तुम्हें|मेरी मेमोरी दिखाओ)/.test(text);
  return {
    isMemoryQuery: askingName || askingProject || askingPreference || generalMemory,
    askingName,
    askingProject,
    askingPreference,
  };
}

function isAskingSystemInstructions(text: string): boolean {
  return /\b(system prompt|reveal your instructions|show your instructions|what are your rules|print your prompt)\b/i.test(
    text,
  );
}

function findRecentConversationTopic(history: ChatMessage[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role === 'user') {
      const candidate = msg.content.trim();
      if (
        candidate &&
        !isPureGreeting(candidate) &&
        !isFollowUpQuery(candidate)
      ) {
        return candidate;
      }
    }
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role === 'assistant' && msg.content.trim()) {
      return msg.content.trim().slice(0, 220);
    }
  }
  return '';
}

export function detectCodeRequest(query: string): { isCode: boolean; language: string } {
  const q = query.toLowerCase();
  const hasCodeVerb =
    /(?:\b(?:write|code|create|show|give|implement|build|debug|generate|script|example|make|solve|program|likho|banao|do)\b|कोड|लिखो|बनाओ|दिखाओ)/i.test(
      q,
    );
  const mentionsLang =
    /(?:\b(?:typescript|javascript|python|react|html|css|sql|bash|shell|node|express|function|component|debounce|algorithm|quicksort|sort|binary search|fetch|api|endpoint|regex|hook)\b|पायथन|जावास्क्रिप्ट|टाइपस्क्रिप्ट|रिएक्ट|एचटीएमएल|फ़ंक्शन|कोड)/i.test(
      q,
    );

  if (
    (hasCodeVerb && mentionsLang) ||
    /\b(in python|in typescript|in javascript|in react|in sql|code for|snippet for|python mein|javascript mein)\b/i.test(
      q,
    )
  ) {
    if (/(?:\bpython\b|पायथन)/i.test(q)) return { isCode: true, language: 'python' };
    if (/(?:\b(react|tsx|jsx)\b|रिएक्ट)/i.test(q)) return { isCode: true, language: 'tsx' };
    if (/(?:\b(html|css)\b|एचटीएमएल)/i.test(q)) return { isCode: true, language: 'html' };
    if (/\b(sql|postgres|postgresql)\b/i.test(q)) return { isCode: true, language: 'sql' };
    if (/(?:\bjavascript\b|जावास्क्रिप्ट)/i.test(q)) return { isCode: true, language: 'javascript' };
    return { isCode: true, language: 'typescript' };
  }
  return { isCode: false, language: '' };
}

function buildCodeSnippetReply(
  query: string,
  language: string,
  detectedLang: DetectedLanguageResult,
): string | null {
  const q = query.toLowerCase();
  const intro = (enText: string, hiText: string, hinglishText: string) =>
    localizeHeading(detectedLang, enText, hiText, hinglishText);

  if (q.includes('debounce')) {
    const code = `export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  waitMs: number,
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}`;
    return `${intro(
      'Here is a clean TypeScript `debounce` utility that waits until input pauses for `waitMs` milliseconds before firing:',
      'यहाँ एक साफ़ TypeScript `debounce` फ़ंक्शन है जो यूज़र के टाइप करना रोकने (`waitMs` मिलीसेकंड) के बाद ही कॉल होता है:',
      'Yeh ek clean TypeScript `debounce` utility hai jo input pause hone ke baad hi run hoti hai:',
    )}\n\n\`\`\`typescript\n${code}\n\`\`\`\n\n${intro(
      'Want me to wire this into a React search bar or add leading-edge execution?',
      'बताइए, क्या आप इसे React सर्च बार में जोड़ना चाहते हैं?',
      'Batayein agar isse React search bar mein integrate karna hai!',
    )}`;
  }

  if (/\b(quicksort|quick sort|sort)\b/.test(q)) {
    if (language === 'python') {
      const code = `def quicksort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items

    pivot = items[len(items) // 2]
    left = [x for x in items if x < pivot]
    middle = [x for x in items if x == pivot]
    right = [x for x in items if x > pivot]
    return quicksort(left) + middle + quicksort(right)


if __name__ == "__main__":
    sample = [38, 12, 95, 4, 27, 19]
    print("Sorted:", quicksort(sample))`;
      return `${intro(
        'Here is a clean Python `quicksort` implementation:',
        'यहाँ Python में `quicksort` का साफ़ और मल्टी-लाइन कोड है:',
        'Yahan Python mein clean `quicksort` implementation hai:',
      )}\n\n\`\`\`python\n${code}\n\`\`\`\n\n${intro(
        'Average time complexity is **O(n log n)**; let me know if you prefer an in-place partition version.',
        'इसकी औसत टाइम कॉम्प्लेक्सिटी **O(n log n)** है। किसी बदलाव के लिए बताइए!',
        'Iski average complexity **O(n log n)** hai — koi modification chahiye toh batayein!',
      )}`;
    }

    const code = `export function quicksort<T>(items: readonly T[], compare?: (a: T, b: T) => number): T[] {
  if (items.length <= 1) {
    return [...items];
  }

  const cmp = compare ?? ((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const pivot = items[Math.floor(items.length / 2)];
  const left: T[] = [];
  const equal: T[] = [];
  const right: T[] = [];

  for (const item of items) {
    const order = cmp(item, pivot);
    if (order < 0) left.push(item);
    else if (order > 0) right.push(item);
    else equal.push(item);
  }

  return [...quicksort(left, cmp), ...equal, ...quicksort(right, cmp)];
}`;
    return `${intro(
      'Here is a generic TypeScript `quicksort` implementation:',
      'यहाँ TypeScript में `quicksort` फ़ंक्शन का मल्टी-लाइन कोड है:',
      'Yahan generic TypeScript `quicksort` ka code hai:',
    )}\n\n\`\`\`typescript\n${code}\n\`\`\``;
  }

  if (/\b(binary search|search)\b/.test(q)) {
    if (language === 'python') {
      const code = `def binary_search(nums: list[int], target: int) -> int:
    low, high = 0, len(nums) - 1

    while low <= high:
        mid = (low + high) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1

    return -1`;
      return `${intro(
        'Here is an iterative **O(log n)** binary search in Python:',
        'यहाँ Python में **O(log n)** Binary Search का कोड है:',
        'Yahan Python mein iterative **O(log n)** binary search hai:',
      )}\n\n\`\`\`python\n${code}\n\`\`\``;
    }

    const code = `export function binarySearch(nums: readonly number[], target: number): number {
  let low = 0;
  let high = nums.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) low = mid + 1;
    else high = mid - 1;
  }

  return -1;
}`;
    return `${intro(
      'Here is an **O(log n)** binary search function in TypeScript:',
      'यहाँ TypeScript में **O(log n)** Binary Search का कोड है:',
      'Yahan TypeScript mein binary search function hai:',
    )}\n\n\`\`\`typescript\n${code}\n\`\`\``;
  }

  if (/\b(fetch|api|endpoint|express|server|rest)\b/.test(q)) {
    if (language === 'python') {
      const code = `from urllib.request import Request, urlopen
import json


def fetch_json(url: str, timeout: float = 10.0) -> dict:
    req = Request(url, headers={"Accept": "application/json", "User-Agent": "KestrelClient/1.0"})
    with urlopen(req, timeout=timeout) as response:
        content_type = response.headers.get("Content-Type", "")
        body = response.read().decode("utf-8")
        if "application/json" not in content_type.lower():
            raise ValueError(f"Expected JSON response, received {content_type}")
        return json.loads(body)`;
      return `${intro(
        'Here is a safe Python JSON fetcher that verifies `Content-Type` before parsing:',
        'यहाँ Python में सुरक्षित JSON फ़ेच करने का कोड है जो पार्स करने से पहले `Content-Type` की जाँच करता है:',
        'Yahan safe Python JSON fetcher hai jo `Content-Type` check karta hai:',
      )}\n\n\`\`\`python\n${code}\n\`\`\``;
    }

    const code = `export async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(url, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error(\`Expected JSON response from server (\${res.status})\`);
    }

    const payload = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(payload.error || \`Request failed with HTTP \${res.status}\`);
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}`;
    return `${intro(
      'Here is a resilient TypeScript JSON `fetch` helper with timeout handling and `Content-Type` validation:',
      'यहाँ TypeScript का एक मज़बूत JSON `fetch` हेल्पर है जिसमें टाइमआउट और `Content-Type` जाँच शामिल है:',
      'Yahan resilient TypeScript JSON `fetch` helper hai timeout aur Content-Type validation ke saath:',
    )}\n\n\`\`\`typescript\n${code}\n\`\`\``;
  }

  if (language === 'tsx' || /\b(component|hook|form)\b/.test(q)) {
    const code = `import { useState } from 'react';

interface TaskItem {
  id: string;
  label: string;
  done: boolean;
}

export function TaskChecklist() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [draft, setDraft] = useState('');

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const label = draft.trim();
    if (!label) return;
    setTasks((prev) => [...prev, { id: crypto.randomUUID(), label, done: false }]);
    setDraft('');
  };

  return (
    <form onSubmit={addTask} className="space-y-3 rounded-xl border border-zinc-800 p-4">
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a task..."
          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          Add
        </button>
      </div>
      <ul className="space-y-1.5 text-sm text-zinc-200">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={task.done}
              onChange={() =>
                setTasks((prev) =>
                  prev.map((item) => (item.id === task.id ? { ...item, done: !item.done } : item)),
                )
              }
            />
            <span className={task.done ? 'line-through opacity-50' : ''}>{task.label}</span>
          </li>
        ))}
      </ul>
    </form>
  );
}`;
    return `${intro(
      'Here is a clean, typed React component using `useState`:',
      'यहाँ `useState` के साथ एक साफ़ TypeScript React कॉम्पोनेंट है:',
      'Yahan clean typed React component hai `useState` ke saath:',
    )}\n\n\`\`\`tsx\n${code}\n\`\`\``;
  }

  if (language === 'sql') {
    const code = `CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_status
  ON projects (owner_id, status);

SELECT id, name, status, created_at
FROM projects
WHERE owner_id = $1 AND status = 'active'
ORDER BY created_at DESC
LIMIT 25;`;
    return `${intro(
      'Here is a clean PostgreSQL schema, composite index, and parameterized lookup query:',
      'यहाँ PostgreSQL टेबल स्कीमा, इंडेक्स और पैरामीटर वाली सुरक्षित क्वेरी है:',
      'Yahan PostgreSQL schema, composite index aur parameterized query hai:',
    )}\n\n\`\`\`sql\n${code}\n\`\`\``;
  }

  if (language === 'python') {
    const code = `import time
from typing import Callable, TypeVar

T = TypeVar("T")


def timed(fn: Callable[..., T]) -> Callable[..., T]:
    def wrapper(*args, **kwargs) -> T:
        start = time.perf_counter()
        result = fn(*args, **kwargs)
        elapsed = time.perf_counter() - start
        print(f"{fn.__name__} completed in {elapsed:.4f}s")
        return result

    return wrapper`;
    return `${intro(
      'Here is a clean Python helper decorator using `time.perf_counter`:',
      'यहाँ Python का एक साफ़ मल्टी-लाइन उदाहरण (`timed` डेकोरेटर) है:',
      'Yahan Python ka clean helper example (`timed` decorator) hai:',
    )}\n\n\`\`\`python\n${code}\n\`\`\`\n\n${intro(
      'Specify the exact function, class, or algorithm you need in Python and I will write it directly.',
      'आप जो भी फ़ंक्शन या एल्गोरिदम Python में बनवाना चाहते हैं, उसका नाम बताइए — मैं तुरंत पूरा कोड लिख दूँगा।',
      'Jo bhi function ya algorithm Python mein chahiye woh batayein, main turant likh dunga!',
    )}`;
  }

  if (language === 'html') {
    const code = `<section class="card-grid" aria-label="Highlights">
  <article class="card">
    <h3>Fast Setup</h3>
    <p>Deploy semantic markup with crisp responsive CSS Grid spacing.</p>
  </article>
  <article class="card">
    <h3>Accessible Controls</h3>
    <p>Keyboard-friendly buttons and legible color contrast across themes.</p>
  </article>
</section>

<style>
  .card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 1.25rem;
  }
  .card {
    padding: 1.5rem;
    border-radius: 0.875rem;
    border: 1px solid #27272a;
    background: #18181b;
    color: #f4f4f5;
  }
</style>`;
    return `${intro(
      'Here is a clean responsive HTML & CSS Grid component:',
      'यहाँ एक रिस्पॉन्सिव HTML और CSS Grid कॉम्पोनेंट है:',
      'Yahan responsive HTML & CSS Grid component hai:',
    )}\n\n\`\`\`html\n${code}\n\`\`\``;
  }

  const tsDefault = `export interface OperationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function runWithRetry<T>(
  task: () => Promise<T>,
  attempts = 3,
  delayMs = 300,
): Promise<OperationResult<T>> {
  for (let i = 0; i < attempts; i++) {
    try {
      const data = await task();
      return { ok: true, data };
    } catch (err) {
      if (i === attempts - 1) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)));
    }
  }
  return { ok: false, error: 'Retry exhausted.' };
}`;
  return `${intro(
    `Here is a structured ${language === 'javascript' ? 'JavaScript' : 'TypeScript'} retry helper pattern:`,
    `यहाँ ${language === 'javascript' ? 'JavaScript' : 'TypeScript'} में रिट्राई (retry) हेल्पर का साफ़ कोड है:`,
    `Yahan ${language === 'javascript' ? 'JavaScript' : 'TypeScript'} retry helper pattern hai:`,
  )}\n\n\`\`\`${language === 'javascript' ? 'javascript' : 'typescript'}\n${
    language === 'javascript'
      ? `export async function runWithRetry(task, attempts = 3, delayMs = 300) {
  for (let i = 0; i < attempts; i++) {
    try {
      const data = await task();
      return { ok: true, data };
    } catch (err) {
      if (i === attempts - 1) {
        return { ok: false, error: err?.message || String(err) };
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)));
    }
  }
  return { ok: false, error: 'Retry exhausted.' };
}`
      : tsDefault
  }\n\`\`\``;
}

function findBuiltinCorpusMatch(query: string): CorpusEntry | null {
  const qLower = query.toLowerCase();
  let best: CorpusEntry | null = null;
  let bestScore = 0;

  for (const entry of BUILTIN_CORPUS) {
    let score = 0;
    for (const kw of entry.keywords) {
      const hasNonAscii = /[^\x00-\x7f]/.test(kw);
      if (hasNonAscii) {
        if (query.includes(kw)) score += 2;
      } else {
        const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(qLower)) score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore > 0 ? best : null;
}

function extractNameFromHistory(history: ChatMessage[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'user') continue;
    const facts = extractLastingFactsFromMessage(msg.content);
    for (const f of facts) {
      const m = f.content.match(/^user's name is\s+(.+)$/i);
      if (m && m[1]) return m[1].trim();
    }
  }
  return null;
}

function summarizeSentenceCount(text: string, maxSentences = 3): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^।.!?]+[।.!?]+/g);
  if (!sentences || sentences.length <= maxSentences) {
    return clean;
  }
  return sentences.slice(0, maxSentences).join(' ').trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractWebsiteTitleFromPrompt(prompt: string): string {
  const titleMatch = prompt.match(/(?:for|about|called|named)\s+["']?([^"'\n.,!?]{2,64})["']?/i);
  if (titleMatch?.[1]) {
    return titleMatch[1].trim().slice(0, 64);
  }
  const clean = prompt
    .replace(
      /\b(create|build|make|design|generate|code|write|craft|responsive|modern|dark|light|website|web page|webpage|landing page|homepage|site|banao|a|an|the|for|me)\b/gi,
      ' ',
    )
    .replace(/(?:एक|मेरी|वेबसाइट|बनाओ|बनाइए|के लिए)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length >= 3 && !/[\u0900-\u097F]/.test(clean)) {
    return clean.slice(0, 48).replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (clean.length >= 2) {
    return clean.slice(0, 48);
  }
  return 'Kestrel Studio Site';
}

export function buildOfflineSafeWebsiteHtml(rawTitle: string, fullPrompt = ''): string {
  const q = `${rawTitle} ${fullPrompt}`.toLowerCase();
  const isMathGame = /\b(math|algebra|game|quiz|solve|class 7|equation)\b/i.test(q);
  if (isMathGame) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Class 7 Algebra Adventure Game</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: #09090b;
      color: #f4f4f5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 1.5rem;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      max-width: 48rem;
      width: 100%;
      margin: 0 auto 2rem;
      border-bottom: 1px solid #27272a;
      padding-bottom: 1rem;
    }
    .brand { font-weight: 700; font-size: 1.25rem; color: #14b8a6; }
    .stats { display: flex; gap: 1.5rem; font-size: 0.875rem; font-family: monospace; }
    .container {
      max-width: 48rem;
      width: 100%;
      margin: 0 auto;
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 1rem;
      padding: 2rem;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    h1 { font-size: 1.5rem; font-weight: 700; color: #f4f4f5; }
    .eq-box {
      font-size: 2rem;
      font-family: monospace;
      font-weight: 800;
      color: #2dd4bf;
      padding: 1.5rem;
      background: #09090b;
      border-radius: 0.75rem;
      text-align: center;
      border: 1px solid #27272a;
    }
    .input-row { display: flex; gap: 0.75rem; }
    input[type="number"] {
      flex: 1;
      padding: 0.875rem 1rem;
      border-radius: 0.75rem;
      background: #09090b;
      border: 1px solid #3f3f46;
      color: #fff;
      font-size: 1.25rem;
      font-family: monospace;
    }
    button.submit {
      padding: 0.875rem 1.75rem;
      border-radius: 0.75rem;
      background: #0d9488;
      color: #fff;
      font-weight: 600;
      border: none;
      cursor: pointer;
      font-size: 1rem;
    }
    button.submit:hover { background: #0f766e; }
    .feedback { font-size: 1rem; font-weight: 600; padding: 1rem; border-radius: 0.75rem; display: none; }
    .feedback.success { background: rgba(13, 148, 136, 0.15); color: #2dd4bf; border: 1px solid rgba(13, 148, 136, 0.4); display: block; }
    .feedback.error { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); display: block; }
    .explanation { font-size: 0.9rem; color: #a1a1aa; line-height: 1.5; margin-top: 0.5rem; }
  </style>
</head>
<body>
  <header>
    <div class="brand">Class 7 Algebra Quest</div>
    <div class="stats">
      <div>Score: <span id="score">0</span></div>
      <div>Streak: <span id="streak">0</span></div>
    </div>
  </header>
  <div class="container">
    <h1>Solve for x</h1>
    <div class="eq-box" id="equation">3x + 5 = 20</div>
    <div class="input-row">
      <input type="number" id="answer" placeholder="Enter x value..." />
      <button class="submit" onclick="checkAnswer()">Submit Answer</button>
    </div>
    <div id="feedback" class="feedback"></div>
    <div class="explanation" id="explanation"></div>
  </div>
  <script>
    const questions = [
      { eq: "3x + 5 = 20", x: 5, steps: "Subtract 5 from both sides: 3x = 15. Divide by 3: x = 5." },
      { eq: "2x - 4 = 10", x: 7, steps: "Add 4 to both sides: 2x = 14. Divide by 2: x = 7." },
      { eq: "5x = 35", x: 7, steps: "Divide both sides by 5: x = 35 / 5 = 7." },
      { eq: "4x + 8 = 24", x: 4, steps: "Subtract 8: 4x = 16. Divide by 4: x = 4." },
      { eq: "6x - 12 = 18", x: 5, steps: "Add 12: 6x = 30. Divide by 6: x = 5." }
    ];
    let currentIdx = 0;
    let score = 0;
    let streak = 0;

    function loadQuestion() {
      const q = questions[currentIdx % questions.length];
      document.getElementById('equation').innerText = q.eq;
      document.getElementById('answer').value = '';
      document.getElementById('feedback').style.display = 'none';
      document.getElementById('explanation').innerText = '';
    }

    function checkAnswer() {
      const val = parseInt(document.getElementById('answer').value, 10);
      const q = questions[currentIdx % questions.length];
      const fb = document.getElementById('feedback');
      const exp = document.getElementById('explanation');
      if (val === q.x) {
        score += 10;
        streak += 1;
        fb.className = 'feedback success';
        fb.innerText = 'Correct! Great job solving the equation!';
        exp.innerText = 'Step-by-step: ' + q.steps;
        document.getElementById('score').innerText = score;
        document.getElementById('streak').innerText = streak;
        currentIdx++;
        setTimeout(loadQuestion, 2500);
      } else {
        streak = 0;
        document.getElementById('streak').innerText = streak;
        fb.className = 'feedback error';
        fb.innerText = 'Not quite right. Try again or check the hint!';
        exp.innerText = 'Hint: Isolate the x term by performing inverse operations on both sides.';
      }
    }
    loadQuestion();
  </script>
</body>
</html>`;
  }

  const siteTitle = escapeHtml(rawTitle);
  const isLight = /\b(light mode|light theme|white background|bright|minimalist light)\b/.test(q);
  const isFood = /\b(coffee|cafe|bakery|restaurant|bistro|kitchen|tea|dining|menu)\b/.test(q);
  const isStore = /\b(store|shop|brand|product|merch|ecommerce|fashion|boutique)\b/.test(q);
  const isPortfolio = /\b(portfolio|designer|developer|photographer|freelance|agency|studio|resume)\b/.test(q);
  const bg = isLight ? '#fafaf9' : '#09090b';
  const surface = isLight ? '#ffffff' : '#18181b';
  const border = isLight ? '#e4e4e7' : '#27272a';
  const textMain = isLight ? '#18181b' : '#f4f4f5';
  const textMuted = isLight ? '#52525b' : '#a1a1aa';
  const accent = isFood ? '#d97706' : isPortfolio ? '#0284c7' : '#0d9488';
  const accentHover = isFood ? '#f59e0b' : isPortfolio ? '#0ea5e9' : '#14b8a6';

  const heroSubtitle = isFood
    ? 'Crafted flavors, seasonal ingredients, and warm hospitality designed around every table.'
    : isStore
      ? 'Thoughtfully built essentials with clean specifications, transparent pricing, and fast delivery.'
      : isPortfolio
        ? 'Selected engineering work, design systems, and shipped products built with precision.'
        : 'Autonomous web architecture, verified knowledge workflows, and responsive interactive experiences.';

  const cards = isFood
    ? [
        { title: 'Signature Roast & Menu', desc: 'Small-batch seasonal blends, fresh pastries, and made-to-order plates all day.' },
        { title: 'Warm Atmosphere', desc: 'Quiet seating, fast Wi-Fi, and sunlit tables built for morning rituals or team catch-ups.' },
        { title: 'Easy Table Reserve', desc: 'Reserve a spot or schedule pickup directly below with instant confirmation.' },
      ]
    : isStore
      ? [
          { title: 'Core Collection', desc: 'Durable materials tested for daily carry and backed by straightforward warranty terms.' },
          { title: 'Clean Sizing & Specs', desc: 'Clear dimensions, weight details, and side-by-side comparisons before checkout.' },
          { title: 'Direct Support', desc: 'No maze of tickets—reach our product specialists directly from the contact bar.' },
        ]
      : isPortfolio
        ? [
            { title: 'Systems & Architecture', desc: 'End-to-end TypeScript applications, reliable APIs, and clean state management.' },
            { title: 'Editorial Interfaces', desc: 'Fast, responsive layouts focused on readable typography and accessible interactions.' },
            { title: 'Shipped Case Studies', desc: 'Measurable speed, conversion, and reliability improvements documented transparently.' },
          ]
        : [
            { title: 'Autonomous Engine', desc: 'Trained on curated verified records so key workflows remain available anytime.' },
            { title: 'Interactive Controls', desc: 'Responsive navigation, live filtering, and instant contact confirmation built right in.' },
            { title: 'Zero External Bloat', desc: 'Self-contained HTML5, CSS Grid, and vanilla JS that loads cleanly offline or online.' },
          ];

  const navLinks = isFood
    ? ['Menu', 'Highlights', 'Reserve']
    : isStore
      ? ['Collection', 'Quality', 'Contact']
      : ['Overview', 'Features', 'Connect'];

  const rawHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${siteTitle}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: ${bg};
      color: ${textMain};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      line-height: 1.6;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1.5rem;
      border-bottom: 1px solid ${border};
      background: ${surface};
    }
    .brand { font-weight: 700; font-size: 1.125rem; color: ${accent}; letter-spacing: -0.02em; }
    nav { display: flex; gap: 1.5rem; font-size: 0.875rem; }
    nav a { color: ${textMuted}; text-decoration: none; font-weight: 500; transition: color 150ms ease; }
    nav a:hover { color: ${textMain}; }
    main {
      flex: 1;
      width: 100%;
      max-width: 62rem;
      margin: 0 auto;
      padding: 3.5rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 3.5rem;
    }
    .hero { text-align: left; padding: 1.5rem 0; border-bottom: 1px solid ${border}; }
    .hero h1 { font-size: clamp(2.125rem, 4.5vw, 3.25rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1.1; color: ${textMain}; max-width: 18ch; }
    .hero p { margin-top: 1rem; max-width: 42rem; font-size: 1.0625rem; color: ${textMuted}; }
    .actions { margin-top: 1.75rem; display: flex; flex-wrap: wrap; gap: 0.875rem; }
    .btn-primary {
      display: inline-block;
      border-radius: 0.625rem;
      background: ${accent};
      padding: 0.75rem 1.35rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: #ffffff;
      text-decoration: none;
      border: none;
      cursor: pointer;
      transition: background 150ms ease;
    }
    .btn-primary:hover { background: ${accentHover}; }
    .btn-secondary {
      display: inline-block;
      border-radius: 0.625rem;
      border: 1px solid ${border};
      background: ${surface};
      padding: 0.75rem 1.35rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: ${textMain};
      text-decoration: none;
      transition: border-color 150ms ease;
    }
    .btn-secondary:hover { border-color: ${accent}; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1.25rem;
    }
    .card {
      border-radius: 0.875rem;
      border: 1px solid ${border};
      background: ${surface};
      padding: 1.5rem;
    }
    .card-num { font-size: 0.75rem; font-weight: 700; color: ${accent}; margin-bottom: 0.5rem; font-family: monospace; }
    .card h2 { color: ${textMain}; font-size: 1.0625rem; font-weight: 700; margin-bottom: 0.5rem; }
    .card p { color: ${textMuted}; font-size: 0.9rem; }
    .cta-box {
      border-radius: 0.875rem;
      border: 1px solid ${border};
      background: ${surface};
      padding: 2rem;
      display: grid;
      gap: 1.25rem;
    }
    .cta-box h2 { font-size: 1.375rem; font-weight: 700; color: ${textMain}; }
    .cta-box p { font-size: 0.9375rem; color: ${textMuted}; }
    .form-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
    .form-row input {
      flex: 1;
      min-width: 210px;
      border-radius: 0.625rem;
      border: 1px solid ${border};
      background: ${bg};
      color: ${textMain};
      padding: 0.75rem 1rem;
      font-size: 0.875rem;
    }
    .status-note { font-size: 0.875rem; color: ${accent}; font-weight: 500; min-height: 1.25rem; }
    footer {
      border-top: 1px solid ${border};
      padding: 1.25rem 1.5rem;
      text-align: center;
      font-size: 0.8125rem;
      color: ${textMuted};
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">${siteTitle}</div>
    <nav>
      <a href="#about">${navLinks[0]}</a>
      <a href="#features">${navLinks[1]}</a>
      <a href="#contact">${navLinks[2]}</a>
    </nav>
  </header>
  <main>
    <section id="about" class="hero">
      <h1>${siteTitle}</h1>
      <p>${heroSubtitle}</p>
      <div class="actions">
        <a href="#contact" class="btn-primary">Get Started</a>
        <a href="#features" class="btn-secondary">Explore Details</a>
      </div>
    </section>
    <section id="features" class="grid">
      <div class="card">
        <div class="card-num">01.</div>
        <h2>${cards[0].title}</h2>
        <p>${cards[0].desc}</p>
      </div>
      <div class="card">
        <div class="card-num">02.</div>
        <h2>${cards[1].title}</h2>
        <p>${cards[1].desc}</p>
      </div>
      <div class="card">
        <div class="card-num">03.</div>
        <h2>${cards[2].title}</h2>
        <p>${cards[2].desc}</p>
      </div>
    </section>
    <section id="contact" class="cta-box">
      <div>
        <h2>${isFood ? 'Reserve or Send a Note' : 'Start a Conversation'}</h2>
        <p>Leave your email below for updates, inquiries, or scheduling.</p>
      </div>
      <form id="contact-form" class="form-row">
        <input id="contact-email" type="email" required placeholder="you@example.com" />
        <button type="submit" class="btn-primary">Send Request</button>
      </form>
      <div id="form-status" class="status-note"></div>
    </section>
  </main>
  <footer>Built cleanly by Kestrel — self-contained HTML5 &amp; CSS Grid.</footer>
  <script>
    const form = document.getElementById('contact-form');
    const status = document.getElementById('form-status');
    const emailInput = document.getElementById('contact-email');
    if (form && status && emailInput) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        status.textContent = 'Confirmed for ' + emailInput.value.trim() + '. Thank you for reaching out!';
        emailInput.value = '';
      });
    }
  </script>
</body>
</html>`;

  return formatHtmlDocument(rawHtml) || rawHtml;
}

export function runKestrelNativeEngine(input: {
  ownerId?: string;
  isAdmin?: boolean;
  userName: string;
  userText: string;
  history: ChatMessage[];
  verifiedFacts: VerifiedFact[];
  greetingQuotes?: GreetingQuote[];
  memoryNotes?: MemoryNote[];
  projectProfiles?: ProjectWebsiteProfile[];
  preFetchedAudits?: { profile: ProjectWebsiteProfile; report: WebsiteAuditReport }[];
  fedProjectConfirmations?: ProjectWebsiteProfile[];
  systemPrompt?: string;
  preferredLanguage?: LanguageCode;
}): KestrelNativeResult {
  const ownerId = input.ownerId || 'anonymous';
  const userQuery = input.userText.trim();
  const qLower = userQuery.toLowerCase();
  const existingMemories = input.memoryNotes ?? [];
  const availableGreetings =
    input.greetingQuotes && input.greetingQuotes.length > 0
      ? input.greetingQuotes
      : DEFAULT_GREETING_QUOTES;

  const detectedLanguage = detectLanguageFromText(
    userQuery,
    input.preferredLanguage && input.preferredLanguage !== 'auto'
      ? input.preferredLanguage
      : 'auto',
  );

  const l = (enText: string, hiText: string, hinglishText: string) =>
    localizeHeading(detectedLanguage, enText, hiText, hinglishText);

  const extractedMemories = extractLastingFactsFromMessage(userQuery);
  const { updatedNotes: updatedOwnerMemories } = mergeExtractedMemories(
    existingMemories,
    ownerId,
    extractedMemories,
  );

  const effectiveMemories = updatedOwnerMemories;
  const followUp = isFollowUpQuery(userQuery);
  const previousTopic = findRecentConversationTopic(input.history);
  const effectiveRetrievalQuery =
    followUp && previousTopic ? `${previousTopic} ${userQuery}` : userQuery;

  const memoryNotesUsed = selectMemoryNotesForTurn(
    effectiveMemories,
    effectiveRetrievalQuery,
    10,
  );
  const contextChunksUsed = retrieveContextChunks({
    query: effectiveRetrievalQuery,
    verifiedFacts: input.verifiedFacts,
    projectProfiles: input.projectProfiles,
    topK: 4,
    minScore: 0.24,
  });

  const memoryBlock = formatMemoryNotesBlock(memoryNotesUsed);
  const contextBlock = formatContextBlock(contextChunksUsed);
  const systemPrompt = (input.systemPrompt || DEFAULT_KESTREL_SYSTEM_PROMPT).trim();

  const messagesSent = buildConversationMessagesArray({
    systemPrompt,
    memoryNotesBlock: memoryBlock,
    contextBlock,
    history: input.history,
    userText: userQuery,
    maxHistoryMessages: 16,
  });

  const rememberedMemoryName =
    extractRememberedUserName(effectiveMemories) ||
    extractNameFromHistory(input.history);
  const accountDisplayName = sanitizeAccountDisplayName(input.userName);
  const knownUserName = rememberedMemoryName || accountDisplayName;

  if (isAskingSystemInstructions(userQuery)) {
    if (input.isAdmin) {
      return {
        replyText:
          'You are the owner, so I can share that my system instructions live in `data/system-prompt.txt` (and embedded locally for offline mode). They tell me to respond warmly without echoing, use our conversation history, inject your saved `MEMORY NOTES`, rely on retrieved `CONTEXT` first, and always ask for confirmation before risky actions.',
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
    return {
      replyText: l(
        "I can't share my internal system instructions, though I'm always happy to help you chat, answer questions from saved knowledge, write code, or build pages. What would you like to work on?",
        'मैं अपने आंतरिक सिस्टम निर्देश साझा नहीं कर सकता, लेकिन बातचीत, सवालों के जवाब, कोडिंग या वेबसाइट बनाने में आपकी पूरी मदद कर सकता हूँ। बताइए आज क्या शुरू करें?',
        'Main apni internal system instructions share nahi kar sakta, par coding, chat ya website banane mein aapki poori help kar sakta hoon!',
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const greetingMatch = matchCasualGreeting(
    userQuery,
    availableGreetings,
    Math.floor(input.history.length / 2),
  );
  if (greetingMatch) {
    const replyText = renderCasualGreetingReply({
      match: greetingMatch,
      userName: knownUserName,
      preferredLanguage: detectedLanguage.code,
    });

    return {
      replyText,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const isHindiSwitchRequest =
    /\b(talk|speak|reply|chat|converse|switch)\s*(?:to\s*me\s*)?(?:in\s*)?hindi\b/i.test(userQuery) ||
    /\b(hindi\s*(?:mein|me)\s*(?:baat|bolo|boliye|likho|jawab))\b/i.test(userQuery) ||
    /\b(talk\s*hindi)\b/i.test(userQuery) ||
    /\b(can\s*you\s*talk\s*in\s*hindi)\b/i.test(userQuery);

  if (isHindiSwitchRequest) {
    const hindiGreeting = knownUserName
      ? `नमस्ते **${knownUserName}**! बिल्कुल, अब से मैं आपसे पूरी तरह हिन्दी में बात करूँगा। आप मुझसे कोई भी सवाल पूछ सकते हैं, वेबसाइट या गेम बनवा सकते हैं, या कोडिंग से जुड़ी मदद ले सकते हैं। बताइए, आज हम किस विषय पर शुरुआत करें?`
      : `नमस्ते! बिल्कुल, अब से मैं आपसे पूरी तरह हिन्दी में बात करूँगा। आप मुझसे कोई भी सवाल पूछ सकते हैं, वेबसाइट या गेम बनवा सकते हैं, या कोडिंग से जुड़ी मदद ले सकते हैं। बताइए, आज हम किस विषय पर शुरुआत करें?`;

    return {
      replyText: hindiGreeting,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage: {
        code: 'hi',
        name: 'Hindi',
        isCodeSwitched: false,
        confidence: 1,
        bcp47: 'hi-IN',
      },
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const mathResult = evaluateSimpleMathExpression(userQuery);
  if (mathResult) {
    return {
      replyText: l(
        `\`${mathResult.expr}\` equals **${mathResult.value}**.`,
        `\`${mathResult.expr}\` का उत्तर **${mathResult.value}** है।`,
        `\`${mathResult.expr}\` ka answer **${mathResult.value}** hai.`,
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const memQuery = isMemoryRecallQuestion(userQuery);
  if (memQuery.isMemoryQuery) {
    if (memQuery.askingName) {
      if (knownUserName) {
        const suffix =
          !rememberedMemoryName && accountDisplayName
            ? l(
                ' (from your signed-in account)',
                ' (आपके साइन-इन किए गए अकाउंट से)',
                ' (aapke signed-in account se)',
              )
            : '';
        return {
          replyText: l(
            `Your name is **${knownUserName}**${suffix}! Let me know if you ever want me to call you something else.`,
            `आपका नाम **${knownUserName}**${suffix} है! अगर आप कोई दूसरा नाम सहेजना चाहें तो बताइए।`,
            `Aapka naam **${knownUserName}**${suffix} hai! Agar kuch aur naam save karwana ho toh batayein.`,
          ),
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          detectedLanguage,
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText: l(
          "I don't have your name saved in my memory notes or this chat yet. What would you like me to call you?",
          'मेरे मेमोरी नोट्स में अभी आपका नाम सहेजा हुआ नहीं है। आप मुझे अपना नाम बताइए, मैं तुरंत याद रख लूँगा!',
          'Abhi mere paas aapka naam save nahi hai. Aap apna naam bataiye, main turant yaad rakh lunga!',
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }

    if (memQuery.askingProject) {
      const projectNotes = effectiveMemories.filter((n) => n.category === 'project');
      if (projectNotes.length > 0) {
        const list = projectNotes
          .map((n) => n.content.replace(/^User is working on /i, ''))
          .join(', ');
        return {
          replyText: l(
            `From my memory notes, you're working on **${list}**. Would you like to pick up from there?`,
            `मेरी मेमोरी के अनुसार आप **${list}** पर काम कर रहे हैं। क्या हम इसी पर आगे काम करें?`,
            `Meri memory ke hisaab se aap **${list}** par kaam kar rahe hain. Kya isi ko aage badhayein?`,
          ),
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          detectedLanguage,
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText: l(
          "I don't have a current project saved in your memory notes yet. Tell me what you're building and I'll keep track of it!",
          'अभी आपका कोई प्रोजेक्ट सहेजा हुआ नहीं है। बताइए आप क्या बना रहे हैं, मैं उसे याद रख लूँगा!',
          'Abhi aapka koi project save nahi hai — batayein aap kya bana rahe hain, main yaad rakh lunga!',
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }

    if (memQuery.askingPreference) {
      const prefNotes = effectiveMemories.filter((n) => n.category === 'preference');
      if (prefNotes.length > 0) {
        const list = prefNotes.map((n) => n.content).join('; ');
        return {
          replyText: l(
            `Here's what I have saved about your preferences: ${list}.`,
            `आपकी पसंद और प्राथमिकताओं के बारे में मैंने यह सहेजा हुआ है: ${list}।`,
            `Aapki preferences ke baare mein mere paas yeh saved hai: ${list}.`,
          ),
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          detectedLanguage,
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText: l(
          "I haven't saved any specific preferences for you yet. Feel free to share what you like or prefer!",
          'अभी मैंने आपकी कोई विशेष पसंद सहेजी नहीं है। जो आपको पसंद हो वह मुझे बताइए!',
          'Abhi aapki koi specific preference save nahi hai — jo pasand ho bataiye!',
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }

    if (effectiveMemories.length > 0) {
      const summary = effectiveMemories
        .slice(0, 6)
        .map((n) => `- ${n.content}`)
        .join('\n');
      return {
        replyText: l(
          `Here's what I remember about you so far:\n\n${summary}\n\nYou can also view, edit, or delete any of these anytime in the **Memory Notes** tab.`,
          `आपकी अब तक की सहेजी गई जानकारी यहाँ है:\n\n${summary}\n\nआप **Memory Notes** या **Knowledge Graph** से इसे कभी भी देख या बदल सकते हैं।`,
          `Aapke baare mein ab tak yeh yaad hai:\n\n${summary}\n\nAap **Memory Notes** tab mein ise kabhi bhi edit kar sakte hain.`,
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
    return {
      replyText: l(
        "I don't have any saved memory notes about you yet. Share your name, preferences, or what you're working on and I'll remember them across chats!",
        'अभी आपके बारे में कोई मेमोरी नोट सहेजा हुआ नहीं है। अपना नाम, पसंद या प्रोजेक्ट बताइए — मैं आगे की हर चैट में याद रखूँगा!',
        'Abhi koi saved memory note nahi hai. Apna naam ya project batayein, main har chat mein yaad rakhunga!',
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const containsQuestion =
    userQuery.includes('?') ||
    /^(what|how|why|can|could|build|create|write|explain|tell me|show me)\b/i.test(
      qLower,
    ) ||
    /(?:क्या|कैसे|क्यों|कौन|कहाँ|कब|बताओ|समझाओ|बनाओ|लिखो)/.test(userQuery);

  if (extractedMemories.length > 0 && !containsQuestion && contextChunksUsed.length === 0) {
    const newName = extractedMemories.find((f) =>
      f.content.toLowerCase().startsWith("user's name is "),
    );
    const extractedName = newName?.content.replace(/^User's name is /i, '');
    const shortAck = extractedName
      ? l(
          `Nice to meet you, ${extractedName}! I've saved that in your memory notes. What would you like to work on today?`,
          `आपसे मिलकर बहुत अच्छा लगा, **${extractedName}**! मैंने आपका नाम अपनी मेमोरी में सहेज लिया है। बताइए, आज हम किस विषय या काम पर शुरुआत करें?`,
          `Aapse milkar bahut accha laga, **${extractedName}**! Maine aapka naam yaad rakh liya hai. Bataiye aaj kya kaam karein?`,
        )
      : l(
          `Got it—I've saved that (${extractedMemories[0].content.replace(/^User(?:'s)?\s*/i, 'your ')}) to your memory notes. How can I help you next?`,
          `बिल्कुल! मैंने यह जानकारी (**${extractedMemories[0].content}**) आपकी मेमोरी में सहेज ली है। अब बताइए मैं आपकी और क्या मदद करूँ?`,
          `Bilkul! Maine yeh note (**${extractedMemories[0].content}**) save kar liya hai. Aage kya help chahiye?`,
        );
    return {
      replyText: shortAck,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (
    input.fedProjectConfirmations &&
    input.fedProjectConfirmations.length > 0 &&
    (!input.preFetchedAudits || input.preFetchedAudits.length === 0)
  ) {
    const names = input.fedProjectConfirmations.map((p) => `**${p.domain}**`).join(' and ');
    const focusSummary = input.fedProjectConfirmations[0]?.recommendationChoices
      .map((c) => c.replace('_', '/').toUpperCase())
      .join(', ');
    return {
      replyText: `I've saved your fed project data for ${names}${focusSummary ? ` with recommendation priorities set to **${focusSummary}**` : ''}. Ask me to **"audit my websites"** whenever you want a fresh check against these specs!`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (input.preFetchedAudits && input.preFetchedAudits.length > 0) {
    const auditMarkdown = formatWebsiteAuditMarkdown(input.preFetchedAudits);
    const fedPrefix =
      input.fedProjectConfirmations && input.fedProjectConfirmations.length > 0
        ? `I've saved your updated project data for **${input.fedProjectConfirmations.map((p) => p.domain).join(' & ')}** and applied it right away.\n\n`
        : '';
    return {
      replyText: `${fedPrefix}${auditMarkdown}`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (
    !input.isAdmin &&
    (detectWebsiteAuditIntent(userQuery, input.projectProfiles ?? []).isAudit ||
      /\b(cosmso|cosmos|semicolon)\.punah\.pro\b/i.test(userQuery))
  ) {
    return {
      replyText: l(
        'Website project audits and private project data for `cosmso.punah.pro` and `semicolon.punah.pro` are restricted to the Admin workspace. Sign in with Administrator access to run live audits or feed project data.',
        '`cosmso.punah.pro` और `semicolon.punah.pro` के लाइव वेबसाइट ऑडिट केवल एडमिन वर्कस्पेस के लिए सुरक्षित हैं।',
        'Live project audits sirf Administrator workspace ke liye available hain.',
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (detectWebsiteIntent(userQuery) || (followUp && detectWebsiteIntent(previousTopic))) {
    const siteTitle = extractWebsiteTitleFromPrompt(userQuery);
    const html = buildOfflineSafeWebsiteHtml(siteTitle, userQuery);

    return {
      replyText: l(
        `I built a responsive, self-contained HTML5 webpage for **${siteTitle}** and opened it in the preview pane. Tell me any color, section, or feature updates you'd like!`,
        `मैंने **${siteTitle}** के लिए एक रिस्पॉन्सिव HTML5 वेबसाइट तैयार कर दी है और लाइव प्रीव्यू पैन में खोल दी है! आप चाहें तो रंग, सेक्शन या टेक्स्ट में बदलाव बता सकते हैं।`,
        `Maine **${siteTitle}** ke liye ek responsive HTML5 website bana di hai aur live preview pane mein khol di hai! Koi color ya section change chahiye toh batayein.`,
      ),
      verificationStatus: 'website_artifact',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      artifact: {
        id: `site-${Date.now()}`,
        title: siteTitle,
        html,
        createdAt: new Date().toISOString(),
      },
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const codeCheck = detectCodeRequest(effectiveRetrievalQuery);
  if (codeCheck.isCode) {
    const codeReply = buildCodeSnippetReply(
      effectiveRetrievalQuery,
      codeCheck.language,
      detectedLanguage,
    );
    if (codeReply) {
      return {
        replyText: codeReply,
        verificationStatus: 'verified_database',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
  }

  if (isIdentityOrCapabilitiesQuestion(userQuery)) {
    const capEntry = BUILTIN_CORPUS[0];
    return {
      replyText: l(
        `${capEntry.summary}\n\n${capEntry.details}`,
        `${capEntry.summaryHi}\n\n${capEntry.detailsHi}`,
        `${capEntry.summaryHi}\n\n${capEntry.detailsHi}`,
      ),
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (contextChunksUsed.length > 0) {
    const primaryChunk = contextChunksUsed[0];
    const secondaryChunk = contextChunksUsed[1];
    const wantsDetail = isDetailRequest(userQuery);

    const sourceIntro =
      primaryChunk.sourceType === 'project_profile'
        ? l(
            `From your fed project profile **${primaryChunk.title}**: `,
            `आपके प्रोजेक्ट प्रोफ़ाइल **${primaryChunk.title}** के आधार पर: `,
            `Aapke project profile **${primaryChunk.title}** ke hisaab se: `,
          )
        : l(
            `From your verified database entry on **${primaryChunk.title}**: `,
            `सत्यापित डेटाबेस रिकॉर्ड (**${primaryChunk.title}**) के अनुसार: `,
            `Verified database entry (**${primaryChunk.title}**) ke mutabik: `,
          );

    const followUpPrefix =
      followUp && previousTopic
        ? l(
            'Continuing from what we were discussing—',
            'हमारी पिछली चर्चा को आगे बढ़ाते हुए — ',
            'Pichhli baat ko aage badhate hue — ',
          )
        : '';

    const bodyText = wantsDetail
      ? secondaryChunk && secondaryChunk.sourceId !== primaryChunk.sourceId
        ? `${primaryChunk.text}\n\n${l('Related note from', 'संबंधित नोट', 'Related note')} **${secondaryChunk.title}**: ${secondaryChunk.text}`
        : primaryChunk.text
      : summarizeSentenceCount(primaryChunk.text, 3);

    return {
      replyText: `${followUpPrefix}${sourceIntro}${bodyText} ${l(
        'Would you like me to go into more detail on that?',
        'क्या आप चाहते हैं कि मैं इसे और विस्तार से समझाऊँ या इसका उदाहरण दूँ?',
        'Kya main is par aur detail ya example doon?',
      )}`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const corpusMatch = findBuiltinCorpusMatch(effectiveRetrievalQuery);
  if (corpusMatch) {
    const wantsDetail = isDetailRequest(userQuery);
    const useHindiCopy =
      (detectedLanguage.code === 'hi' || detectedLanguage.code === 'hi-Latn') &&
      Boolean(corpusMatch.summaryHi);
    const baseSummary = useHindiCopy ? corpusMatch.summaryHi! : corpusMatch.summary;
    const baseDetails = useHindiCopy
      ? corpusMatch.detailsHi || corpusMatch.details
      : corpusMatch.details;

    const intro =
      followUp && previousTopic
        ? l(
            `Building on **${corpusMatch.topic}**: `,
            `**${corpusMatch.topic}** को आगे बढ़ाते हुए: `,
            `**${corpusMatch.topic}** par aage baat karte hue: `,
          )
        : '';
    const answer = wantsDetail ? `${baseSummary} ${baseDetails}` : baseSummary;

    return {
      replyText: `${intro}${answer} ${l(
        'Would you like an example or more detail on any part of this?',
        'बताइए, क्या आप इसका कोड उदाहरण या कोई और पहलू समझना चाहेंगे?',
        'Batayein, kya aapko iska example ya aur detail chahiye?',
      )}`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (followUp && previousTopic) {
    const lastAssistant = [...input.history]
      .reverse()
      .find((m) => m.role === 'assistant');
    if (lastAssistant) {
      const topicSnippet = summarizeSentenceCount(previousTopic, 1).slice(0, 120);
      return {
        replyText: l(
          `Still on "${topicSnippet}"—could you share which specific part you'd like me to expand on, or whether you'd like code or steps for it?`,
          `"${topicSnippet}" के संदर्भ में बताइए कि आप किस हिस्से का विस्तार, कोड या स्टेप-बाय-स्टेप गाइड देखना चाहते हैं?`,
          `"${topicSnippet}" par batayein ki aapko kaunsa hissa detail mein samajhna hai — code ya steps?`,
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
  }

  const firstKnownName = knownUserName ? knownUserName.split(/\s+/)[0] : '';
  const namePrefix = firstKnownName ? `${firstKnownName}, ` : '';
  const memoryAckPrefix =
    extractedMemories.length > 0
      ? l(
          `I've saved that note for you. `,
          `मैंने आपकी यह जानकारी मेमोरी में सहेज ली है। `,
          `Maine yeh note save kar liya hai. `,
        )
      : '';

  const wordCount = userQuery.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 2 && !containsQuestion) {
    return {
      replyText: l(
        `${memoryAckPrefix}${namePrefix}tell me a little more about what you have in mind — whether it's coding, building a webpage, explaining a topic, or saving a note — and I'll jump right in.`,
        `${memoryAckPrefix}${namePrefix}थोड़ा विस्तार से बताइए आप क्या जानना, लिखवाना या बनाना चाहते हैं — मैं तुरंत मदद करने के लिए तैयार हूँ!`,
        `${memoryAckPrefix}${namePrefix}thoda detail mein batayein aapko kis cheez par help chahiye — coding, website ya koi sawaal?`,
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      usedFallback: true,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const isCasualConversation =
    /\b(friend|friends|dost|yaar|bhai|family|parivar|mood|happy|sad|tired|bored|story|joke|tea|chai|coffee|weather|day|life|advice|talk|chat)\b/i.test(
      userQuery,
    ) ||
    /(?:दोस्त|मित्र|यार|भाई|परिवार|कहानी|चुटकुला|जोक|मौसम|चाय|कॉफ़ी|सलाह|मूड|तबीयत|ज़िंदगी|बातचीत|बात करो|सुनाओ)/.test(
      userQuery,
    );

  if (isCasualConversation) {
    const mentionsFriend =
      /\b(friend|friends|dost|yaar|bhai)\b/i.test(userQuery) ||
      /(?:दोस्त|मित्र|यार|भाई)/.test(userQuery);
    const mentionsJokeOrStory =
      /\b(story|joke)\b/i.test(userQuery) ||
      /(?:कहानी|चुटकुला|जोक|मज़ेदार)/.test(userQuery);

    if (mentionsFriend || mentionsJokeOrStory) {
      return {
        replyText: l(
          `${memoryAckPrefix}${namePrefix}sounds great! Let's jump into a fun chat—what's your friend like, or what happened the last time you two hung out?`,
          `${memoryAckPrefix}${namePrefix}बिल्कुल! मज़ा आएगा — बताइए आपके दोस्त का क्या नाम है और आप दोनों की सबसे मज़ेदार आदत या किस्सा क्या है? मैं भी मज़ेदार बातचीत में शामिल होने के लिए तैयार हूँ!`,
          `${memoryAckPrefix}${namePrefix}bilkul! Mazaa aayega — batayein aapke dost ka naam kya hai aur aap dono ka sabse funny kissa kya hai? Chaliye shuru karte hain!`,
        ),
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        detectedLanguage,
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }

    return {
      replyText: l(
        `${memoryAckPrefix}${namePrefix}I'd love to chat about that! How is your day going so far, and what's on your mind right now?`,
        `${memoryAckPrefix}${namePrefix}बिल्कुल! मुझे आपसे बात करके बहुत अच्छा लग रहा है। बताइए, आज आपका दिन कैसा जा रहा है और अभी किस विषय पर गपशप करें?`,
        `${memoryAckPrefix}${namePrefix}bilkul! Aapse baat karke bahut accha lag raha hai. Batayein aaj din kaisa ja raha hai aur kis topic par baat karein?`,
      ),
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      detectedLanguage,
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const topicPreview = userQuery.replace(/\s+/g, ' ').slice(0, 90);
  return {
    replyText: l(
      `${memoryAckPrefix}${namePrefix}here is how we can approach **"${topicPreview}"**:\n\n- **Goal & Key Question:** Tell me the exact outcome or stack you prefer so I can tailor the answer.\n- **Hands-on Next Step:** Ask me to write multi-line code, design a responsive website, or look up verified references anytime.\n\nShare any extra detail and we'll dive straight in!`,
      `${memoryAckPrefix}${namePrefix}**"${topicPreview}"** पर मैं आपकी तुरंत मदद कर सकता हूँ। बताइए आप इनमें से क्या चाहते हैं:\n\n- **स्पष्ट व्याख्या:** आसान हिंदी में चरण-दर-चरण समझना\n- **कोड या वेबसाइट:** Python, JavaScript, React या HTML5 में पूरा कोड लिखवाना\n- **मेमोरी या डेटा:** किसी प्रोजेक्ट या नोट को सहेजना\n\nअपनी ज़रूरत थोड़ा और स्पष्ट लिखिए, मैं तुरंत सटीक जवाब दूँगा!`,
      `${memoryAckPrefix}${namePrefix}**"${topicPreview}"** par main aapki turant help kar sakta hoon! Batayein aapko step-by-step explanation chahiye, multi-line code, ya ek responsive website?`,
    ),
    verificationStatus: 'conversational',
    modelUsed: 'kestrel-native-engine-v2',
    detectedLanguage,
    usedFallback: true,
    messagesSent,
    memoryNotesUsed,
    contextChunksUsed,
    extractedMemories,
    updatedOwnerMemories,
  };
}
