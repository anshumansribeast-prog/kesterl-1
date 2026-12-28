/**
 * Vesper Universal Knowledge Retrieval Benchmark (Before vs. After)
 *
 * Evaluates real retrieval accuracy against Vesper's actual indexed facts —
 * never fabricates scores. Compares:
 *   - baseline:  lexical-only retrieval, no graph expansion, no reliability boost
 *   - enhanced:  universal taxonomy + concept-graph expansion + reliability reranking
 */

import type { VerifiedFact } from '../../src/types/assistant.ts';
import { retrieveContextChunks } from '../contextRetrieval.ts';
import { expandQueryWithConceptGraph } from './knowledgeGraph.ts';
import { classifyKnowledgeTaxonomy } from './universalTaxonomy.ts';

export interface BenchmarkQueryCase {
  id: string;
  category: string;
  query: string;
  /** Keywords that MUST appear in at least one retrieved chunk's topic/summary (empty for out-of-corpus) */
  expectedKeywords: string[];
  /** When true, zero or weak hits are expected so the LLM properly expresses uncertainty */
  expectAbstain?: boolean;
}

export const KNOWLEDGE_BENCHMARK_CASES: readonly BenchmarkQueryCase[] = [
  {
    id: 'bk-science-micro',
    category: 'scientific_knowledge',
    query: 'Explain microorganisms like bacteria and viruses',
    expectedKeywords: ['microorganism', 'bacteria', 'virus'],
  },
  {
    id: 'bk-science-astro',
    category: 'scientific_knowledge',
    query: 'How does stellar evolution lead to supernovae or black holes?',
    expectedKeywords: ['star', 'space', 'nasa', 'astronomy', 'galaxy', 'black hole', 'isro'],
  },
  {
    id: 'bk-math',
    category: 'mathematical_knowledge',
    query: 'Explain Bayesian probability and calculus concepts',
    expectedKeywords: ['probability', 'bayesian', 'calculus', 'math', 'matrix', 'statistics'],
  },
  {
    id: 'bk-programming',
    category: 'programming_knowledge',
    query: 'How do modern web APIs, HTTP/2, and browsers handle requests?',
    expectedKeywords: ['http/2', 'http', 'api', 'web', 'browser'],
  },
  {
    id: 'bk-history',
    category: 'historical_knowledge',
    query: 'What are key foundations of Indian Constitution and history?',
    expectedKeywords: ['constitution', 'history', 'india', 'civic'],
  },
  {
    id: 'bk-tech-docs',
    category: 'technical_documentation',
    query: 'Explain OAuth 2.0 and OpenID Connect security best practices',
    expectedKeywords: ['oauth', 'openid', 'token', 'delegation'],
  },
  {
    id: 'bk-cross-domain',
    category: 'cross_domain',
    query: 'How do Linux cgroups and container isolation support cloud scaling?',
    expectedKeywords: ['cgroup', 'linux', 'container', 'resource'],
  },
  {
    id: 'bk-multi-doc',
    category: 'multi_document_reasoning',
    query: 'How do TLS 1.3 certificates and PKI work together to secure HTTPS?',
    expectedKeywords: ['tls', 'certificate', 'pki', 'https', 'x.509'],
  },
  {
    id: 'bk-general',
    category: 'general_knowledge',
    query: 'What causes inflation in macroeconomics and monetary policy?',
    expectedKeywords: ['inflation', 'economic', 'monetary', 'policy'],
  },
  {
    id: 'bk-source-attr',
    category: 'source_attribution',
    query: 'What is prompt engineering and context management in generative AI?',
    expectedKeywords: ['prompt', 'context', 'generative'],
  },
  {
    id: 'bk-abstain-1',
    category: 'out_of_corpus_abstention',
    query: 'What is the exact menu price of pasta at Trattoria Luna in Verona yesterday?',
    expectedKeywords: [],
    expectAbstain: true,
  },
  {
    id: 'bk-abstain-2',
    category: 'out_of_corpus_abstention',
    query: 'Who won the fictional 2099 Martian Chess Invitational?',
    expectedKeywords: [],
    expectAbstain: true,
  },
];

export interface ModeBenchmarkMetrics {
  mode: 'baseline' | 'enhanced';
  totalCases: number;
  positiveCases: number;
  hitCount: number;
  precisionAtK: number; // 0..1
  recallAtK: number; // 0..1
  meanReciprocalRank: number; // 0..1
  citationCoverage: number; // 0..1
  abstentionAccuracy: number; // 0..1
  avgLatencyMs: number;
  perCase: Array<{
    id: string;
    category: string;
    passed: boolean;
    hitCount: number;
    topScore: number;
    topTitle: string | null;
    citedCount: number;
    latencyMs: number;
  }>;
}

