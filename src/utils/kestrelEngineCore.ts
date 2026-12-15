import type {
  ChatMessage,
  GreetingQuote,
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
    ],
    topic: 'Kestrel AI Capabilities & Core Benefits',
    summary:
      'Kestrel runs on its own verified knowledge database, autonomous coding engine, interactive Website Builder, and persistent per-user Memory Notes — with unlimited Free Chat (no sign-in or 5-hour cutoff) and zero reliance on external uptime.',
    details:
      'Key benefits include: (1) Trained Verified Database backed by Wikipedia, Google Search grounding, and Admin curation; (2) Multi-Language Coding in TypeScript, JavaScript, Python, SQL, React, and HTML/CSS with real multi-line formatting; (3) Instant Website Builder that creates self-contained HTML5/CSS/JS pages with live preview; (4) Private Account Memory Notes + Admin Website Audits for cosmso.punah.pro and semicolon.punah.pro; and (5) Full offline-ready PWA mode.',
  },
  {
    keywords: ['gemini', 'google genai', 'flash', 'pro', 'multimodal', 'llm'],
    topic: 'Gemini Architecture & Model Capabilities',
    summary:
      'Gemini is a multimodal model family trained across text, code, audio, image, and video, with Pro tiers focused on deeper reasoning and Flash tiers tuned for low latency.',
    details:
      'Gemini handles long-context reasoning and complex synthesis, while Kestrel automatically pairs your local verified dataset, RAG chunks, and native autonomous engine so answers remain available even under external demand spikes.',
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
      'Start a Free Chat anytime from the front landing screen or sign in with an account to sync long-term Memory Notes and conversations across sessions.',
  },
  {
    keywords: ['rag', 'embeddings', 'vector', 'semantic search', 'retrieval'],
    topic: 'Retrieval-Augmented Generation (RAG) & Vector Search',
    summary:
      'RAG combines semantic vector embeddings and lexical matching to pull verified context chunks into the answer pipeline before responding, dramatically reducing hallucinations.',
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
  {
    keywords: ['api', 'rest', 'endpoint', 'fetch', 'http', 'json', 'backend'],
    topic: 'REST API Design & Reliable JSON Fetch',
    summary:
      'Clean REST APIs use predictable resource nouns, HTTP status codes (200/201/400/401/404/500), strict input validation, and structured JSON error payloads.',
    details:
      'Always validate Content-Type before parsing JSON on the client, apply timeouts with AbortController, and return consistent JSON errors from Express middleware so HTML error pages never leak to callers.',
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
    keywords: ['algorithm', 'quicksort', 'binary search', 'sorting', 'complexity', 'big o'],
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

export function detectCodeRequest(query: string): { isCode: boolean; language: string } {
  const q = query.toLowerCase();
  const hasCodeVerb =
    /\b(write|code|create|show|give|implement|build|debug|generate|script|example|make|solve|program)\b/.test(
      q,
    );
  const mentionsLang =
    /\b(typescript|javascript|python|react|html|css|sql|bash|shell|node|express|function|component|debounce|algorithm|quicksort|sort|binary search|fetch|api|endpoint|regex|hook)\b/.test(
      q,
    );

  if (
    (hasCodeVerb && mentionsLang) ||
    /\b(in python|in typescript|in javascript|in react|in sql|code for|snippet for)\b/.test(q)
  ) {
    if (/\bpython\b/.test(q)) return { isCode: true, language: 'python' };
    if (/\b(react|tsx|jsx)\b/.test(q)) return { isCode: true, language: 'tsx' };
    if (/\b(html|css)\b/.test(q)) return { isCode: true, language: 'html' };
    if (/\b(sql|postgres|postgresql)\b/.test(q)) return { isCode: true, language: 'sql' };
    if (/\bjavascript\b/.test(q)) return { isCode: true, language: 'javascript' };
    return { isCode: true, language: 'typescript' };
  }
  return { isCode: false, language: '' };
}

function buildCodeSnippetReply(query: string, language: string): string | null {
  const q = query.toLowerCase();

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
    return `Here is a clean TypeScript \`debounce\` utility that waits until input pauses for \`waitMs\` milliseconds before firing:\n\n\`\`\`typescript\n${code}\n\`\`\`\n\nWant me to wire this into a React search bar or add leading-edge execution?`;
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
      return `Here is a clean Python \`quicksort\` implementation:\n\n\`\`\`python\n${code}\n\`\`\`\n\nAverage time complexity is **O(n log n)**; let me know if you prefer an in-place Lomuto partition version.`;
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
    return `Here is a generic TypeScript \`quicksort\` implementation:\n\n\`\`\`typescript\n${code}\n\`\`\`\n\nIt runs in **O(n log n)** average time and accepts a custom comparator.`;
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
      return `Here is an iterative **O(log n)** binary search in Python:\n\n\`\`\`python\n${code}\n\`\`\``;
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
    return `Here is an **O(log n)** binary search function in TypeScript:\n\n\`\`\`typescript\n${code}\n\`\`\``;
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
      return `Here is a safe Python JSON fetcher that verifies \`Content-Type\` before parsing:\n\n\`\`\`python\n${code}\n\`\`\``;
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
    return `Here is a resilient TypeScript JSON \`fetch\` helper with timeout handling and \`Content-Type\` validation:\n\n\`\`\`typescript\n${code}\n\`\`\`\n\nWant an Express server endpoint to pair with it?`;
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
    return `Here is a clean, typed React component using \`useState\`:\n\n\`\`\`tsx\n${code}\n\`\`\`\n\nTell me the exact props or layout you want and I will tailor it further.`;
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
    return `Here is a clean PostgreSQL schema, composite index, and parameterized lookup query:\n\n\`\`\`sql\n${code}\n\`\`\``;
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
    return `Here is a clean Python helper decorator using \`time.perf_counter\`:\n\n\`\`\`python\n${code}\n\`\`\`\n\nSpecify the exact function, class, or algorithm you need in Python and I will write it directly.`;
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
    return `Here is a clean responsive HTML & CSS Grid component:\n\n\`\`\`html\n${code}\n\`\`\`\n\nWant me to turn this into a full interactive webpage preview?`;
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
  return `Here is a structured ${language === 'javascript' ? 'JavaScript' : 'TypeScript'} retry helper pattern:\n\n\`\`\`${language === 'javascript' ? 'javascript' : 'typescript'}\n${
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
  }\n\`\`\`\n\nTell me the exact inputs and output shape you want and I can adapt this right away.`;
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

export function extractWebsiteTitleFromPrompt(prompt: string): string {
  const titleMatch = prompt.match(/(?:for|about|called|named)\s+["']?([^"'\n.,!?]{2,64})["']?/i);
  if (titleMatch?.[1]) {
    return titleMatch[1].trim().slice(0, 64);
  }
  const clean = prompt
    .replace(/\b(create|build|make|design|generate|code|write|craft|responsive|modern|dark|light|website|web page|webpage|landing page|homepage|site|a|an|the|for|me)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length >= 3) {
    return clean.slice(0, 48).replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return 'Kestrel Studio Site';
}

export function buildOfflineSafeWebsiteHtml(rawTitle: string, fullPrompt = ''): string {
  const q = `${rawTitle} ${fullPrompt}`.toLowerCase();
  const isLight = /\b(light mode|light theme|white background|bright|minimalist light)\b/.test(q);
  const isFood = /\b(coffee|cafe|bakery|restaurant|bistro|kitchen|tea|dining|menu)\b/.test(q);
  const isStore = /\b(store|shop|brand|product|merch|ecommerce|fashion|boutique)\b/.test(q);
  const isPortfolio = /\b(portfolio|designer|developer|photographer|freelance|agency|studio|resume)\b/.test(q);

  const siteTitle = escapeHtml(rawTitle);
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
    const siteTitle = extractWebsiteTitleFromPrompt(userQuery);
    const html = buildOfflineSafeWebsiteHtml(siteTitle, userQuery);

    return {
      replyText: `I built a responsive, self-contained HTML5 webpage for **${siteTitle}** and opened it in the preview pane. Tell me any color, section, or feature updates you'd like!`,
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
    const codeReply = buildCodeSnippetReply(effectiveRetrievalQuery, codeCheck.language);
    if (codeReply) {
      return {
        replyText: codeReply,
        verificationStatus: 'verified_database',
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
