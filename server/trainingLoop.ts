import crypto from 'node:crypto';
import type {
  TrainingLogEntry,
  TrainingLoopState,
  VerifiedFact,
} from '../src/types/assistant.ts';
import {
  extractReadableError,
  isDailyQuotaError,
  isQuotaError,
} from '../src/utils/modelRouter.ts';
import type { VerifiedResearchResult } from './gemini.ts';
import { ingestKnowledgeDocument } from './knowledgeIngestion.ts';
import {
  MAX_KNOWLEDGE_FOUNDATION_PACK,
  toVerifiedFactsFromMaxPack,
} from './maxKnowledgePack.ts';
import { fetchLiveConfirmedNews, fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import {
  listAuthorizedKnowledgeChunks,
  listKnowledgeDocuments,
  updateKnowledgeChunkEmbedding,
} from './sqliteDb.ts';
import {
  appendTrainingLog,
  findVerifiedFactByTopic,
  getTrainingState,
  listAllVerifiedFacts,
  updateTrainingState,
  upsertVerifiedFact,
} from './store.ts';
import { initContinuousTrainingEngineOnBoot } from './training/continuousEngine.ts';

export { getTrainingState };

export interface TopicCandidate {
  topic: string;
  category: string;
  isLiveNews?: boolean;
}

export const CURATED_TRAINING_CURRICULUM: TopicCandidate[] = [
  { topic: 'Large Language Models, Attention, and Transformer Architecture', category: 'AI & ML' },
  { topic: 'Retrieval-Augmented Generation (RAG) and Vector Embeddings', category: 'AI & ML' },
  { topic: 'TypeScript Strict Typing, Generics, and Discriminated Unions', category: 'Software Engineering' },
  { topic: 'React Rendering Lifecycle, Hooks, and Performance Optimization', category: 'Web Engineering' },
  { topic: 'Node.js Event Loop, Microtasks, Streams, and Async I/O', category: 'Backend Systems' },
  { topic: 'TLS 1.3 Handshake, X.509 Certificates, and Public Key Infrastructure', category: 'Cybersecurity' },
  { topic: 'PostgreSQL Indexing, B-Trees, Transactions, and MVCC', category: 'Databases' },
  { topic: 'HTTP/2 vs HTTP/3 (QUIC) Multiplexing and Latency Improvements', category: 'Networking' },
  { topic: 'OAuth 2.0, OpenID Connect, PKCE, and JWT Security Best Practices', category: 'Cybersecurity' },
  { topic: 'Linux Process Scheduling, Memory Management, and systemd Services', category: 'Systems & Cloud' },
  { topic: 'Docker Containers, Namespaces, cgroups, and Multi-Stage Builds', category: 'DevOps' },
  { topic: 'REST API Design, Idempotency, Rate Limiting, and Caching Headers', category: 'Backend Systems' },
  { topic: 'Progressive Web Apps (PWAs), Service Workers, and Offline Storage', category: 'Web Engineering' },
  { topic: 'Prompt Engineering, Structured Outputs, and Evaluation Benchmarks', category: 'AI & ML' },
  { topic: 'Quantum Computing Qubits, Superposition, and Error Correction', category: 'Science & Tech' },
  { topic: 'CRISPR-Cas9 Gene Editing Mechanism and Clinical Applications', category: 'Science & Medicine' },
  { topic: 'Solar Photovoltaics, Grid Battery Storage, and Energy Density Trends', category: 'Science & Energy' },
  { topic: 'Global AI Model Developments and Major Official Releases', category: 'Current News', isLiveNews: true },
  { topic: 'Global Macroeconomic Trends, Inflation, and Central Bank Policy', category: 'Economics' },
  { topic: 'OWASP Top 10 Web Application Security Risks and Mitigations', category: 'Cybersecurity' },
  { topic: 'Distributed Consensus Algorithms: Raft and Paxos', category: 'Distributed Systems' },
  { topic: 'WebAssembly (WASM) Runtime Model and Browser Use Cases', category: 'Web Engineering' },
  { topic: 'GraphQL vs gRPC vs REST Trade-offs for Modern APIs', category: 'Backend Systems' },
  { topic: 'Modern Cryptography: AES-GCM, ChaCha20-Poly1305, Ed25519, and Argon2', category: 'Cybersecurity' },
  { topic: 'Microservices Observability: OpenTelemetry Traces, Metrics, and Logs', category: 'Systems & Cloud' },
  { topic: 'Linear Algebra Foundations for Machine Learning: Matrices & SVD', category: 'Mathematics' },
  { topic: 'Bayesian Inference and Probability Theory in Decision Systems', category: 'Mathematics' },
  { topic: 'TCP Congestion Control, DNS Resolution, and Anycast Routing', category: 'Networking' },
  { topic: 'CSS Grid, Flexbox, Container Queries, and Accessible UI Design', category: 'Web Engineering' },
  { topic: 'Modern Python Typing, Asyncio, and FastAPI Architecture', category: 'Software Engineering' },
  { topic: 'Major Space Exploration Milestones and Launch Vehicle Updates', category: 'Current News', isLiveNews: true },
  { topic: 'Semiconductor Lithography, EUV, and Chip Packaging Architecture', category: 'Hardware & Tech' },
];

export const BASELINE_VERIFIED_SEEDS: Omit<VerifiedFact, 'embedding'>[] = [
  {
    id: 'fact-seed-tls13',
    topic: 'TLS 1.3 Protocol and HTTPS Encryption',
    summary:
      'TLS 1.3 (RFC 8446) streamlines the HTTPS handshake to a single round-trip (1-RTT), removes legacy insecure ciphers such as RC4, 3DES, and SHA-1, and mandates forward-secret Ephemeral Diffie-Hellman (ECDHE) key exchange with AEAD encryption such as AES-GCM or ChaCha20-Poly1305.',
    category: 'Cybersecurity',
    sourceUrls: ['https://datatracker.ietf.org/doc/html/rfc8446'],
    sourceTitles: ['IETF RFC 8446 — The Transport Layer Security (TLS) Protocol Version 1.3'],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'fact-seed-ts',
    topic: 'TypeScript Type System and Strict Compiler Guarantees',
    summary:
      'TypeScript adds static structural typing, discriminated unions, generics, and type narrowing on top of JavaScript. Enabling strict mode in tsconfig.json turns on strictNullChecks and noImplicitAny, catching null-dereference and interface mismatch bugs before runtime.',
    category: 'Software Engineering',
    sourceUrls: ['https://www.typescriptlang.org/docs/handbook/2/everyday-types.html'],
    sourceTitles: ['TypeScript Handbook — Everyday Types'],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'fact-seed-react',
    topic: 'React Declarative Components and Hook Semantics',
    summary:
      'React renders declarative component trees into a virtual representation and reconciles minimal DOM updates. Hooks (useState, useEffect, useMemo, useCallback) must be called unconditionally at the top level of components, keeping state pure and isolating side effects.',
    category: 'Web Engineering',
    sourceUrls: ['https://react.dev/reference/react/hooks'],
    sourceTitles: ['React Official Reference — Built-in React Hooks'],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'fact-seed-node',
    topic: 'Node.js Event Loop and Non-Blocking Asynchronous Execution',
    summary:
      'Node.js executes JavaScript on a single main thread driven by the libuv event loop. Microtasks (Promise callbacks and queueMicrotask) drain immediately after the current synchronous stack before moving between event loop phases such as timers, I/O callbacks, and check.',
    category: 'Backend Systems',
    sourceUrls: ['https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick'],
    sourceTitles: ['Node.js Documentation — The Node.js Event Loop'],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'fact-seed-http',
    topic: 'MDN HTTP Request Methods, Status Codes, and Caching',
    summary:
      'HTTP defines safe, idempotent methods (GET, HEAD) alongside state-mutating methods (POST, PUT, PATCH, DELETE), standardized status classes (2xx success, 3xx redirect, 4xx client error, 5xx server error), and Cache-Control / ETag headers for conditional revalidation.',
    category: 'Networking',
    sourceUrls: ['https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview'],
    sourceTitles: ['MDN Web Docs — An overview of HTTP'],
    confidence: 0.99,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

export interface ParsedTrainingCommand {
  action:
    | 'start'
    | 'pause'
    | 'resume'
    | 'stop'
    | 'status'
    | 'evaluate'
    | 'show_datasets'
    | 'show_versions'
    | 'rollback'
    | 'max_train'
    | 'none';
  customTopics: string[];
  intervalSeconds?: number;
  targetVersion?: string;
}

export function parseTrainingChatCommand(text: string): ParsedTrainingCommand {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // Canonical exact VESPER, ... owner commands
  const vesperPrefixMatch = clean.match(/^vesper\s*[,:\-]\s*(.+)$/i);
  if (vesperPrefixMatch?.[1]) {
    const cmd = vesperPrefixMatch[1].trim().replace(/[.!]+$/, '').trim();
    const cmdLower = cmd.toLowerCase();
    if (cmdLower === 'stop training' || /^stop\s+training\b/.test(cmdLower)) {
      return { action: 'stop', customTopics: [] };
    }
    if (cmdLower === 'pause training' || /^pause\s+training\b/.test(cmdLower)) {
      return { action: 'pause', customTopics: [] };
    }
    if (cmdLower === 'resume training' || /^resume\s+training\b/.test(cmdLower)) {
      return { action: 'resume', customTopics: [] };
    }
    if (cmdLower === 'start training' || /^start\s+training\b/.test(cmdLower)) {
      return { action: 'start', customTopics: [] };
    }
    if (cmdLower === 'training status' || /^training\s+status\b/.test(cmdLower)) {
      return { action: 'status', customTopics: [] };
    }
    if (cmdLower === 'evaluate model' || /^evaluate\s+model\b/.test(cmdLower)) {
      const verMatch = cmd.match(/\b(vesper-adapter-v[\d.]+|v[\d.]+)\b/i);
      return { action: 'evaluate', customTopics: [], targetVersion: verMatch?.[1] };
    }
    if (cmdLower === 'show datasets' || /^show\s+datasets?\b/.test(cmdLower)) {
      return { action: 'show_datasets', customTopics: [] };
    }
    if (cmdLower === 'show model versions' || /^show\s+(?:model\s+)?versions?\b/.test(cmdLower)) {
      return { action: 'show_versions', customTopics: [] };
    }
    if (/^rollback\b/i.test(cmdLower)) {
      const verMatch = cmd.match(/^rollback(?:\s+to)?\s+([a-zA-Z0-9._-]+)$/i);
      return {
        action: 'rollback',
        customTopics: [],
        targetVersion: verMatch?.[1],
      };
    }
  }

  // Natural-language explicit pause vs stop (guarding against "until I say stop")
  const isUntilStopCondition = /\buntil\s+i\s+(?:say|tell)/i.test(lower);
  if (!isUntilStopCondition && /^pause(?:\s+(?:the\s+)?training)?[.!]*$/i.test(lower)) {
    return { action: 'pause', customTopics: [] };
  }
  if (!isUntilStopCondition && /^resume(?:\s+(?:the\s+)?training)?[.!]*$/i.test(lower)) {
    return { action: 'resume', customTopics: [] };
  }
  if (
    !isUntilStopCondition &&
    (/^(?:stop|halt)(?:\s+(?:the\s+)?(?:training|loop|trainer|learning|bot))?(?:\s+now)?[.!]*$/i.test(
      lower,
    ) ||
      /\b(?:stop|halt|end|disable)\s+(?:the\s+)?(?:continuous\s+)?(?:chatbot\s+)?(?:training|learning)(?:\s+loop)?\b/i.test(
        lower,
      ))
  ) {
    return { action: 'stop', customTopics: [] };
  }

  // Max-knowledge full training command
  if (
    /\b(?:train|upgrade|boost)\s+(?:the\s+|my\s+)?(?:llm|chatbot|kestrel|model|bot|ai)\s+(?:to\s+)?max(?:\s+knowledge)?\b/i.test(
      lower,
    ) ||
    /\bmax(?:imum)?\s+knowledge\s+train(?:ing)?\b/i.test(lower)
  ) {
    return { action: 'max_train', customTopics: [] };
  }

  // Training status check
  if (
    /\b(?:training\s+status|how\s+is\s+(?:the\s+)?training|is\s+training\s+running)\b/i.test(
      lower,
    )
  ) {
    return { action: 'status', customTopics: [] };
  }

  // Explicit start / train continuously command
  const isStartCommand =
    /\b(?:start|enable|run|begin)\s+(?:the\s+)?(?:continuous\s+)?(?:chatbot\s+|llm\s+|ai\s+|model\s+)?training(?:\s+loop)?\b/i.test(
      lower,
    ) ||
    /\btraining\s+(?:of\s+(?:the\s+|my\s+)?(?:llm|chatbot|ai|model|assistant|kestrel)\s+)?(?:should\s+be\s+|is\s+|to\s+be\s+)?(?:started|running|active|initiated|begun)\b/i.test(
      lower,
    ) ||
    (/\buntil\s+i\s+(?:tell|say)\s+(?:it\s+|you\s+)?to\s+stop\b/i.test(lower) && /\btrain(?:ing)?\b/i.test(lower)) ||
    /\btrain\s+(?:the\s+|my\s+)?(?:chatbot|kestrel|bot|llm|ai|model)\b/i.test(lower) ||
    /\btrain\s+continuously\b/i.test(lower) ||
    /\bcontinue\s+training\b/i.test(lower);

  if (isStartCommand) {
    const intervalMatch = lower.match(/\bevery\s+(\d+)\s*(?:s|sec|secs|seconds?)\b/);
    const minMatch = lower.match(/\bevery\s+(\d+)\s*(?:m|min|mins|minutes?)\b/);
    let intervalSeconds: number | undefined;
    if (intervalMatch?.[1]) {
      intervalSeconds = Math.max(15, Math.min(3600, Number(intervalMatch[1])));
    } else if (minMatch?.[1]) {
      intervalSeconds = Math.max(15, Math.min(3600, Number(minMatch[1]) * 60));
    }

    const topicSegmentMatch = clean.match(
      /\b(?:on|about|topics?[:=]?)\s+([a-zA-Z0-9,.\s&+/()-]{3,180})$/i,
    );
    const rawTopics = (topicSegmentMatch?.[1] || '')
      .replace(/\b(?:and\s+)?until\s+i\s+(?:say|tell)(?:\s+it)?\s+(?:to\s+)?stop(?:\s+the\s+training)?.*$/gi, '')
      .replace(/\band\s+the\s+facts\s+should\s+be.*$/gi, '')
      .replace(/\bin\s+a\s+loop\b/gi, '')
      .trim();
    const customTopics = rawTopics
      ? rawTopics
          .split(/[,;]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 3)
      : [];

    return {
      action: 'start',
      customTopics,
      intervalSeconds,
    };
  }

  return { action: 'none', customTopics: [] };
}

export function pickNextTrainingTopic(input: {
  customTopics: string[];
  existingFacts: VerifiedFact[];
  dynamicQueue: TopicCandidate[];
}): TopicCandidate {
  const existingNormalized = new Set(
    input.existingFacts.map((f) => f.topic.trim().toLowerCase()),
  );

  for (const rawTopic of input.customTopics) {
    const clean = rawTopic.trim();
    if (!clean) continue;
    if (!existingNormalized.has(clean.toLowerCase())) {
      return { topic: clean, category: 'User Focus' };
    }
  }

  for (const candidate of input.dynamicQueue) {
    if (!existingNormalized.has(candidate.topic.trim().toLowerCase())) {
      return candidate;
    }
  }

  for (const candidate of CURATED_TRAINING_CURRICULUM) {
    if (!existingNormalized.has(candidate.topic.trim().toLowerCase())) {
      return candidate;
    }
  }

  // All curated topics covered -> refresh oldest existing entry to keep facts current
  if (input.existingFacts.length > 0) {
    const sortedOldestFirst = [...input.existingFacts].sort(
      (a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt),
    );
    const oldest = sortedOldestFirst[0];
    return {
      topic: oldest.topic,
      category: oldest.category,
      isLiveNews: oldest.category.toLowerCase().includes('news'),
    };
  }

  return CURATED_TRAINING_CURRICULUM[0];
}

export interface TrainingResearchDependencies {
  researchTopic: (input: {
    topic: string;
    category: string;
    existingSummary?: string;
    liveNewsContext?: string;
  }) => Promise<VerifiedResearchResult>;
  embed?: (text: string) => Promise<number[] | undefined>;
  fetchNews?: (query: string) => Promise<string | undefined>;
  expandTopics?: (input: {
    existingTopics: string[];
    focusAreas?: string[];
  }) => Promise<{ topic: string; category: string }[]>;
}

async function researchTopicIndependently(input: {
  topic: string;
  category: string;
  existingSummary?: string;
  liveNewsContext?: string;
}): Promise<VerifiedResearchResult> {
  const evidence = await fetchWikipediaAndGoogleEvidence(input.topic);
  const cleanSummary = evidence.contextText
    .replace(/^(?:Wikipedia|DuckDuckGo Reference|DuckDuckGo|MDN Web Docs|StackOverflow|Live News)\s*(?:\([^)]+\)|—[^:]+)?:\s*/gim, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (evidence.sources.length === 0 || cleanSummary.length < 80) {
    return {
      verified: false,
      topic: input.topic,
      category: input.category,
      summary: '',
      confidence: 0,
      sources: [],
      rejectionReason: 'Authoritative Wikipedia/News search returned insufficient verifiable extracts.',
    };
  }

  return {
    verified: true,
    topic: input.topic.trim().slice(0, 220),
    category: input.category.trim().slice(0, 58),
    summary: cleanSummary.slice(0, 1500),
    confidence: 0.9,
    sources: evidence.sources,
  };
}

const DEFAULT_DEPS: TrainingResearchDependencies = {
  researchTopic: researchTopicIndependently,
  fetchNews: async (query: string) => {
    const items = await fetchLiveConfirmedNews(query);
    if (items.length === 0) return undefined;
    return items
      .slice(0, 5)
      .map((it) => `- ${it.title} (${it.publisher}, ${it.pubDate}): ${it.snippet}`)
      .join('\n');
  },
};

let loopTimer: ReturnType<typeof setTimeout> | null = null;
let cycleInFlight = false;
let dynamicTopicQueue: TopicCandidate[] = [];
let activeDeps: TrainingResearchDependencies = DEFAULT_DEPS;
let stopGeneration = 0;

export function configureTrainingDepsForTests(
  deps?: Partial<TrainingResearchDependencies>,
): void {
  activeDeps = deps ? { ...DEFAULT_DEPS, ...deps } : DEFAULT_DEPS;
  dynamicTopicQueue = [];
}

function clearScheduledTimer(): void {
  if (loopTimer) {
    clearTimeout(loopTimer);
    loopTimer = null;
  }
}

export function ensureBaselineVerifiedSeeds(): number {
  const existing = listAllVerifiedFacts();
  const existingById = new Map(existing.map((f) => [f.id, f]));
  const allFoundations = [...BASELINE_VERIFIED_SEEDS, ...toVerifiedFactsFromMaxPack()];

  let seeded = 0;
  for (const seed of allFoundations) {
    const prev = existingById.get(seed.id);
    if (!prev || prev.summary.trim().length < seed.summary.trim().length) {
      upsertVerifiedFact({
        ...seed,
        ...(prev?.embedding ? { embedding: prev.embedding } : {}),
      });
      seeded += 1;
    }
  }

  if (seeded > 0) {
    appendTrainingLog({
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      topic: 'Max-Knowledge Reference Foundations',
      category: 'System',
      status: 'info',
      sourceCount: seeded,
      detail: `Synced ${seeded} authoritative multi-domain reference record(s) across AI, engineering, microbiology, anatomy, science, economics, and civics.`,
    });
  }
  return seeded;
}

export interface MaxKnowledgeTrainingResult {
  addedFacts: number;
  updatedFacts: number;
  indexedDocuments: number;
  backfilledEmbeddings: number;
  liveCyclesAttempted: number;
  liveCyclesSaved: number;
  totalVerifiedFacts: number;
  totalRagDocuments: number;
  state: TrainingLoopState;
}

export async function runMaxKnowledgeTrainingSession(options?: {
  liveWebCycles?: number;
  embedFn?: (text: string) => Promise<number[] | undefined>;
}): Promise<MaxKnowledgeTrainingResult> {
  const nowIso = new Date().toISOString();
  const existingBefore = listAllVerifiedFacts();
  const existingById = new Map(existingBefore.map((f) => [f.id, f]));
  const existingByTopic = new Map(
    existingBefore.map((f) => [f.topic.trim().toLowerCase(), f]),
  );

  let addedFacts = 0;
  let updatedFacts = 0;

  const allFoundationFacts = [
    ...BASELINE_VERIFIED_SEEDS,
    ...toVerifiedFactsFromMaxPack(),
  ];

  for (const candidate of allFoundationFacts) {
    const existing =
      existingById.get(candidate.id) ||
      existingByTopic.get(candidate.topic.trim().toLowerCase());

    if (!existing) {
      upsertVerifiedFact({
        ...candidate,
        verifiedAt: nowIso,
        updatedAt: nowIso,
      });
      addedFacts += 1;
    } else if (existing.summary.trim().length < candidate.summary.trim().length) {
      upsertVerifiedFact({
        ...existing,
        summary: candidate.summary,
        category: candidate.category,
        sourceUrls: candidate.sourceUrls,
        sourceTitles: candidate.sourceTitles,
        confidence: Math.max(existing.confidence, candidate.confidence),
        updatedAt: nowIso,
      });
      updatedFacts += 1;
    }
  }

  // Index foundation entries into SQLite chunked RAG store for deep multi-domain retrieval & Knowledge Graph
  const existingDocs = listKnowledgeDocuments('admin-owner', undefined, 300);
  const existingDocIds = new Set(existingDocs.map((d) => d.id));
  let indexedDocuments = 0;

  for (const entry of MAX_KNOWLEDGE_FOUNDATION_PACK) {
    const deterministicDocId = `kdoc-${entry.id}`;
    if (existingDocIds.has(deterministicDocId)) {
      continue;
    }
    const markdownBody = [
      `# ${entry.topic}`,
      `Category: ${entry.category}`,
      `Keywords: ${entry.keywords.join(', ')}`,
      '',
      '## Verified Reference Summary',
      entry.summary,
      ...(entry.summaryHi
        ? ['', '## Hindi Bilingual Summary', entry.summaryHi]
        : []),
      '',
      `Source: ${entry.sourceTitles[0] || entry.topic} (${entry.sourceUrls[0]})`,
    ].join('\n');

    const ingested = await ingestKnowledgeDocument({
      id: deterministicDocId,
      ownerId: 'admin-owner',
      isAdmin: true,
      title: entry.topic.slice(0, 150),
      content: markdownBody,
      sourceType: 'public_reference',
      sourceUrl: entry.sourceUrls[0],
      publisher: entry.sourceTitles[0]?.slice(0, 110) || 'Kestrel Knowledge Pack',
      version: '2.0.0',
      licenseStatus: 'verified_permitted',
      accessScope: 'public_reference',
      embedFn: options?.embedFn,
    });
    if (ingested.ok) {
      indexedDocuments += 1;
    }
  }

  // Backfill semantic vector embeddings on facts and SQLite RAG chunks that lack vectors yet
  let backfilledEmbeddings = 0;
  if (options?.embedFn) {
    const missingFacts = listAllVerifiedFacts().filter(
      (f) => !Array.isArray(f.embedding) || f.embedding.length === 0,
    );
    for (let i = 0; i < missingFacts.length; i += 6) {
      const batch = missingFacts.slice(i, i + 6);
      await Promise.all(
        batch.map(async (fact) => {
          const vec = await options
            .embedFn!(`${fact.topic}\n${fact.category}\n${fact.summary}`)
            .catch(() => undefined);
          if (vec && vec.length > 0) {
            upsertVerifiedFact({ ...fact, embedding: vec });
            backfilledEmbeddings += 1;
          }
        }),
      );
    }

    const missingChunks = listAuthorizedKnowledgeChunks('admin-owner', undefined, 500).filter(
      (c) => !Array.isArray(c.embedding) || c.embedding.length === 0,
    );
    for (let i = 0; i < missingChunks.length; i += 6) {
      const batch = missingChunks.slice(i, i + 6);
      await Promise.all(
        batch.map(async (chunk) => {
          const vec = await options
            .embedFn!(`${chunk.documentTitle || ''} ${chunk.heading}\n${chunk.content}`)
            .catch(() => undefined);
          if (vec && vec.length > 0) {
            updateKnowledgeChunkEmbedding(chunk.id, vec);
            backfilledEmbeddings += 1;
          }
        }),
      );
    }
  }

  // Optionally run bounded live web/Wikipedia + Gemini cycles for uncovered curriculum items
  const requestedLiveCycles =
    typeof options?.liveWebCycles === 'number'
      ? Math.max(0, Math.min(20, options.liveWebCycles))
      : 6;
  let liveCyclesAttempted = 0;
  let liveCyclesSaved = 0;

  for (let i = 0; i < requestedLiveCycles; i += 1) {
    const currentFacts = listAllVerifiedFacts();
    const uncovered = CURATED_TRAINING_CURRICULUM.find(
      (c) =>
        !currentFacts.some(
          (f) => f.topic.trim().toLowerCase() === c.topic.trim().toLowerCase(),
        ),
    );
    if (!uncovered) break;
    liveCyclesAttempted += 1;
    const cycleRes = await runSingleTrainingCycle(uncovered.topic);
    if (cycleRes.saved) {
      liveCyclesSaved += 1;
    }
    if (cycleRes.state.status === 'paused_quota') {
      break;
    }
  }

  const totalVerifiedFacts = listAllVerifiedFacts().length;
  const totalRagDocuments = listKnowledgeDocuments('admin-owner', undefined, 300).length;
  const prevState = getTrainingState();

  updateTrainingState({
    factsAddedCount: prevState.factsAddedCount + addedFacts,
    factsUpdatedCount: prevState.factsUpdatedCount + updatedFacts,
    lastCycleAt: new Date().toISOString(),
    lastError: null,
  });

  const finalState = appendTrainingLog({
    id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    topic: 'Max Knowledge Training Completed',
    category: 'Multi-Domain Foundation + RAG',
    status: addedFacts > 0 || liveCyclesSaved > 0 || indexedDocuments > 0 || backfilledEmbeddings > 0 ? 'added' : 'info',
    confidence: 0.98,
    sourceCount: totalVerifiedFacts,
    detail: `Trained to Max Knowledge: +${addedFacts} verified records (${totalVerifiedFacts} total), +${indexedDocuments} RAG documents (${totalRagDocuments} total), +${backfilledEmbeddings} semantic embeddings, +${liveCyclesSaved}/${liveCyclesAttempted} live web updates.`,
  });

  return {
    addedFacts,
    updatedFacts,
    indexedDocuments,
    backfilledEmbeddings,
    liveCyclesAttempted,
    liveCyclesSaved,
    totalVerifiedFacts,
    totalRagDocuments,
    state: finalState,
  };
}

function scheduleNextCycle(delayMs: number): void {
  clearScheduledTimer();
  const current = getTrainingState();
  if (!current.autoRun || current.status === 'stopped') {
    return;
  }

  const nextAt = new Date(Date.now() + delayMs).toISOString();
  updateTrainingState({ nextCycleAt: nextAt });

  const myStopGen = stopGeneration;
  loopTimer = setTimeout(() => {
    void (async () => {
      if (myStopGen !== stopGeneration) return;
      const stateBefore = getTrainingState();
      if (!stateBefore.autoRun || stateBefore.status === 'stopped') {
        return;
      }
      await runSingleTrainingCycle();
      const stateAfter = getTrainingState();
      if (
        myStopGen === stopGeneration &&
        stateAfter.autoRun &&
        stateAfter.status !== 'stopped'
      ) {
        const nextDelayMs =
          stateAfter.status === 'paused_quota'
            ? 120_000
            : Math.max(15, stateAfter.intervalSeconds) * 1000;
        scheduleNextCycle(nextDelayMs);
      }
    })();
  }, delayMs);

  if (typeof loopTimer.unref === 'function') {
    loopTimer.unref();
  }
}

export async function runSingleTrainingCycle(
  overrideTopic?: string,
): Promise<{
  saved: boolean;
  fact?: VerifiedFact;
  log: TrainingLogEntry;
  state: TrainingLoopState;
}> {
  if (cycleInFlight) {
    const state = getTrainingState();
    return {
      saved: false,
      log: {
        id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        topic: state.currentTopic || 'Cycle in progress',
        category: 'System',
        status: 'info',
        sourceCount: 0,
        detail: 'Skipped overlapping cycle because a research cycle is already running.',
      },
      state,
    };
  }

  cycleInFlight = true;
  const nowIso = new Date().toISOString();
  const initialState = getTrainingState();

  try {
    const existingFacts = listAllVerifiedFacts();

    // If all curated topics are already trained and dynamic queue is empty, ask Gemini for new topics
    const curatedRemaining = CURATED_TRAINING_CURRICULUM.some(
      (c) =>
        !existingFacts.some(
          (f) => f.topic.trim().toLowerCase() === c.topic.trim().toLowerCase(),
        ),
    );
    if (
      !overrideTopic &&
      !curatedRemaining &&
      dynamicTopicQueue.length === 0 &&
      activeDeps.expandTopics
    ) {
      const proposed = await activeDeps.expandTopics({
        existingTopics: existingFacts.map((f) => f.topic),
        focusAreas: initialState.customTopics,
      });
      dynamicTopicQueue = proposed;
    }

    const picked: TopicCandidate = overrideTopic?.trim()
      ? { topic: overrideTopic.trim(), category: 'User Focus' }
      : pickNextTrainingTopic({
          customTopics: initialState.customTopics,
          existingFacts,
          dynamicQueue: dynamicTopicQueue,
        });

    dynamicTopicQueue = dynamicTopicQueue.filter(
      (c) => c.topic.trim().toLowerCase() !== picked.topic.trim().toLowerCase(),
    );

    updateTrainingState({
      currentTopic: picked.topic,
      lastError: null,
    });

    const existingRecord = findVerifiedFactByTopic(picked.topic);
    const liveNewsContext =
      picked.isLiveNews && activeDeps.fetchNews
        ? await activeDeps.fetchNews(picked.topic)
        : undefined;

    const researched = await activeDeps.researchTopic({
      topic: picked.topic,
      category: picked.category,
      existingSummary: existingRecord?.summary,
      liveNewsContext,
    });

    const validSources = researched.sources.filter((s) => {
      try {
        const u = new URL(s.uri);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    });

    if (
      !researched.verified ||
      researched.confidence < 0.85 ||
      validSources.length === 0 ||
      researched.summary.trim().length < 60
    ) {
      const rejectLog: TrainingLogEntry = {
        id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        topic: researched.topic || picked.topic,
        category: researched.category || picked.category,
        status: 'rejected',
        confidence: researched.confidence,
        sourceCount: validSources.length,
        detail:
          researched.rejectionReason ||
          'Accuracy gate rejected unverified or low-confidence result.',
      };
      const updated = appendTrainingLog(rejectLog);
      const refreshedState = updateTrainingState({
        cyclesCompleted: updated.cyclesCompleted + 1,
        lastCycleAt: new Date().toISOString(),
        currentTopic: undefined,
      });
      return { saved: false, log: rejectLog, state: refreshedState };
    }

    const embedding = activeDeps.embed
      ? await activeDeps.embed(`${researched.topic}\n${researched.summary}`)
      : undefined;

    const completedAt = new Date().toISOString();
    const isUpdate = Boolean(
      existingRecord || findVerifiedFactByTopic(researched.topic),
    );
    const savedFact = upsertVerifiedFact({
      id: existingRecord?.id || `fact-${crypto.randomUUID().slice(0, 10)}`,
      topic: researched.topic,
      summary: researched.summary,
      category: researched.category,
      sourceUrls: validSources.map((s) => s.uri).slice(0, 8),
      sourceTitles: validSources.map((s) => s.title).slice(0, 8),
      embedding,
      confidence: researched.confidence,
      verifiedAt: existingRecord?.verifiedAt || completedAt,
      updatedAt: completedAt,
    });

    const okLog: TrainingLogEntry = {
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: completedAt,
      topic: savedFact.topic,
      category: savedFact.category,
      status: isUpdate ? 'updated' : 'added',
      confidence: savedFact.confidence,
      sourceCount: savedFact.sourceUrls.length,
      detail: `${isUpdate ? 'Updated & re-verified' : 'Verified from Google & saved'} (${Math.round(
        savedFact.confidence * 100,
      )}% confidence, ${savedFact.sourceUrls.length} source${
        savedFact.sourceUrls.length === 1 ? '' : 's'
      }).`,
    };

    const afterLog = appendTrainingLog(okLog);
    const nextStatus =
      afterLog.status === 'stopped' || !afterLog.autoRun
        ? 'stopped'
        : 'running';

    const finalState = updateTrainingState({
      status: nextStatus,
      cyclesCompleted: afterLog.cyclesCompleted + 1,
      factsAddedCount: isUpdate
        ? afterLog.factsAddedCount
        : afterLog.factsAddedCount + 1,
      factsUpdatedCount: isUpdate
        ? afterLog.factsUpdatedCount + 1
        : afterLog.factsUpdatedCount,
      lastCycleAt: completedAt,
      currentTopic: undefined,
      lastError: null,
    });

    return { saved: true, fact: savedFact, log: okLog, state: finalState };
  } catch (err) {
    const message = extractReadableError(err);
    const quotaHit = isQuotaError(err) || isDailyQuotaError(err);
    const errLog: TrainingLogEntry = {
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      topic: getTrainingState().currentTopic || 'Google Grounding Cycle',
      category: 'System',
      status: 'error',
      sourceCount: 0,
      detail: quotaHit
        ? `Rate/quota limit encountered (${message.slice(0, 120)}). Cooling down automatically.`
        : `Cycle error: ${message.slice(0, 160)}`,
    };
    const afterLog = appendTrainingLog(errLog);
    const currentAfter = getTrainingState();
    const finalState = updateTrainingState({
      status:
        currentAfter.status === 'stopped' || !currentAfter.autoRun
          ? 'stopped'
          : quotaHit
            ? 'paused_quota'
            : currentAfter.status,
      cyclesCompleted: afterLog.cyclesCompleted + 1,
      lastCycleAt: nowIso,
      currentTopic: undefined,
      lastError: message.slice(0, 200),
    });
    return { saved: false, log: errLog, state: finalState };
  } finally {
    cycleInFlight = false;
  }
}

export function startTrainingLoop(options?: {
  intervalSeconds?: number;
  customTopics?: string[];
  immediate?: boolean;
  delayMsOverride?: number;
}): TrainingLoopState {
  clearScheduledTimer();
  const prev = getTrainingState();
  const mergedCustom =
    options?.customTopics && options.customTopics.length > 0
      ? Array.from(new Set([...options.customTopics, ...prev.customTopics])).slice(0, 50)
      : prev.customTopics;
  const intervalSeconds =
    typeof options?.intervalSeconds === 'number' && Number.isFinite(options.intervalSeconds)
      ? Math.max(15, Math.min(3600, Math.round(options.intervalSeconds)))
      : prev.intervalSeconds || 45;

  const nowIso = new Date().toISOString();
  updateTrainingState({
    status: 'running',
    autoRun: true,
    intervalSeconds,
    customTopics: mergedCustom,
    startedAt: nowIso,
    stoppedAt: undefined,
    lastError: null,
  });

  appendTrainingLog({
    id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: nowIso,
    topic:
      mergedCustom.length > 0
        ? `Continuous Loop (${mergedCustom.slice(0, 3).join(', ')})`
        : 'Continuous Google Training Loop',
    category: 'System',
    status: 'info',
    sourceCount: 0,
    detail: `Training loop started (cycle every ${intervalSeconds}s until you click Stop).`,
  });

  const firstDelayMs =
    typeof options?.delayMsOverride === 'number'
      ? Math.max(10, options.delayMsOverride)
      : options?.immediate !== false
        ? 400
        : intervalSeconds * 1000;

  scheduleNextCycle(firstDelayMs);
  return getTrainingState();
}

export function stopTrainingLoop(reason = 'Stopped by user'): TrainingLoopState {
  stopGeneration += 1;
  clearScheduledTimer();
  const nowIso = new Date().toISOString();
  updateTrainingState({
    status: 'stopped',
    autoRun: false,
    stoppedAt: nowIso,
    nextCycleAt: undefined,
    currentTopic: undefined,
  });
  return appendTrainingLog({
    id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: nowIso,
    topic: 'Training Loop Halted',
    category: 'System',
    status: 'info',
    sourceCount: 0,
    detail: `${reason}. Dataset and verified facts remain saved.`,
  });
}

export function setCustomTrainingTopics(topics: string[]): TrainingLoopState {
  const cleaned = Array.from(
    new Set(
      topics
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && t.length <= 160),
    ),
  ).slice(0, 50);
  return updateTrainingState({ customTopics: cleaned });
}

export function initTrainingLoopOnServerStart(): void {
  const isTestEnv =
    process.env.NODE_ENV === 'test' ||
    process.argv.some((a) => a.includes('--test'));
  if (isTestEnv) return;

  ensureBaselineVerifiedSeeds();

  // Initialize & auto-resume Continuous LLM Training & Knowledge Engine (unless explicitly stopped)
  initContinuousTrainingEngineOnBoot();

  // Kick off background continuous research loop gently 3s after server boot
  startTrainingLoop({ delayMsOverride: 3000, intervalSeconds: 45, immediate: false });
}