export interface ComparativeKnowledgeBenchmark {
  ranAt: string;
  factCorpusSize: number;
  topK: number;
  baseline: ModeBenchmarkMetrics;
  enhanced: ModeBenchmarkMetrics;
  delta: {
    recallPctPoints: number;
    precisionPctPoints: number;
    mrrDelta: number;
    citationCoveragePctPoints: number;
    abstentionPctPoints: number;
    latencyDeltaMs: number;
  };
  hardSuite?: {
    baseline: ModeBenchmarkMetrics;
    enhanced: ModeBenchmarkMetrics;
    delta: {
      recallPctPoints: number;
      precisionPctPoints: number;
      mrrDelta: number;
      citationCoveragePctPoints: number;
      abstentionPctPoints: number;
      latencyDeltaMs: number;
    };
  };
}

/**
 * Challenging paraphrase, cross-domain, multi-hop, Hinglish/code-mixed, and
 * near-miss out-of-corpus queries designed to avoid saturation.
 */
export const HARD_KNOWLEDGE_BENCHMARK_CASES: readonly BenchmarkQueryCase[] = [
  {
    id: 'hk-engineering-thermal',
    category: 'engineering_breadth',
    query: 'How do engines, thermodynamics, and mechanical design Principles apply to industrial machines?',
    expectedKeywords: ['mechanical', 'engineering', 'thermodynamics', 'machines', 'design'],
  },
  {
    id: 'hk-business-strategy',
    category: 'business_economics',
    query: 'How does corporate financial planning connect to long-term competitive advantage?',
    expectedKeywords: ['finance', 'strategic', 'strategy', 'management', 'business', 'economics'],
  },
  {
    id: 'hk-hinglish-security',
    category: 'multilingual_technical',
    query: 'API login secure karne ke liye token delegation aur handshake encryption kaise kaam karta hai?',
    expectedKeywords: ['oauth', 'tls', 'token', 'handshake', 'pkce', 'certificate', 'authentication'],
  },
  {
    id: 'hk-multi-hop-cosmos',
    category: 'multi_hop_science',
    query: 'What happens to a massive star core after supernova collapse forms ultra-dense remnants?',
    expectedKeywords: ['stellar', 'supernova', 'neutron', 'black hole', 'star'],
  },
  {
    id: 'hk-humanities-mind',
    category: 'humanities_social',
    query: 'How do cognitive behavior studies compare with broader human societal institutions?',
    expectedKeywords: ['psychology', 'sociology', 'behavior', 'society', 'philosophy', 'culture'],
  },
  {
    id: 'hk-education-methods',
    category: 'education_methods',
    query: 'How do structured curricula and standardized assessments relate to academic inquiry?',
    expectedKeywords: ['curriculum', 'higher education', 'standardized', 'research', 'vocational', 'education'],
  },
  {
    id: 'hk-distributed-consensus',
    category: 'systems_architecture',
    query: 'How do replicated state machines agree on log ordering despite node crashes?',
    expectedKeywords: ['raft', 'paxos', 'consensus', 'distributed', 'fault'],
  },
  {
    id: 'hk-robotics-ai',
    category: 'cross_domain_ai',
    query: 'How do autonomous physical machines learn perception using layered computational models?',
    expectedKeywords: ['robotics', 'neural', 'machine learning', 'artificial intelligence', 'deep learning'],
  },
  {
    id: 'hk-near-miss-abstain-1',
    category: 'near_miss_abstention',
    query: 'Compare the 2028 lunar mining tax treaty clause 4B enacted by the fictional Martian Council',
    expectedKeywords: [],
    expectAbstain: true,
  },
  {
    id: 'hk-near-miss-abstain-2',
    category: 'near_miss_abstention',
    query: 'Provide exact benchmark latencies for quantum plasma carburetor firmware v9.41',
    expectedKeywords: [],
    expectAbstain: true,
  },
];

function chunkMatchesExpected(
  title: string,
  text: string,
  expectedKeywords: string[],
): boolean {
  const hay = `${title} ${text}`.toLowerCase();
  return expectedKeywords.some((kw) => hay.includes(kw.toLowerCase()));
}

