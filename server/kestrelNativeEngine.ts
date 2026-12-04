import type {
  ChatMessage,
  GreetingQuote,
  MemoryNote,
  ProjectWebsiteProfile,
  VerifiedFact,
  WebsiteArtifact,
  WebsiteAuditReport,
} from '../src/types/assistant.ts';
import {
  DEFAULT_GREETING_QUOTES,
  matchCasualGreeting,
  renderCasualGreetingReply,
  sanitizeAccountDisplayName,
} from '../src/utils/greetingsCatalog.ts';
import { detectWebsiteIntent } from '../src/utils/knowledgeEngine.ts';
import {
  formatContextBlock,
  retrieveContextChunks,
  type KnowledgeChunk,
} from './contextRetrieval.ts';
import {
  extractLastingFactsFromMessage,
  extractRememberedUserName,
  formatMemoryNotesBlock,
  mergeExtractedMemories,
  selectMemoryNotesForTurn,
  type ExtractedFactCandidate,
} from './memoryManager.ts';
import {
  buildConversationMessagesArray,
  loadSystemPrompt,
  type PromptMessage,
} from './systemPrompt.ts';
import {
  detectWebsiteAuditIntent,
  formatWebsiteAuditMarkdown,
} from './websiteAuditor.ts';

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
    keywords: ['five hours', '5 hours', 'reset', 'session timer', '5-hour'],
    topic: '5-Hour Session Reset Cycle',
    summary:
      'Every user session in Kestrel has an automatic 5-hour cycle shown in the header so conversation activity refreshes cleanly while your saved memory notes and dataset stay intact.',
    details:
      'When the 5-hour timer resets, your active chat turns over without wiping your long-term Memory Notes or training documents.',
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
}): KestrelNativeResult {
  const ownerId = input.ownerId || 'anonymous';
  const userQuery = input.userText.trim();
  const qLower = userQuery.toLowerCase();
  const existingMemories = input.memoryNotes ?? [];
  const availableGreetings =
    input.greetingQuotes && input.greetingQuotes.length > 0
      ? input.greetingQuotes
      : DEFAULT_GREETING_QUOTES;

  // Extract any new lasting facts from this message and merge with user's memory notes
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

  // Select top memory notes & retrieve matching dataset CONTEXT chunks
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
  const systemPrompt = loadSystemPrompt();

  // Build exact ChatGPT/Claude-style messages array with system prompt first + trimmed history (10-20 msgs)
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

  // 1. Prompt confidentiality check
  if (isAskingSystemInstructions(userQuery)) {
    if (input.isAdmin) {
      return {
        replyText:
          'You are the owner, so I can share that my system instructions live in `data/system-prompt.txt`. They tell me to respond warmly without echoing, use our conversation history, inject your saved `MEMORY NOTES`, rely on retrieved `CONTEXT` first, and always ask for confirmation before risky actions.',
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

  // 2. Casual greeting & "how are you" quote handling (personalized with user's name)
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

  // 3. Memory recall questions ("what is my name?", "what do you remember about me?")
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

  // 4. Acknowledge newly shared lasting facts (when the user didn't also ask a separate question)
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

  // 4.5 Fed Project Data Confirmations & Live Website Audits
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

  // 5. Website Builder Intent
  if (detectWebsiteIntent(userQuery) || (followUp && detectWebsiteIntent(previousTopic))) {
    const titleMatch = userQuery.match(/(?:for|about|called)\s+["']?([^"'\n]+)["']?/i);
    const siteTitle = titleMatch ? titleMatch[1].trim() : 'Personal Project Site';

    const html = `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${siteTitle}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-zinc-950 text-zinc-100 min-h-screen flex flex-col antialiased font-sans">
  <header class="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-10 px-6 py-4 flex items-center justify-between">
    <div class="font-bold text-teal-400 text-lg">${siteTitle}</div>
    <nav class="flex items-center gap-6 text-sm text-zinc-400">
      <a href="#about" class="hover:text-white transition-colors">About</a>
      <a href="#features" class="hover:text-white transition-colors">Work</a>
      <a href="#contact" class="hover:text-white transition-colors">Contact</a>
    </nav>
  </header>
  <main class="flex-1 max-w-4xl mx-auto px-6 py-12 w-full space-y-12">
    <section class="text-center space-y-4 py-8">
      <h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">${siteTitle}</h1>
      <p class="text-lg text-zinc-400 max-w-2xl mx-auto">Clean, fast, dark-first layout built by Kestrel.</p>
      <div class="pt-4 flex justify-center gap-4">
        <a href="#contact" class="rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-500 transition-colors">Get in Touch</a>
        <a href="#features" class="rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-300 hover:bg-zinc-800 transition-colors">Explore Work</a>
      </div>
    </section>
    <section id="features" class="grid sm:grid-cols-3 gap-6">
      <div class="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-2">
        <h2 class="text-teal-400 font-bold text-base">Focused Design</h2>
        <p class="text-sm text-zinc-400">High-contrast dark surfaces with clear typographic hierarchy.</p>
      </div>
      <div class="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-2">
        <h2 class="text-teal-400 font-bold text-base">Responsive Grid</h2>
        <p class="text-sm text-zinc-400">Adapts smoothly from mobile screens to desktop monitors.</p>
      </div>
      <div class="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-2">
        <h2 class="text-teal-400 font-bold text-base">Ready to Customize</h2>
        <p class="text-sm text-zinc-400">Self-contained HTML &amp; Tailwind CSS you can tweak right away.</p>
      </div>
    </section>
    <section id="contact" class="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center space-y-3">
      <h2 class="text-2xl font-bold text-white">Let's Connect</h2>
      <p class="text-sm text-zinc-400">Open for new collaborations and ideas.</p>
    </section>
  </main>
</body>
</html>`;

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

  // 6. Code Request (including follow-up examples on previous topic)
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

  // 8. Retrieved Custom Database CONTEXT (Training Docs + Verified Facts)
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

  // 9. Built-in Technical Corpus (with conversation follow-up awareness)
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

  // 10. Conversational follow-up when previous turn exists (stay on topic!)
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

  // 11. Very short / unclear messages -> ask a brief clarifying question (never echo)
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

  // 12. Honest response when not in CONTEXT and unsure (no invented facts, no robotic template)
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
