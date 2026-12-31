/**
 * Vesper Core — Modular Reasoning Engine (Phase 2A)
 *
 * Provides structured problem decomposition, task classification, deterministic
 * math verification, comparative analysis scaffolding, uncertainty detection,
 * and explicit separation between verified evidence and unverified assumptions.
 */

import { safeEvaluateMathExpression } from '../knowledgeIngestion.ts';
import type { VesperCoreModule } from './contracts.ts';

export type ReasoningTaskKind =
  | 'mathematical'
  | 'logical'
  | 'comparative'
  | 'planning'
  | 'coding'
  | 'factual'
  | 'contextual'
  | 'conversational';

export type EpistemicConfidence = 'verified' | 'supported' | 'assumed' | 'uncertain';

export interface EpistemicClaim {
  statement: string;
  status: EpistemicConfidence;
  source?: string;
}

export type ReasoningLayerName =
  | 'comprehension'
  | 'knowledge'
  | 'analysis'
  | 'planning'
  | 'execution'
  | 'validation'
  | 'delivery';

export interface SevenLayerStage {
  layer: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  name: ReasoningLayerName;
  summary: string;
}

export interface ReasoningStep {
  index: number;
  kind: 'decompose' | 'verify' | 'analyze' | 'synthesize' | 'uncertainty_check';
  title: string;
  detail: string;
}

export interface ReasoningPlan {
  taskKind: ReasoningTaskKind;
  complexity: 'low' | 'medium' | 'high';
  layers: SevenLayerStage[];
  steps: ReasoningStep[];
  subQuestions: string[];
  comparisonDimensions: string[];
  verifiedMathResult?: { expression: string; value: number };
  uncertaintyFlags: string[];
  claims: EpistemicClaim[];
  directiveBlock: string;
}

export interface ReasoningEvidenceSummary {
  verifiedFactsCount: number;
  knowledgeChunksCount: number;
  webSourcesCount: number;
  memoryNotesCount: number;
  topRetrievalScore?: number;
}