function evaluateMode(
  mode: 'baseline' | 'enhanced',
  facts: VerifiedFact[],
  topK: number,
  cases: readonly BenchmarkQueryCase[] = KNOWLEDGE_BENCHMARK_CASES,
): ModeBenchmarkMetrics {
  const perCase: ModeBenchmarkMetrics['perCase'] = [];
  let posTotal = 0;
  let posHits = 0;
  let precisionSum = 0;
  let reciprocalRankSum = 0;
  let citedHits = 0;
  let totalRetrievedForPos = 0;
  let abstainTotal = 0;
  let abstainPassed = 0;
  let totalLatency = 0;

  for (const tc of cases) {
    const t0 = performance.now();
    const graphExp =
      mode === 'enhanced' ? expandQueryWithConceptGraph(tc.query, 6) : null;
    const taxHint =
      mode === 'enhanced' ? classifyKnowledgeTaxonomy({ title: tc.query }) : null;

    const hits = retrieveContextChunks({
      query: tc.query,
      verifiedFacts: facts,
      topK,
      minScore: mode === 'enhanced' ? 0.28 : 0.24,
      expandedTerms: graphExp?.relatedConcepts,
      preferredDomainId: taxHint && taxHint.confidence >= 0.6 ? taxHint.domainId : undefined,
      enableReliabilityBoost: mode === 'enhanced',
    });
    const latencyMs = Number((performance.now() - t0).toFixed(2));
    totalLatency += latencyMs;

    if (tc.expectAbstain) {
      abstainTotal += 1;
      const topScore = hits[0]?.score ?? 0;
      const abstained = hits.length === 0 || topScore < 0.35;
      if (abstained) abstainPassed += 1;
      perCase.push({
        id: tc.id,
        category: tc.category,
        passed: abstained,
        hitCount: hits.length,
        topScore,
        topTitle: hits[0]?.title ?? null,
        citedCount: hits.filter((h) => Boolean(h.sourceUrl)).length,
        latencyMs,
      });
      continue;
    }

    posTotal += 1;
    let firstRelevantRank = 0;
    let relevantRetrieved = 0;
    let citedInCase = 0;
    hits.forEach((h, idx) => {
      if (h.sourceUrl) citedInCase += 1;
      if (chunkMatchesExpected(h.title, h.text, tc.expectedKeywords)) {
        relevantRetrieved += 1;
        if (firstRelevantRank === 0) firstRelevantRank = idx + 1;
      }
    });

    const isHit = relevantRetrieved > 0;
    if (isHit) posHits += 1;
    if (firstRelevantRank > 0) reciprocalRankSum += 1 / firstRelevantRank;
    if (hits.length > 0) {
      precisionSum += relevantRetrieved / hits.length;
      totalRetrievedForPos += hits.length;
      citedHits += citedInCase;
    }

    perCase.push({
      id: tc.id,
      category: tc.category,
      passed: isHit,
      hitCount: hits.length,
      topScore: hits[0]?.score ?? 0,
      topTitle: hits[0]?.title ?? null,
      citedCount: citedInCase,
      latencyMs,
    });
  }

  const r = (n: number) => Number(n.toFixed(3));
  return {
    mode,
    totalCases: cases.length,
    positiveCases: posTotal,
    hitCount: posHits,
    precisionAtK: posTotal > 0 ? r(precisionSum / posTotal) : 0,
    recallAtK: posTotal > 0 ? r(posHits / posTotal) : 0,
    meanReciprocalRank: posTotal > 0 ? r(reciprocalRankSum / posTotal) : 0,
    citationCoverage: totalRetrievedForPos > 0 ? r(citedHits / totalRetrievedForPos) : 0,
    abstentionAccuracy: abstainTotal > 0 ? r(abstainPassed / abstainTotal) : 1,
    avgLatencyMs: Number((totalLatency / Math.max(1, cases.length)).toFixed(2)),
    perCase,
  };
}

function buildDelta(baseline: ModeBenchmarkMetrics, enhanced: ModeBenchmarkMetrics) {
  const pp = (after: number, before: number) => Number(((after - before) * 100).toFixed(1));
  return {
    recallPctPoints: pp(enhanced.recallAtK, baseline.recallAtK),
    precisionPctPoints: pp(enhanced.precisionAtK, baseline.precisionAtK),
    mrrDelta: Number((enhanced.meanReciprocalRank - baseline.meanReciprocalRank).toFixed(3)),
    citationCoveragePctPoints: pp(enhanced.citationCoverage, baseline.citationCoverage),
    abstentionPctPoints: pp(enhanced.abstentionAccuracy, baseline.abstentionAccuracy),
    latencyDeltaMs: Number((enhanced.avgLatencyMs - baseline.avgLatencyMs).toFixed(2)),
  };
}

export function runComparativeKnowledgeBenchmark(
  facts: VerifiedFact[],
  topK = 5,
): ComparativeKnowledgeBenchmark {
  const baseline = evaluateMode('baseline', facts, topK, KNOWLEDGE_BENCHMARK_CASES);
  const enhanced = evaluateMode('enhanced', facts, topK, KNOWLEDGE_BENCHMARK_CASES);
  const hardBaseline = evaluateMode('baseline', facts, topK, HARD_KNOWLEDGE_BENCHMARK_CASES);
  const hardEnhanced = evaluateMode('enhanced', facts, topK, HARD_KNOWLEDGE_BENCHMARK_CASES);

  return {
    ranAt: new Date().toISOString(),
    factCorpusSize: facts.length,
    topK,
    baseline,
    enhanced,
    delta: buildDelta(baseline, enhanced),
    hardSuite: {
      baseline: hardBaseline,
      enhanced: hardEnhanced,
      delta: buildDelta(hardBaseline, hardEnhanced),
    },
  };
}
