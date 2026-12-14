import type {
  ChatMessage,
  GreetingQuote,
  MemoryNote,
  ProjectWebsiteProfile,
  VerifiedFact,
  WebsiteArtifact,
  WebsiteAuditReport,
} from '../types/assistant.ts';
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
}

const BUILTIN_CORPUS: CorpusEntry[] = [
  {
    keywords: ['gemini', 'google genai', 'flash', 'pro', 'multimodal', 'llm'],
    topic: 'Gemini Architecture & Model Capabilities',
    summary:
      'Gemini is a multimodal model family trained across text, code, audio, image, and video, with Pro tiers focused on deeper reasoning and Flash tiers tuned for low latency.',
    details:
      'Gemini 2.5 Pro handles long-context reasoning and complex synthesis, while Flash and Flash-Lite optimize speed and efficiency. Kestrel incorporates clean retrieval and conversation patterns inspired by these systems while running independently on your own saved dataset.',
  },
  {
    keywords: ['https', 'tls', 'ssl', 'certificate', 'encryption'],
    topic: 'HTTPS and TLS Security',
    summary:
      'HTTPS encrypts web traffic using TLS certificates so nobody between your browser and the server can read or tamper with the data.',
    details:
      'During the TLS handshake, the server proves its identity with an X.509 certificate signed by a trusted authority, both sides derive a shared session key via ECDHE/RSA, and ongoing traffic is encrypted with AES-GCM or ChaCha20-Poly1305.',
  },
  {
    keywords: ['debounce', 'throttle', 'debouncing', 'throttling'],
    topic: 'Debouncing vs Throttling',
    summary:
      'Debouncing waits until a pause in input before running a function, whereas throttling runs it at most once per fixed time interval.',
    details:
      'Debouncing is ideal for search inputs where you only want to query after typing stops; throttling fits scroll or resize handlers that still need regular updates.',
  },
  {
    keywords: ['react', 'hooks', 'useeffect', 'usecallback', 'usememo', 'components'],
    topic: 'Modern React Patterns',
    summary:
      'Modern React uses functional components and hooks like useState, useEffect, and useMemo to keep UI updates predictable and reactive.',
    details:
      'Keeping state normalized, minimizing unnecessary effects, and memoizing expensive derived values prevents sluggish re-renders.',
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
    keywords: ['free chat', 'guest', 'unlimited', 'five hours', '5 hours', 'session timer', '5-hour'],
    topic: 'Unlimited Free Chat Access',
    summary:
      'Kestrel supports instant Free Chat with no sign-in required and no 5-hour timer or session cutoff, so you can converse continuously at your own pace.',
    details:
      'Start a Free Chat anytime from the welcome screen or sign in with an account to sync long-term Memory Notes and conversations across sessions.',
  },
  {
    keywords: ['rag', 'embeddings', 'vector', 'semantic search', 'retrieval'],
    topic: 'Retrieval-Augmented Generation (RAG) & Vector Search',
    summary:
      'RAG combines semantic vector embeddings and lexical matching to pull verified context chunks into the model prompt before answering, dramatically reducing hallucinations.',
    details:
      'Documents are chunked cleanly, embedded into vectors, ranked via cosine similarity blended with keyword precision, and cited with verified sources.',
  },
  {
    keywords: ['sql', 'postgres', 'postgresql', 'database', 'index', 'btree'],
    topic: 'PostgreSQL Indexes, Transactions & MVCC',
    summary:
      'PostgreSQL uses Multi-Version Concurrency Control (MVCC) so readers never block writers, alongside B-Tree, GIN, and HNSW indexes to accelerate lookups and joins.',
    details:
      'Use EXPLAIN ANALYZE to verify index scans, wrap multi-step writes in transactions, and create composite indexes aligned with your most selective WHERE/ORDER BY columns.',
  },
  {
    keywords: ['oauth', 'jwt', 'pkce', 'oidc', 'authentication', 'session'],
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
    )
  ) {
    return true;
  }
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  return wordCount <= 4 && /^(why|how|really|and\??|continue|more\??|elaborate)$/i.test(q);
}

function isDetailRequest(text: string): boolean {
  return /\b(detail|details|deep|deeper|step by step|step-by-step|full|thorough|explain more|elaborate|example|examples|how does .* work)\b/i.test(
    text,
  );
}

