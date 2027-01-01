/**
 * Vesper Core — Predictive Problem Detection & Alternative Solution Discovery
 *
 * Scans real project architecture specs, package manifests, SQL schemas, API
 * descriptions, and source code snippets to flag POTENTIAL problems BEFORE
 * they break production — across 6 categories:
 *   dependency | configuration | api_interface | database | security | performance
 *
 * Every finding is strictly labeled `status: 'potential'` until verified.
 * Also provides multi-criteria Alternative Solution Discovery scoring 3 concrete
 * engineering options across Simplicity, Reliability, Performance, Maintenance,
 * Cost, and Scalability.
 */

import type {
  AlternativeSolutionOption,
  PredictiveProblemFinding,
  ProblemCategory,
  ProblemSeverity,
  ProjectContinuityState,
} from '../../src/types/assistant.ts';
import type { VesperCoreModule } from './contracts.ts';

interface RuleCheck {
  category: ProblemCategory;
  severity: ProblemSeverity;
  likelihood: 'high' | 'medium' | 'low';
  title: string;
  pattern: RegExp;
  mitigation: string;
  evidenceHint: string;
}

const STATIC_RISK_RULES: RuleCheck[] = [
  // Security
  {
    category: 'security',
    severity: 'critical',
    likelihood: 'high',
    title: 'Potential hardcoded secret or API key',
    pattern: /(?:api[_-]?key|secret|password|private[_-]?key)\s*[:=]\s*['"][A-Za-z0-9_\-]{12,}['"]/i,
    evidenceHint: 'Matched literal credential assignment in source/config text.',
    mitigation: 'Move secret into server-side environment variables (.env) and rotate the exposed value.',
  },
  {
    category: 'security',
    severity: 'critical',
    likelihood: 'high',
    title: 'Potential dynamic code execution (eval / new Function)',
    pattern: /\beval\s*\(|new\s+Function\s*\(/,
    evidenceHint: 'Detected eval() or new Function() call which can enable arbitrary code execution.',
    mitigation: 'Replace dynamic execution with a safe parser, explicit dispatch map, or sandboxed runner.',
  },
  {
    category: 'security',
    severity: 'high',
    likelihood: 'high',
    title: 'Potential SQL injection via string interpolation',
    pattern: /(?:SELECT|INSERT|UPDATE|DELETE)[\s\S]{0,60}(?:\$\{[^}]+\}|['"]\s*\+\s*[a-zA-Z_])/i,
    evidenceHint: 'Detected SQL statement concatenated or interpolated directly with runtime variables.',
    mitigation: 'Use parameterized prepared statements (`?` or `$1` placeholders) everywhere.',
  },
  {
    category: 'security',
    severity: 'high',
    likelihood: 'medium',
    title: 'Potential raw HTML / XSS sink',
    pattern: /dangerouslySetInnerHTML|\.innerHTML\s*=|document\.write\s*\(/,
    evidenceHint: 'Detected raw HTML injection API which can execute untrusted scripts if unsanitized.',
    mitigation: 'Render via safe framework bindings or sanitize strictly with an allowlist sanitizer.',
  },
  {
    category: 'security',
    severity: 'high',
    likelihood: 'medium',
    title: 'Potential missing auth/CORS restriction on API',
    pattern: /cors\(\s*\)|origin:\s*['"]\*['"]|Access-Control-Allow-Origin['"]?\s*[:=,]\s*['"]\*['"]/i,
    evidenceHint: 'Wildcard CORS policy permits cross-origin requests from any site.',
    mitigation: 'Restrict allowed origins explicitly and enforce authentication middleware on sensitive routes.',
  },
  // Database
  {
    category: 'database',
    severity: 'high',
    likelihood: 'medium',
    title: 'Potential unbounded SQL query without LIMIT',
    pattern: /SELECT\s+\*\s+FROM\s+[a-z_][a-z0-9_]*(?![\s\S]{0,80}\bLIMIT\b)/i,
    evidenceHint: 'Detected `SELECT * FROM <table>` with no nearby LIMIT clause.',
    mitigation: 'Select only required columns and enforce pagination (`LIMIT` / cursor) to avoid memory spikes.',
  },
  {
    category: 'database',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential missing index on foreign/filter columns',
    pattern: /CREATE\s+TABLE[\s\S]{0,300}\b(?:user_id|owner_id|project_id|tenant_id)\b(?![\s\S]{0,400}CREATE\s+INDEX)/i,
    evidenceHint: 'Table schema defines scoping key (owner_id/user_id/project_id) without a visible index.',
    mitigation: 'Add a composite index matching your primary WHERE/ORDER BY filter paths.',
  },
  // Configuration
  {
    category: 'configuration',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential missing error boundary or unhandled promise catch',
    pattern: /fetch\s*\([^)]+\)(?![\s\S]{0,120}(?:\.catch\b|try\b|catch\b))/,
    evidenceHint: 'Detected `fetch()` call without an obvious surrounding try/catch or `.catch()`.',
    mitigation: 'Wrap network calls with timeout, status check (`res.ok`), and structured error handling.',
  },
  {
    category: 'configuration',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential hardcoded localhost URL in runtime config',
    pattern: /http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/,
    evidenceHint: 'Hardcoded localhost origin may break staging/production deployments.',
    mitigation: 'Read base URLs from environment variables with safe relative-path defaults for same-origin APIs.',
  },
  // Dependency
  {
    category: 'dependency',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential unpinned wildcard dependency version',
    pattern: /"[^"]+"\s*:\s*"(?:\*|latest|>=?[^"]+)"/,
    evidenceHint: 'Detected wildcard or floating version range (`*`, `latest`, `>=`) in manifest.',
    mitigation: 'Pin dependencies with exact or caret ranges and commit a lockfile for reproducible builds.',
  },
  {
    category: 'dependency',
    severity: 'low',
    likelihood: 'medium',
    title: 'Potential legacy HTTP client or deprecated package',
    pattern: /"(?:request|moment|node-fetch@2|crypto-js)"\s*:/i,
    evidenceHint: 'Detected deprecated or heavy legacy dependency.',
    mitigation: 'Prefer built-in `fetch`, `node:crypto`, and lightweight modern date APIs (`Intl`).',
  },
  // API Interface
  {
    category: 'api_interface',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential missing input validation on request body',
    pattern: /app\.(?:post|put|patch)\s*\([^,]+,[\s\S]{0,180}req\.body(?![\s\S]{0,120}(?:typeof|zod|validate|schema|trim|isArray))/i,
    evidenceHint: 'Route reads `req.body` without obvious type or schema validation nearby.',
    mitigation: 'Validate shape, string lengths, enums, and numeric ranges before touching storage.',
  },
  // Performance
  {
    category: 'performance',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential blocking synchronous filesystem call inside handler',
    pattern: /\b(?:readFileSync|writeFileSync|execSync)\s*\(/,
    evidenceHint: 'Synchronous I/O blocks the Node.js event loop under concurrent traffic.',
    mitigation: 'Use `fs.promises` async APIs or keep sync calls strictly inside startup/CLI code.',
  },
  {
    category: 'performance',
    severity: 'medium',
    likelihood: 'medium',
    title: 'Potential N+1 query or network call inside loop',
    pattern: /for\s*\([\s\S]{0,60}\)\s*\{[\s\S]{0,160}\bawait\s+(?:fetch|db\.|pool\.query)/i,
    evidenceHint: 'Sequential `await` inside a loop increases tail latency linearly with item count.',
    mitigation: 'Batch database lookups (`WHERE id IN (...)`) or bound concurrency via `Promise.all`.',
  },
];

function makeFindingId(): string {
  return `risk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function scanForPredictiveProblems(input: {
  ownerId: string;
  targetLabel: string;
  sourceText: string;
  projectId?: string;
  project?: ProjectContinuityState;
}): PredictiveProblemFinding[] {
  const now = new Date().toISOString();
  const findings: PredictiveProblemFinding[] = [];
  const seenTitles = new Set<string>();

  const pushFinding = (f: Omit<PredictiveProblemFinding, 'id' | 'ownerId' | 'projectId' | 'targetLabel' | 'status' | 'detectedAt' | 'updatedAt'>) => {
    const key = f.title.toLowerCase();
    if (seenTitles.has(key)) return;
    seenTitles.add(key);
    findings.push({
      id: makeFindingId(),
      ownerId: input.ownerId,
      projectId: input.projectId,
      targetLabel: input.targetLabel.slice(0, 120),
      ...f,
      // Always strictly labeled 'potential' until verified by user/runtime test
      status: 'potential',
      detectedAt: now,
      updatedAt: now,
    });
  };

  // 1. Static code / manifest / SQL / config rules
  const text = input.sourceText || '';
  if (text.trim().length > 0) {
    for (const rule of STATIC_RISK_RULES) {
      const m = text.match(rule.pattern);
      if (!m) continue;
      const snippet = m[0].replace(/\s+/g, ' ').slice(0, 96);
      pushFinding({
        category: rule.category,
        severity: rule.severity,
        likelihood: rule.likelihood,
        title: rule.title,
        evidence: `${rule.evidenceHint} Sample: "${snippet}"`,
        mitigation: rule.mitigation,
      });
    }
  }

  // 2. Project continuity / architectural heuristics
  if (input.project) {
    const p = input.project;
    const archLower = `${p.architecture} ${p.stack.join(' ')} ${p.components.join(' ')}`.toLowerCase();

    if (p.knownBugs.length >= 3) {
      pushFinding({
        category: 'configuration',
        severity: 'high',
        likelihood: 'high',
        title: 'Accumulated open bugs increase regression risk',
        evidence: `Project tracks ${p.knownBugs.length} open known bug(s): ${p.knownBugs.slice(0, 2).join('; ')}.`,
        mitigation: 'Add targeted regression tests and resolve high-impact bugs before adding new features.',
      });
    }
    if (!/\b(test|jest|vitest|pytest|playwright|node:test)\b/.test(archLower)) {
      pushFinding({
        category: 'configuration',
        severity: 'medium',
        likelihood: 'medium',
        title: 'No automated test framework recorded in stack',
        evidence: `Project stack (${p.stack.join(', ') || 'unspecified'}) does not list a testing framework.`,
        mitigation: 'Add unit/integration tests for critical paths to catch regressions before release.',
      });
    }
    if (/\b(postgres|mysql|sqlite|mongo|database|sql)\b/.test(archLower) && !/\b(backup|migration|replica|wal)\b/.test(archLower)) {
      pushFinding({
        category: 'database',
        severity: 'medium',
        likelihood: 'medium',
        title: 'Potential missing backup & migration strategy',
        evidence: 'Database layer is present in architecture without explicit migration or backup notes.',
        mitigation: 'Document versioned schema migrations and automated backup/restore verification.',
      });
    }
    if (/\b(api|backend|server|express|fastapi|rest)\b/.test(archLower) && !/\b(rate.?limit|auth|jwt|session|oauth|rbac)\b/.test(archLower)) {
      pushFinding({
        category: 'api_interface',
        severity: 'high',
        likelihood: 'medium',
        title: 'Potential missing API authentication or rate-limiting design',
        evidence: 'Backend/API component detected without explicit auth or rate-limiting controls documented.',
        mitigation: 'Define auth middleware, ownership checks, and per-route rate limits early.',
      });
    }
    if (/\b(react|vite|next|frontend|spa)\b/.test(archLower) && /\b(sqlite|postgres|mysql|secret)\b/.test(archLower) && !/\b(api|server|backend|proxy)\b/.test(archLower)) {
      pushFinding({
        category: 'security',
        severity: 'critical',
        likelihood: 'high',
        title: 'Potential direct browser-to-database coupling risk',
        evidence: 'Frontend and database appear together without a documented server/API boundary.',
        mitigation: 'Keep all database connections and private keys strictly behind an authenticated backend API.',
      });
    }
  }

  return findings;
}

export function discoverAlternativeSolutions(input: {
  problem: string;
  priority?: 'simplicity' | 'reliability' | 'performance' | 'scalability' | 'cost';
}): {
  problem: string;
  priority: string;
  options: AlternativeSolutionOption[];
  recommendationSummary: string;
} {
  const p = input.problem.toLowerCase();
  const priority = input.priority ?? 'reliability';

  const weights: Record<keyof AlternativeSolutionOption['scores'], number> = {
    simplicity: priority === 'simplicity' ? 5.0 : 1.0,
    reliability: priority === 'reliability' ? 5.0 : 1.0,
    performance: priority === 'performance' ? 5.0 : 1.0,
    maintenance: 1.0,
    cost: priority === 'cost' ? 5.0 : 1.0,
    scalability: priority === 'scalability' ? 5.0 : 1.0,
  };

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);

  let templates: Array<Omit<AlternativeSolutionOption, 'weightedTotal' | 'recommended'>> = [];

  if (/\b(database|storage|sqlite|postgres|sql|cache|persist)\b/.test(p)) {
    templates = [
      {
        id: 'opt_embedded_sqlite',
        title: 'Embedded SQLite (WAL mode)',
        summary: 'Single-node transactional database co-located with the app process.',
        scores: { simplicity: 9, reliability: 8, performance: 9, maintenance: 9, cost: 10, scalability: 5 },
        pros: ['Zero network latency and zero external hosting cost', 'ACID transactions with WAL concurrency'],
        tradeOffs: ['Single-writer limit across horizontal containers', 'Requires volume persistence/backups'],
        bestWhen: 'Single-node deployments, local-first apps, or fast MVP iteration.',
      },
      {
        id: 'opt_managed_postgres',
        title: 'Managed PostgreSQL',
        summary: 'Networked relational database with pooling, replicas, and strong indexing.',
        scores: { simplicity: 6, reliability: 9, performance: 8, maintenance: 7, cost: 6, scalability: 9 },
        pros: ['Multi-instance horizontal scale and concurrent writes', 'Rich SQL features, backups, and RBAC'],
        tradeOffs: ['Higher operational/monthly cost', 'Requires connection pool tuning and migrations'],
        bestWhen: 'Multi-region or multi-user SaaS workloads needing strict durability and scale.',
      },
      {
        id: 'opt_hybrid_sqlite_postgres',
        title: 'Hybrid Read-Cache + Relational Primary',
        summary: 'PostgreSQL as authoritative store paired with local/Redis TTL cache for hot reads.',
        scores: { simplicity: 4, reliability: 8, performance: 10, maintenance: 5, cost: 5, scalability: 10 },
        pros: ['Sub-millisecond hot reads with durable writes', 'Absorbs traffic spikes gracefully'],
        tradeOffs: ['Cache invalidation complexity', 'Two storage systems to monitor'],
        bestWhen: 'Read-heavy production platforms exceeding single-database throughput.',
      },
    ];
  } else if (/\b(search|rag|retrieval|knowledge|index|vector)\b/.test(p)) {
    templates = [
      {
        id: 'opt_lexical_bm25',
        title: 'Local Lexical + BM25 Hybrid Search',
        summary: 'Deterministic keyword/heading ranking directly in SQLite FTS/memory with zero API costs.',
        scores: { simplicity: 9, reliability: 9, performance: 9, maintenance: 9, cost: 10, scalability: 7 },
        pros: ['Zero external API dependency and instant responses', 'Predictable precision for exact terms/IDs'],
        tradeOffs: ['Misses pure synonym/paraphrase matches', 'Needs tuning for multi-lingual stemming'],
        bestWhen: 'Independent zero-API deployments and technical/exact-match corpora.',
      },
      {
        id: 'opt_dense_embeddings',
        title: 'Dense Vector Embeddings + Cosine Index',
        summary: 'Semantic vector similarity over chunked documents with metadata filtering.',
        scores: { simplicity: 6, reliability: 8, performance: 7, maintenance: 6, cost: 6, scalability: 8 },
        pros: ['Captures semantic meaning and paraphrased questions', 'Works well across diverse phrasing'],
        tradeOffs: ['Requires embedding model/compute or API cost', 'Re-indexing needed when models change'],
        bestWhen: 'Large conceptual knowledge bases where users phrase questions very differently.',
      },
      {
        id: 'opt_hybrid_rrf',
        title: 'Hybrid Lexical + Vector + Reciprocal Rank Fusion',
        summary: 'Combines exact keyword scoring with semantic recall and source reliability weighting.',
        scores: { simplicity: 5, reliability: 9, performance: 7, maintenance: 6, cost: 5, scalability: 9 },
        pros: ['Strongest recall and exact-match precision together', 'Supports reliability/recency re-ranking'],
        tradeOffs: ['More moving parts to benchmark and tune', 'Higher storage footprint'],
        bestWhen: 'Research assistants where both citation precision and conceptual recall matter.',
      },
    ];
  } else {
    templates = [
      {
        id: 'opt_minimal_incremental',
        title: 'Focused Incremental Architecture',
        summary: 'Solve the core problem inside the existing unified module with minimal new abstractions.',
        scores: { simplicity: 9, reliability: 8, performance: 8, maintenance: 9, cost: 9, scalability: 6 },
        pros: ['Lowest delivery risk and easiest to verify', 'Zero extra operational dependencies'],
        tradeOffs: ['May require refactoring if traffic grows 10x', 'Fewer plug-in seams upfront'],
        bestWhen: 'Shipping reliably today while keeping codebase complexity low.',
      },
      {
        id: 'opt_modular_service',
        title: 'Decoupled Modular Subsystem',
        summary: 'Isolate the capability behind a clear typed contract, persistence adapter, and test suite.',
        scores: { simplicity: 7, reliability: 9, performance: 8, maintenance: 8, cost: 8, scalability: 8 },
        pros: ['Clear boundaries for testing and future swaps', 'Scales cleanly without tangling core code'],
        tradeOffs: ['Slightly more upfront design and boilerplate', 'Requires disciplined contract versioning'],
        bestWhen: 'Long-term product capabilities expected to evolve over multiple releases.',
      },
      {
        id: 'opt_distributed_async',
        title: 'Event-Driven Distributed Pipeline',
        summary: 'Run heavy work asynchronously via durable queues, retries, and independent workers.',
        scores: { simplicity: 4, reliability: 8, performance: 9, maintenance: 5, cost: 5, scalability: 10 },
        pros: ['Handles bursty, long-running workloads cleanly', 'Natural isolation from user-facing API latency'],
        tradeOffs: ['Harder debugging and eventual-consistency handling', 'Higher infra overhead'],
        bestWhen: 'High-throughput or multi-minute jobs that must never block interactive requests.',
      },
    ];
  }

  const scored = templates.map((t) => {
    const weighted =
      Object.entries(t.scores).reduce((acc, [k, val]) => {
        return acc + val * weights[k as keyof AlternativeSolutionOption['scores']];
      }, 0) / weightSum;
    return {
      ...t,
      weightedTotal: Number(weighted.toFixed(2)),
      recommended: false,
    };
  });

  scored.sort((a, b) => b.weightedTotal - a.weightedTotal);
  if (scored[0]) scored[0].recommended = true;

  const top = scored[0];
  return {
    problem: input.problem.trim(),
    priority,
    options: scored,
    recommendationSummary: top
      ? `Recommended: ${top.title} (${top.weightedTotal}/10 weighted for "${priority}") — ${top.bestWhen}`
      : 'No options generated.',
  };
}

export const predictiveProblemModule: VesperCoreModule = {
  id: 'vesper-predictive-problem-engine',
  name: 'Vesper Predictive Problem & Trade-Off Engine',
  version: '1.0.0',
  category: 'coding',
  capabilities: [
    'static_security_and_risk_scan',
    'project_architecture_audit',
    'potential_vs_verified_lifecycle',
    'multi_criteria_solution_discovery',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: '6-category predictive scanner and 6-axis alternative solution evaluator active.',
    checkedAt: new Date().toISOString(),
  }),
};