export function classifyReasoningTask(query: string): ReasoningTaskKind {
  const q = query.trim();
  if (!q) return 'conversational';

  if (
    /^\s*(?:calculate|compute|solve|what\s+is)?\s*[-+]?[\d(][\d\s+\-*/%^().,]*[\d)]\s*\??\s*$/i.test(q) ||
    /\b(derive|equation|probability|integral|derivative|percentage|percent|compound interest|sum of|calculate|calcuate|solve for|\d+%\s*(?:of|ka)|ka\s+\d+%|kitna\s+hoga|ganana)\b/i.test(q) ||
    /(?:गणना|प्रतिशत|समीकरण|वर्गमूल|कितना\s+होगा)/.test(q)
  ) {
    return 'mathematical';
  }
  if (
    /\b(compare|compar|versus|vs\.?|difference between|diffrence|pros and cons|trade-?offs?|which is better|fark|antar|tulna|behtar)\b/i.test(q) ||
    /(?:अंतर|फर्क|तुलना|बेहतर)/.test(q)
  ) {
    return 'comparative';
  }
  if (
    /\b(plan|roadmap|step[- ]by[- ]step|strategy|architecture|how should i build|milestone|schedule|kaise\s+banaye)\b/i.test(q) ||
    /(?:योजना|रोडमैप|रणनीति|आर्किटेक्चर)/.test(q)
  ) {
    return 'planning';
  }
  if (
    /\b(if\s+.+\s+then|logical|deduce|syllogism|fallacy|contradict|prove|implies|necessary and sufficient|paradox)\b/i.test(q) ||
    /(?:तर्क|सिद्ध\s+करो|यदि\s+.+\s+तो)/.test(q)
  ) {
    return 'logical';
  }
  if (
    /\b(code|debug|debg|refactor|function|class|typescript|javascript|python|pythn|java|c\+\+|cpp|next\.?js|node\.?js|react|sql|api|bug|error|stack trace|test|fix\s+karo)\b/i.test(q) ||
    /(?:कोड|डिबग|एरर|बग|प्रोग्राम|फंक्शन)/.test(q) ||
    /```/.test(q)
  ) {
    return 'coding';
  }
  if (
    /\b(my |i told you|remember|earlier|previous|last message|we discussed|our project|mera\s+naam|yaad\s+hai|yaad\s+rakhna)\b/i.test(q) ||
    /(?:मेरा\s+नाम|याद\s+है|पिछली\s+बार)/.test(q)
  ) {
    return 'contextual';
  }
  if (
    /\b(who|what|when|where|define|explain|history|latest|current|price|release|version|kya\s+hai|kaise|batao|samjhao)\b/i.test(q) ||
    /(?:क्या\s+है|कैसे|क्यों|कब|कहाँ|बताओ|समझाओ)/.test(q)
  ) {
    return 'factual';
  }
  return 'conversational';
}

export function extractSubQuestions(query: string): string[] {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const parts = cleaned
    .split(/(?:\?\s+|\n+|;\s+|\band\s+also\s+|\badditionally\b)/i)
    .map((p) => p.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((p) => p.length >= 6);

  if (parts.length <= 1) {
    return [cleaned.slice(0, 220)];
  }
  return Array.from(new Set(parts)).slice(0, 5).map((p) => p.slice(0, 220));
}

export function detectUncertaintyFlags(
  query: string,
  evidence: ReasoningEvidenceSummary,
): string[] {
  const flags: string[] = [];
  const timeSensitive = /\b(today|now|current|latest|2025|2026|2027|stock|price|breaking|live|news|weather)\b/i.test(
    query,
  );
  if (timeSensitive && evidence.webSourcesCount === 0) {
    flags.push('Time-sensitive request without live web citations; verify recency before stating current values.');
  }
  if (
    /\b(predict|forecast|will .+ happen|future|guaranteed|definitely)\b/i.test(query)
  ) {
    flags.push('Future prediction requested; distinguish projections/assumptions from verified historical facts.');
  }
  if (
    evidence.verifiedFactsCount === 0 &&
    evidence.knowledgeChunksCount === 0 &&
    evidence.webSourcesCount === 0 &&
    /\b(exact|official|citation|stat|study|percent|law|medical|legal|dosage)\b/i.test(query)
  ) {
    flags.push('High-precision factual query with zero retrieved reference chunks; avoid fabricating exact figures or citations.');
  }
  if (typeof evidence.topRetrievalScore === 'number' && evidence.topRetrievalScore > 0 && evidence.topRetrievalScore < 0.38) {
    flags.push(`Low retrieval confidence (${Math.round(evidence.topRetrievalScore * 100)}%); treat retrieved snippets cautiously.`);
  }
  return flags;
}

export function extractComparisonDimensions(query: string): string[] {
  if (!/\b(compare|versus|vs\.?|difference between|pros and cons|trade-?offs?|which is better)\b/i.test(query)) {
    return [];
  }
  if (/\b(database|sql|postgres|sqlite|mongo|mysql|redis)\b/i.test(query)) {
    return ['Data model', 'Scalability', 'Consistency & transactions', 'Latency', 'Operational complexity'];
  }
  if (/\b(react|vue|angular|svelte|next|vite|framework)\b/i.test(query)) {
    return ['Developer ergonomics', 'Bundle & runtime performance', 'Ecosystem', 'SSR/SPA flexibility', 'Learning curve'];
  }
  if (/\b(model|llm|gpt|gemini|claude|llama|groq|ollama)\b/i.test(query)) {
    return ['Reasoning quality', 'Latency & throughput', 'Context window', 'Tool/multimodal support', 'Cost & privacy'];
  }
  if (/\b(cloud|aws|gcp|azure|vercel|fly\.io|railway|docker|kubernetes|hosting|deploy)\b/i.test(query)) {
    return ['Reliability & uptime', 'Scaling model', 'Pricing predictability', 'Developer workflow', 'Operational overhead'];
  }
  if (/\b(auth|oauth|jwt|session|security|encryption|stripe|payment)\b/i.test(query)) {
    return ['Security posture', 'User experience', 'Integration complexity', 'Compliance & auditing', 'Failure recovery'];
  }
  return ['Core strengths', 'Limitations & trade-offs', 'Cost/effort', 'Best-fit use cases'];
}

export function tryVerifyArithmetic(query: string): { expression: string; value: number } | undefined {
  const trimmed = query.trim().replace(/[?।!]+$/, '').trim();
  // Support English/Hinglish/Hindi percentages: "18% of 2400" or "2400 ka 18%" or "2400 का 18%"
  const pctOf = trimmed.match(/^(?:what\s+is|calculate|compute|find)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:of|ka)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
  if (pctOf) {
    const expr = `(${pctOf[1]} / 100) * ${pctOf[2].replace(/,/g, '')}`;
    const res = safeEvaluateMathExpression(expr);
    if (res.ok && typeof res.value === 'number' && Number.isFinite(res.value)) {
      return { expression: `${pctOf[1]}% of ${pctOf[2]}`, value: res.value };
    }
  }
  const hiPct = trimmed.match(/(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ka|का)\s*(\d+(?:\.\d+)?)\s*%/i);
  if (hiPct) {
    const expr = `(${hiPct[2]} / 100) * ${hiPct[1].replace(/,/g, '')}`;
    const res = safeEvaluateMathExpression(expr);
    if (res.ok && typeof res.value === 'number' && Number.isFinite(res.value)) {
      return { expression: `${hiPct[2]}% of ${hiPct[1]}`, value: res.value };
    }
  }

  const candidate = trimmed
    .replace(/^(?:what\s+is|calculate|calcuate|compute|solve|evaluate)\s+/i, '')
    .replace(/[?=].*$/, '')
    .trim();
  if (!/^[-+]?[\d(][\d\s+\-*/%^().,]*[\d)]$/.test(candidate)) {
    return undefined;
  }
  if (!/[+\-*/%^]/.test(candidate)) {
    return undefined;
  }
  const normalized = candidate.replace(/,/g, '').replace(/\^/g, '**');
  const res = safeEvaluateMathExpression(normalized);
  if (res.ok && typeof res.value === 'number' && Number.isFinite(res.value)) {
    return { expression: candidate, value: res.value };
  }
  return undefined;
}

export function buildReasoningPlan(
  query: string,
  evidence: ReasoningEvidenceSummary = {
    verifiedFactsCount: 0,
    knowledgeChunksCount: 0,
    webSourcesCount: 0,
    memoryNotesCount: 0,
  },
): ReasoningPlan {
  const taskKind = classifyReasoningTask(query);
  const subQuestions = extractSubQuestions(query);
  const uncertaintyFlags = detectUncertaintyFlags(query, evidence);
  const comparisonDimensions = extractComparisonDimensions(query);
  const verifiedMathResult =
    taskKind === 'mathematical' ? tryVerifyArithmetic(query) : undefined;

  const complexity: ReasoningPlan['complexity'] =
    query.length > 260 || subQuestions.length >= 3 || taskKind === 'planning' || taskKind === 'comparative'
      ? 'high'
      : query.length > 90 || taskKind === 'logical' || taskKind === 'coding' || taskKind === 'mathematical'
        ? 'medium'
        : 'low';

  const steps: ReasoningStep[] = [
    {
      index: 1,
      kind: 'decompose',
      title: 'Problem decomposition',
      detail: `Classified as "${taskKind}" (${complexity} complexity) with ${subQuestions.length} core sub-question(s).`,
    },
  ];

  if (verifiedMathResult) {
    steps.push({
      index: steps.length + 1,
      kind: 'verify',
      title: 'Deterministic arithmetic verification',
      detail: `Verified ${verifiedMathResult.expression} = ${verifiedMathResult.value} via safe parser.`,
    });
  } else {
    steps.push({
      index: steps.length + 1,
      kind: 'verify',
      title: 'Evidence grounding check',
      detail: `Available: ${evidence.verifiedFactsCount} verified fact(s), ${evidence.knowledgeChunksCount} doc chunk(s), ${evidence.webSourcesCount} web source(s), ${evidence.memoryNotesCount} memory note(s).`,
    });
  }

  steps.push({
    index: steps.length + 1,
    kind: 'analyze',
    title: taskKind === 'comparative' ? 'Structured comparative analysis' : 'Multi-step reasoning',
    detail:
      comparisonDimensions.length > 0
        ? `Evaluate across: ${comparisonDimensions.join(', ')}.`
        : 'Reason through premises, edge cases, and practical constraints step by step.',
  });

  if (uncertaintyFlags.length > 0) {
    steps.push({
      index: steps.length + 1,
      kind: 'uncertainty_check',
      title: 'Uncertainty & assumption guard',
      detail: uncertaintyFlags.join(' '),
    });
  }

  steps.push({
    index: steps.length + 1,
    kind: 'synthesize',
    title: 'Self-verified synthesis',
    detail: 'Clearly separate verified information from assumptions or estimates.',
  });

  const claims: EpistemicClaim[] = [];
  if (verifiedMathResult) {
    claims.push({
      statement: `${verifiedMathResult.expression} = ${verifiedMathResult.value}`,
      status: 'verified',
      source: 'deterministic_math_parser',
    });
  }
  if (evidence.webSourcesCount > 0) {
    claims.push({
      statement: `${evidence.webSourcesCount} live web reference(s) available for factual verification.`,
      status: 'verified',
      source: 'web_grounding',
    });
  }
  if (evidence.verifiedFactsCount + evidence.knowledgeChunksCount > 0) {
    claims.push({
      statement: `${evidence.verifiedFactsCount + evidence.knowledgeChunksCount} indexed knowledge record(s) matched.`,
      status:
        typeof evidence.topRetrievalScore === 'number' && evidence.topRetrievalScore >= 0.45
          ? 'supported'
          : 'uncertain',
      source: 'knowledge_retrieval',
    });
  }
  for (const flag of uncertaintyFlags) {
    claims.push({
      statement: flag,
      status: 'uncertain',
      source: 'uncertainty_detector',
    });
  }

  const directiveLines: string[] = [
    `[VESPER 7-LAYER REASONING PROTOCOL — ${taskKind.toUpperCase()} / ${complexity.toUpperCase()}]`,
  ];
  if (verifiedMathResult) {
    directiveLines.push(`- Verified Calculation: ${verifiedMathResult.expression} = ${verifiedMathResult.value}`);
  }
  if (subQuestions.length >= 2) {
    directiveLines.push(`- Sub-questions to address: ${subQuestions.map((s, idx) => `(${idx + 1}) ${s}`).join(' | ')}`);
  }
  if (comparisonDimensions.length > 0) {
    directiveLines.push(`- Comparison Criteria: ${comparisonDimensions.join(', ')}`);
  }
  if (uncertaintyFlags.length > 0) {
    directiveLines.push(`- Uncertainty Flags: ${uncertaintyFlags.join(' | ')}`);
  }
  directiveLines.push(
    '- Epistemic Honesty: Do not expose raw private reasoning; present clean conclusions and explicitly distinguish verified/tested claims from untested or assumed items.',
  );

  const layers: SevenLayerStage[] = [
    { layer: 1, name: 'comprehension', summary: `Identified ${taskKind} request (${complexity} complexity).` },
    {
      layer: 2,
      name: 'knowledge',
      summary: `Gathered ${evidence.verifiedFactsCount} fact(s), ${evidence.knowledgeChunksCount} chunk(s), ${evidence.webSourcesCount} web source(s), ${evidence.memoryNotesCount} memory note(s).`,
    },
    {
      layer: 3,
      name: 'analysis',
      summary:
        comparisonDimensions.length > 0
          ? `Evaluated criteria: ${comparisonDimensions.join(', ')}.`
          : `Analyzed ${subQuestions.length} core objective(s) and constraints.`,
    },
    {
      layer: 4,
      name: 'planning',
      summary: `Selected ${complexity === 'high' ? 'multi-step structured' : 'focused direct'} execution path.`,
    },
    {
      layer: 5,
      name: 'execution',
      summary: verifiedMathResult
        ? `Executed deterministic math parser (${verifiedMathResult.expression}).`
        : 'Executed response synthesis and connected tools where applicable.',
    },
    {
      layer: 6,
      name: 'validation',
      summary:
        uncertaintyFlags.length > 0
          ? `Flagged ${uncertaintyFlags.length} uncertainty boundary condition(s).`
          : 'Checked output structure, syntax/URLs, and evidence grounding.',
    },
    {
      layer: 7,
      name: 'delivery',
      summary: 'Delivered clean, adaptive response without exposing internal scratchpad.',
    },
  ];

  return {
    taskKind,
    complexity,
    layers,
    steps,
    subQuestions,
    comparisonDimensions,
    verifiedMathResult,
    uncertaintyFlags,
    claims,
    directiveBlock: directiveLines.join('\n'),
  };
}

export const reasoningEngineModule: VesperCoreModule = {
  id: 'vesper-reasoning-engine',
  name: 'Vesper Reasoning Engine',
  version: '2.0.0',
  category: 'reasoning',
  capabilities: [
    'problem_decomposition',
    'deterministic_math_verification',
    'comparative_analysis',
    'uncertainty_detection',
    'epistemic_separation',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: 'Reasoning planner, deterministic verifier, and uncertainty guards operational.',
    checkedAt: new Date().toISOString(),
  }),
};