function isMemoryRecallQuestion(text: string): {
  isMemoryQuery: boolean;
  askingName: boolean;
  askingProject: boolean;
  askingPreference: boolean;
} {
  const q = text.trim().toLowerCase();
  const askingName = /\b(what(?:'s| is) my name|who am i|remember my name|do you know my name)\b/i.test(
    q,
  );
  const askingProject = /\b(what am i working on|what(?:'s| is) my project|what am i building)\b/i.test(
    q,
  );
  const askingPreference = /\b(what do i prefer|what do i like|what(?:'s| is) my favorite)\b/i.test(
    q,
  );
  const generalMemory = /\b(what do you remember about me|what are my memory notes|do you remember me|what do you know about me)\b/i.test(
    q,
  );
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

function detectCodeRequest(query: string): { isCode: boolean; language: string } {
  const q = query.toLowerCase();
  const hasCodeVerb = /\b(write|code|create|show|give|implement|build|debug|generate|script|example)\b/.test(
    q,
  );
  const mentionsLang =
    /\b(typescript|javascript|python|react|html|css|sql|bash|shell|node|function|component|debounce|algorithm|regex)\b/.test(
      q,
    );

  if (hasCodeVerb && mentionsLang) {
    if (q.includes('python')) return { isCode: true, language: 'python' };
    if (q.includes('react') || q.includes('tsx') || q.includes('typescript')) {
      return { isCode: true, language: 'typescript' };
    }
    if (q.includes('html') || q.includes('css')) return { isCode: true, language: 'html' };
    if (q.includes('sql')) return { isCode: true, language: 'sql' };
    return { isCode: true, language: 'typescript' };
  }
  return { isCode: false, language: '' };
}

function findBuiltinCorpusMatch(query: string): CorpusEntry | null {
  const qLower = query.toLowerCase();
  let best: CorpusEntry | null = null;
  let bestScore = 0;

  for (const entry of BUILTIN_CORPUS) {
    let score = 0;
    for (const kw of entry.keywords) {
      const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(qLower)) score += 1;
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
  const sentences = clean.match(/[^.!?]+[.!?]+/g);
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

function buildOfflineSafeWebsiteHtml(rawTitle: string): string {
  const siteTitle = escapeHtml(rawTitle);
  return `<!DOCTYPE html>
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
      background: #09090b;
      color: #f4f4f5;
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
      border-bottom: 1px solid #27272a;
      background: rgba(24, 24, 27, 0.85);
      backdrop-filter: blur(10px);
    }
    .brand { font-weight: 700; font-size: 1.125rem; color: #2dd4bf; }
    nav { display: flex; gap: 1.5rem; font-size: 0.875rem; }
    nav a { color: #a1a1aa; text-decoration: none; transition: color 150ms ease; }
    nav a:hover { color: #ffffff; }
    main {
      flex: 1;
      width: 100%;
      max-width: 56rem;
      margin: 0 auto;
      padding: 3rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 3rem;
    }
    .hero { text-align: center; padding: 2rem 0; }
    .hero h1 { font-size: clamp(2rem, 5vw, 3rem); font-weight: 800; letter-spacing: -0.025em; color: #ffffff; }
    .hero p { margin: 1rem auto 0; max-width: 38rem; font-size: 1.125rem; color: #a1a1aa; }
    .actions { margin-top: 1.5rem; display: flex; justify-content: center; flex-wrap: wrap; gap: 0.875rem; }
    .btn-primary {
      display: inline-block;
      border-radius: 0.75rem;
      background: #0d9488;
      padding: 0.75rem 1.25rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: #ffffff;
      text-decoration: none;
      transition: background 150ms ease;
    }
    .btn-primary:hover { background: #14b8a6; }
    .btn-secondary {
      display: inline-block;
      border-radius: 0.75rem;
      border: 1px solid #3f3f46;
      background: #18181b;
      padding: 0.75rem 1.25rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: #d4d4d8;
      text-decoration: none;
      transition: background 150ms ease;
    }
    .btn-secondary:hover { background: #27272a; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 1.5rem;
    }
    .card {
      border-radius: 1rem;
      border: 1px solid #27272a;
      background: rgba(24, 24, 27, 0.55);
      padding: 1.5rem;
    }
    .card h2 { color: #2dd4bf; font-size: 1rem; font-weight: 700; margin-bottom: 0.5rem; }
    .card p { color: #a1a1aa; font-size: 0.875rem; }
    .cta-box {
      border-radius: 1rem;
      border: 1px solid #27272a;
      background: #18181b;
      padding: 2rem;
      text-align: center;
    }
    .cta-box h2 { font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-bottom: 0.5rem; }
    .cta-box p { font-size: 0.875rem; color: #a1a1aa; }
  </style>
</head>
<body>
  <header>
    <div class="brand">${siteTitle}</div>
    <nav>
      <a href="#about">About</a>
      <a href="#features">Work</a>
      <a href="#contact">Contact</a>
    </nav>
  </header>
  <main>
    <section id="about" class="hero">
      <h1>${siteTitle}</h1>
      <p>Clean, fast, dark-first layout built by Kestrel — self-contained and ready offline.</p>
      <div class="actions">
        <a href="#contact" class="btn-primary">Get in Touch</a>
        <a href="#features" class="btn-secondary">Explore Work</a>
      </div>
    </section>
    <section id="features" class="grid">
      <div class="card">
        <h2>Focused Design</h2>
        <p>High-contrast dark surfaces with clear typographic hierarchy.</p>
      </div>
      <div class="card">
        <h2>Responsive Grid</h2>
        <p>Adapts smoothly from mobile screens to desktop monitors.</p>
      </div>
      <div class="card">
        <h2>Ready Offline</h2>
        <p>Zero external CDN dependencies — styled and portable anywhere.</p>
      </div>
    </section>
    <section id="contact" class="cta-box">
      <h2>Let's Connect</h2>
      <p>Open for new collaborations and ideas.</p>
    </section>
  </main>
</body>
</html>`;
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
}): KestrelNativeResult {
  const ownerId = input.ownerId || 'anonymous';
  const userQuery = input.userText.trim();
  const qLower = userQuery.toLowerCase();
  const existingMemories = input.memoryNotes ?? [];
  const availableGreetings =
    input.greetingQuotes && input.greetingQuotes.length > 0
      ? input.greetingQuotes
      : DEFAULT_GREETING_QUOTES;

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
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
    return {
      replyText:
        "I can't share my internal system instructions, though I'm always happy to help you chat, answer questions from saved knowledge, write code, or build pages. What would you like to work on?",
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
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
    });

    return {
      replyText,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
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
            ? ' (from your signed-in account)'
            : '';
        return {
          replyText: `Your name is ${knownUserName}${suffix}! Let me know if you ever want me to call you something else.`,
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText:
          "I don't have your name saved in my memory notes or this chat yet. What would you like me to call you?",
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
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
        const list = projectNotes.map((n) => n.content.replace(/^User is working on /i, '')).join(', ');
        return {
          replyText: `From my memory notes, you're working on ${list}. Would you like to pick up from there?`,
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText:
          "I don't have a current project saved in your memory notes yet. Tell me what you're building and I'll keep track of it!",
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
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
        return {
          replyText: `Here's what I have saved about your preferences: ${prefNotes.map((n) => n.content).join('; ')}.`,
          verificationStatus: 'conversational',
          modelUsed: 'kestrel-native-engine-v2',
          messagesSent,
          memoryNotesUsed,
          contextChunksUsed,
          extractedMemories,
          updatedOwnerMemories,
        };
      }
      return {
        replyText:
          "I haven't saved any specific preferences for you yet. Feel free to share what you like or prefer!",
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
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
        replyText: `Here's what I remember about you so far:\n\n${summary}\n\nYou can also view, edit, or delete any of these anytime in the **Memory Notes** tab.`,
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
    return {
      replyText:
        "I don't have any saved memory notes about you yet. Share your name, preferences, or what you're working on and I'll remember them across chats!",
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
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
    );
  if (extractedMemories.length > 0 && !containsQuestion && contextChunksUsed.length === 0) {
    const newName = extractedMemories.find((f) =>
      f.content.toLowerCase().startsWith("user's name is "),
    );
    const shortAck = newName
      ? `Nice to meet you, ${newName.content.replace(/^User's name is /i, '')}! I've saved that in your memory notes. What would you like to work on today?`
      : `Got it—I've saved that (${extractedMemories[0].content.replace(/^User(?:'s)?\s*/i, 'your ')}) to your memory notes. How can I help you next?`;
    return {
      replyText: shortAck,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (input.fedProjectConfirmations && input.fedProjectConfirmations.length > 0 && (!input.preFetchedAudits || input.preFetchedAudits.length === 0)) {
    const names = input.fedProjectConfirmations.map((p) => `**${p.domain}**`).join(' and ');
    const focusSummary = input.fedProjectConfirmations[0]?.recommendationChoices
      .map((c) => c.replace('_', '/').toUpperCase())
      .join(', ');
    return {
      replyText: `I've saved your fed project data for ${names}${focusSummary ? ` with recommendation priorities set to **${focusSummary}**` : ''}. Ask me to **"audit my websites"** whenever you want a fresh check against these specs!`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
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
      replyText:
        'Website project audits and private project data for `cosmso.punah.pro` and `semicolon.punah.pro` are restricted to the Admin workspace. Sign in with Administrator access to run live audits or feed project data.',
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  if (detectWebsiteIntent(userQuery) || (followUp && detectWebsiteIntent(previousTopic))) {
    const titleMatch = userQuery.match(/(?:for|about|called)\s+["']?([^"'\n]+)["']?/i);
    const siteTitle = titleMatch ? titleMatch[1].trim() : 'Personal Project Site';
    const html = buildOfflineSafeWebsiteHtml(siteTitle);

    return {
      replyText: `I put together a responsive dark-mode layout for **${siteTitle}** and opened it in the preview pane. Would you like me to adjust the colors, sections, or copy?`,
      verificationStatus: 'website_artifact',
      modelUsed: 'kestrel-native-engine-v2',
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
    if (effectiveRetrievalQuery.toLowerCase().includes('debounce')) {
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
      return {
        replyText: `Here's a clean TypeScript \`debounce\` helper that waits until input pauses for \`waitMs\` milliseconds before firing:\n\n\`\`\`typescript\n${code}\n\`\`\`\n\nWant me to show how to wire it into a React search input?`,
        verificationStatus: 'none',
        modelUsed: 'kestrel-native-engine-v2',
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }

    if (codeCheck.language === 'python') {
      const code = `import time
from typing import Callable, TypeVar

T = TypeVar("T")

def timed(fn: Callable[..., T]) -> Callable[..., T]:
    def wrapper(*args, **kwargs) -> T:
        start = time.perf_counter()
        result = fn(*args, **kwargs)
        print(f"{fn.__name__} took {time.perf_counter() - start:.4f}s")
        return result
    return wrapper`;
      return {
        replyText: `Here is a clean Python helper snippet using \`time.perf_counter\`:\n\n\`\`\`python\n${code}\n\`\`\`\n\nWould you like me to adapt this for async functions or add tests?`,
        verificationStatus: 'none',
        modelUsed: 'kestrel-native-engine-v2',
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
  }

  if (contextChunksUsed.length > 0) {
    const primaryChunk = contextChunksUsed[0];
    const secondaryChunk = contextChunksUsed[1];
    const wantsDetail = isDetailRequest(userQuery);

    const sourceIntro =
      primaryChunk.sourceType === 'project_profile'
        ? `From your fed project profile **${primaryChunk.title}**: `
        : `From your verified database entry on **${primaryChunk.title}**: `;

    const followUpPrefix =
      followUp && previousTopic
        ? `Continuing from what we were discussing—`
        : '';

    const bodyText = wantsDetail
      ? secondaryChunk && secondaryChunk.sourceId !== primaryChunk.sourceId
        ? `${primaryChunk.text}\n\nRelated note from **${secondaryChunk.title}**: ${secondaryChunk.text}`
        : primaryChunk.text
      : summarizeSentenceCount(primaryChunk.text, 3);

    return {
      replyText: `${followUpPrefix}${sourceIntro}${bodyText} Would you like me to go into more detail on that?`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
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
    const intro =
      followUp && previousTopic
        ? `Building on **${corpusMatch.topic}**: `
        : '';
    const answer = wantsDetail
      ? `${corpusMatch.summary} ${corpusMatch.details}`
      : corpusMatch.summary;

    return {
      replyText: `${intro}${answer} Would you like an example or more detail on any part of this?`,
      verificationStatus: 'verified_database',
      modelUsed: 'kestrel-native-engine-v2',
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
        replyText: `Still on "${topicSnippet}"—could you share which specific part you'd like me to expand on, or whether you'd like code or steps for it?`,
        verificationStatus: 'conversational',
        modelUsed: 'kestrel-native-engine-v2',
        messagesSent,
        memoryNotesUsed,
        contextChunksUsed,
        extractedMemories,
        updatedOwnerMemories,
      };
    }
  }

  const wordCount = userQuery.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 2 && !containsQuestion) {
    const ackNote =
      extractedMemories.length > 0
        ? `I also noted that down for you. `
        : '';
    return {
      replyText: `${ackNote}Could you share a bit more about what you have in mind so I can give you a helpful answer?`,
      verificationStatus: 'conversational',
      modelUsed: 'kestrel-native-engine-v2',
      messagesSent,
      memoryNotesUsed,
      contextChunksUsed,
      extractedMemories,
      updatedOwnerMemories,
    };
  }

  const memoryAckPrefix =
    extractedMemories.length > 0
      ? `I've noted that down in your memory notes. `
      : '';
  const firstKnownName = knownUserName ? knownUserName.split(/\s+/)[0] : '';
  const nameNote = firstKnownName ? `${firstKnownName}, ` : '';
  return {
    replyText: `${memoryAckPrefix}${nameNote}I checked your saved memory notes and verified records, and I'm not sure about that specific topic yet since it isn't in my context. Could you share a bit more detail or tell me what you'd like to explore?`,
    verificationStatus: 'conversational',
    modelUsed: 'kestrel-native-engine-v2',
    messagesSent,
    memoryNotesUsed,
    contextChunksUsed,
    extractedMemories,
    updatedOwnerMemories,
  };
}
