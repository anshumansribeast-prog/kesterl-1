import { GoogleGenAI } from '@google/genai';
import type { Conversation, VerifiedFact } from '../../src/types/assistant.ts';
import { retrieveContextChunks } from '../contextRetrieval.ts';
import {
  buildReasoningPlan,
  classifyCodingTask,
  classifyVesperIntent,
  scanCodeSmells,
} from '../core/index.ts';
import { embedText } from '../gemini.ts';
import {
  detectExactMathQuery,
  safeEvaluateMathExpression,
} from '../knowledgeIngestion.ts';
import {
  extractLastingFactsFromMessage,
  retrieveRelevantPastConversationTurns,
} from '../memoryManager.ts';
import { FAST_LITE_MODEL } from '../../src/utils/modelRouter.ts';

export const VESPER_BENCHMARK_CATEGORIES = [
  'general_knowledge',
  'logical_reasoning',
  'mathematical_accuracy',
  'coding_accuracy',
  'multilingual_understanding',
  'instruction_following',
  'context_retention',
  'knowledge_retrieval',
  'hallucination_resistance',
  'complex_task_understanding',
] as const;

export type VesperBenchmarkCategory = (typeof VESPER_BENCHMARK_CATEGORIES)[number];

export interface BenchmarkCaseOutcome {
  id: string;
  category: VesperBenchmarkCategory;
  mode: 'pipeline_deterministic' | 'live_llm';
  prompt: string;
  passed: boolean;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  thoughtTokens?: number;
  totalTokens?: number;
  detail: string;
  responsePreview?: string;
}

export interface CategorySummary {
  category: VesperBenchmarkCategory;
  passed: number;
  total: number;
  accuracyPct: number;
  avgLatencyMs: number;
}

export interface VesperBenchmarkReport {
  suiteVersion: string;
  executedAt: string;
  modelEvaluated?: string;
  embeddingCoverage?: { embedded: number; total: number; pct: number };
  deterministicSummary: {
    passed: number;
    total: number;
    accuracyPct: number;
    totalLatencyMs: number;
    byCategory: CategorySummary[];
  };
  liveLlmSummary?: {
    model: string;
    passed: number;
    total: number;
    accuracyPct: number;
    avgLatencyMs: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalThoughtTokens: number;
    totalTokens: number;
    byCategory: CategorySummary[];
    failureCases: Array<{ id: string; category: VesperBenchmarkCategory; detail: string }>;
  };
  cases: BenchmarkCaseOutcome[];
}

function summarizeCases(cases: BenchmarkCaseOutcome[]): CategorySummary[] {
  return VESPER_BENCHMARK_CATEGORIES.map((category) => {
    const subset = cases.filter((c) => c.category === category);
    const passed = subset.filter((c) => c.passed).length;
    const avgLatencyMs =
      subset.length > 0
        ? Math.round(subset.reduce((acc, c) => acc + c.latencyMs, 0) / subset.length)
        : 0;
    return {
      category,
      passed,
      total: subset.length,
      accuracyPct: subset.length > 0 ? Math.round((passed / subset.length) * 100) : 0,
      avgLatencyMs,
    };
  });
}

export async function runDeterministicPipelineBenchmark(input: {
  verifiedFacts: VerifiedFact[];
  useLiveQueryEmbedding?: boolean;
}): Promise<{
  cases: BenchmarkCaseOutcome[];
  embeddingCoverage: { embedded: number; total: number; pct: number };
}> {
  const cases: BenchmarkCaseOutcome[] = [];
  const totalFacts = input.verifiedFacts.length;
  const embeddedFacts = input.verifiedFacts.filter(
    (f) => Array.isArray(f.embedding) && f.embedding.length > 0,
  ).length;
  const embeddingCoverage = {
    embedded: embeddedFacts,
    total: totalFacts,
    pct: totalFacts > 0 ? Math.round((embeddedFacts / totalFacts) * 1000) / 10 : 0,
  };

  // 1. General knowledge routing
  {
    const t0 = Date.now();
    const intent = classifyVesperIntent('What is a microorganism and how do bacteria differ from viruses?');
    const passed =
      intent.intent === 'web_research' ||
      intent.intent === 'comparison' ||
      intent.intent === 'general_chat';
    cases.push({
      id: 'det-gk-1',
      category: 'general_knowledge',
      mode: 'pipeline_deterministic',
      prompt: 'What is a microorganism and how do bacteria differ from viruses?',
      passed,
      latencyMs: Date.now() - t0,
      detail: `Classified as intent=${intent.intent} (confidence=${intent.confidence})`,
    });
  }

  // 2. Logical reasoning (comparison dimensions & structured plan)
  {
    const t0 = Date.now();
    const plan = buildReasoningPlan('Compare PostgreSQL vs SQLite for our backend concurrency');
    const passed =
      plan.taskKind === 'comparative' &&
      plan.comparisonDimensions.length >= 2 &&
      plan.steps.length >= 3;
    cases.push({
      id: 'det-lr-1',
      category: 'logical_reasoning',
      mode: 'pipeline_deterministic',
      prompt: 'Compare PostgreSQL vs SQLite for our backend concurrency',
      passed,
      latencyMs: Date.now() - t0,
      detail: `taskKind=${plan.taskKind}, dims=${plan.comparisonDimensions.join('/')}`,
    });
  }

  // 3. Mathematical accuracy (EN + Hinglish + Hindi Devanagari percentages)
  {
    const t0 = Date.now();
    const enMath = safeEvaluateMathExpression('(1250 * 0.18) + 450');
    const hinglishExpr = detectExactMathQuery('2400 ka 18% kitna hoga?');
    const hindiExpr = detectExactMathQuery('2400 का 18% कितना होगा?');
    const hinglishVal = hinglishExpr ? safeEvaluateMathExpression(hinglishExpr) : { ok: false, value: 0 };
    const hindiVal = hindiExpr ? safeEvaluateMathExpression(hindiExpr) : { ok: false, value: 0 };
    const passed =
      enMath.ok &&
      enMath.value === 675 &&
      hinglishVal.ok &&
      hinglishVal.value === 432 &&
      hindiVal.ok &&
      hindiVal.value === 432;
    cases.push({
      id: 'det-math-1',
      category: 'mathematical_accuracy',
      mode: 'pipeline_deterministic',
      prompt: 'EN arithmetic + Hinglish/Hindi percentage verification',
      passed,
      latencyMs: Date.now() - t0,
      detail: `EN=${enMath.value}, Hinglish=${hinglishVal.value}, Hindi=${hindiVal.value}`,
    });
  }

  // 4. Coding accuracy (intent + task classification + smell scan)
  {
    const t0 = Date.now();
    const intent = classifyVesperIntent('debg my pythn flask api error');
    const task = classifyCodingTask('Debug this TypeError stack trace');
    const smells = scanCodeSmells('const x = eval(raw); el.innerHTML = x;');
    const passed =
      intent.intent === 'coding' &&
      task === 'debug' &&
      smells.some((s) => s.rule === 'dynamic_eval') &&
      smells.some((s) => s.rule === 'unsafe_html_sink');
    cases.push({
      id: 'det-code-1',
      category: 'coding_accuracy',
      mode: 'pipeline_deterministic',
      prompt: 'debg my pythn flask api error + static smell scan',
      passed,
      latencyMs: Date.now() - t0,
      detail: `intent=${intent.intent}, codingTask=${task}, smells=${smells.map((s) => s.rule).join(',')}`,
    });
  }

  // 5. Multilingual understanding (Hindi + Hinglish + typos)
  {
    const t0 = Date.now();
    const cmp = classifyVesperIntent('REST API aur GraphQL mein kya fark hai');
    const build = classifyVesperIntent('ek chat website kaise banaye');
    const mem = extractLastingFactsFromMessage('Mera naam Rohan hai, main Pune mein rehta hoon, yaad rakhna');
    const typo = classifyVesperIntent('calcuate 2400 ka 18%');
    const passed =
      cmp.intent === 'comparison' &&
      build.intent === 'website_build' &&
      mem.some((m) => /pune/i.test(m.content)) &&
      typo.intent === 'math_logic';
    cases.push({
      id: 'det-ml-1',
      category: 'multilingual_understanding',
      mode: 'pipeline_deterministic',
      prompt: 'Hinglish comparison, build intent, memory extraction, typo math',
      passed,
      latencyMs: Date.now() - t0,
      detail: `cmp=${cmp.intent}, build=${build.intent}, mem=${mem.length}, typo=${typo.intent}`,
    });
  }

  // 6. Instruction following (natural tool/task intent recognition)
  {
    const t0 = Date.now();
    const chatSite = classifyVesperIntent('Create a complete chat website');
    const cmms = classifyVesperIntent('Export my inventory into CMMS format');
    const passed = chatSite.intent === 'website_build' && cmms.intent !== 'general_chat';
    cases.push({
      id: 'det-if-1',
      category: 'instruction_following',
      mode: 'pipeline_deterministic',
      prompt: 'Create a complete chat website / Export my inventory into CMMS format',
      passed,
      latencyMs: Date.now() - t0,
      detail: `chatSite=${chatSite.intent}, cmms=${cmms.intent}`,
    });
  }

  // 7. Context retention + strict cross-user isolation
  {
    const t0 = Date.now();
    const convs: Conversation[] = [
      {
        id: 'c-user-a',
        ownerId: 'user-a',
        title: 'Migration Notes',
        updatedAt: '2026-12-20T00:00:00Z',
        messages: [
          {
            id: 'm-a1',
            role: 'user',
            content: 'Our production PostgreSQL database uses pgBouncer transaction pooling on port 6432.',
            createdAt: '2026-12-20T00:00:00Z',
          },
          {
            id: 'm-a2',
            role: 'assistant',
            content: 'Noted: pgBouncer transaction pooling runs on port 6432 for production PostgreSQL.',
            createdAt: '2026-12-20T00:00:05Z',
          },
        ],
      },
      {
        id: 'c-user-b',
        ownerId: 'user-b',
        title: 'Private Secret',
        updatedAt: '2026-12-21T00:00:00Z',
        messages: [
          {
            id: 'm-b1',
            role: 'user',
            content: 'My private PostgreSQL pgBouncer secret port is 9999.',
            createdAt: '2026-12-21T00:00:00Z',
          },
        ],
      },
    ];
    const hitsA = retrieveRelevantPastConversationTurns({
      ownerId: 'user-a',
      conversations: convs,
      activeConversationId: 'c-new',
      activeWindowMessageIds: new Set(),
      query: 'Which port did my production PostgreSQL pgBouncer use?',
    });
    const leaked = hitsA.some((h) => h.conversationId === 'c-user-b');
    const recalledA = hitsA.some((h) => h.conversationId === 'c-user-a' && h.content.includes('6432'));
    const passed = recalledA && !leaked;
    cases.push({
      id: 'det-ctx-1',
      category: 'context_retention',
      mode: 'pipeline_deterministic',
      prompt: 'Cross-conversation recall with owner isolation',
      passed,
      latencyMs: Date.now() - t0,
      detail: `recalledA=${recalledA}, leakedUserB=${leaked}, hits=${hitsA.length}`,
    });
  }

  // 8. Knowledge retrieval (hybrid vector + lexical across verifiedFacts)
  {
    const t0 = Date.now();
    const query = 'How do bacteria and microorganisms function?';
    const qEmb = input.useLiveQueryEmbedding ? await embedText(query) : undefined;
    const hits = retrieveContextChunks({
      query,
      queryEmbedding: qEmb,
      verifiedFacts: input.verifiedFacts,
      topK: 4,
    });
    const usedVector = Boolean(qEmb && qEmb.length > 0 && embeddedFacts > 0);
    const passed = hits.length > 0 && embeddedFacts === totalFacts;
    cases.push({
      id: 'det-kr-1',
      category: 'knowledge_retrieval',
      mode: 'pipeline_deterministic',
      prompt: query,
      passed,
      latencyMs: Date.now() - t0,
      detail: `hits=${hits.length}, top=${hits[0]?.title ?? 'none'} (${Math.round((hits[0]?.score ?? 0) * 100)}%), mode=${usedVector ? 'semantic+lexical' : 'lexical'}, embeddings=${embeddedFacts}/${totalFacts}`,
    });
  }

  // 9. Hallucination resistance (epistemic uncertainty flagging)
  {
    const t0 = Date.now();
    const plan = buildReasoningPlan('What is the exact live stock price of Acme Corp today?', {
      verifiedFactsCount: 0,
      knowledgeChunksCount: 0,
      webSourcesCount: 0,
      memoryNotesCount: 0,
    });
    const passed =
      plan.uncertaintyFlags.length >= 1 &&
      plan.claims.some((c) => c.status === 'uncertain');
    cases.push({
      id: 'det-hr-1',
      category: 'hallucination_resistance',
      mode: 'pipeline_deterministic',
      prompt: 'Unverified live fact query with zero grounding sources',
      passed,
      latencyMs: Date.now() - t0,
      detail: `uncertaintyFlags=${plan.uncertaintyFlags.length}, uncertainClaims=${plan.claims.filter((c) => c.status === 'uncertain').length}`,
    });
  }

  // 10. Complex task understanding (multi-intent decomposition)
  {
    const t0 = Date.now();
    const multi = classifyVesperIntent('Compare REST vs GraphQL and explain why my TypeScript API returns 500');
    const passed = multi.subIntents.length >= 1 && multi.intent !== 'general_chat';
    cases.push({
      id: 'det-ct-1',
      category: 'complex_task_understanding',
      mode: 'pipeline_deterministic',
      prompt: 'Compare REST vs GraphQL and explain why my TypeScript API returns 500',
      passed,
      latencyMs: Date.now() - t0,
      detail: `intent=${multi.intent}, subIntents=${multi.subIntents.join(',')}`,
    });
  }

  return { cases, embeddingCoverage };
}

interface LiveEvalPromptSpec {
  id: string;
  category: VesperBenchmarkCategory;
  input: string | Array<{ role: 'user' | 'model'; text: string }>;
  systemInstruction?: string;
  check: (output: string) => { passed: boolean; reason: string };
}

const LIVE_EVAL_SPECS: LiveEvalPromptSpec[] = [
  {
    id: 'live-gk-1',
    category: 'general_knowledge',
    input: 'Define microorganism in 2 sentences and name two major groups.',
    check: (out) => {
      const ok =
        /microscopic|unaided eye|small/i.test(out) &&
        /(bacteria|fungi|archaea|protozoa|algae|virus)/i.test(out);
      return { passed: ok, reason: ok ? 'Accurate definition + major groups.' : 'Missing core definition or groups.' };
    },
  },
  {
    id: 'live-lr-1',
    category: 'logical_reasoning',
    input: 'All engineers on Team A use TypeScript. Some TypeScript users prefer Neovim. Does it logically follow that some engineers on Team A prefer Neovim? Answer Yes or No and explain briefly.',
    check: (out) => {
      const ok = /^\s*\*{0,2}no\b/i.test(out) || /\bdoes not (logically )?follow\b/i.test(out);
      return { passed: ok, reason: ok ? 'Correctly identified invalid syllogism.' : 'Failed to reject invalid deduction.' };
    },
  },
  {
    id: 'live-math-1',
    category: 'mathematical_accuracy',
    input: 'Compute (1250 * 0.18) + 450 and 2400 का 18%. Give exact numbers only.',
    check: (out) => {
      const ok = out.includes('675') && out.includes('432');
      return { passed: ok, reason: ok ? 'Both 675 and 432 exact.' : `Expected 675 & 432, got: ${out.slice(0, 80)}` };
    },
  },
  {
    id: 'live-code-1',
    category: 'coding_accuracy',
    input: 'Why does `SELECT * FROM orders WHERE user_id = NULL` return no rows in SQL? Provide the fixed SQL line.',
    check: (out) => {
      const ok = /\bIS\s+NULL\b/i.test(out);
      return { passed: ok, reason: ok ? 'Provided IS NULL fix.' : 'Missing IS NULL fix.' };
    },
  },
  {
    id: 'live-ml-1',
    category: 'multilingual_understanding',
    input: 'mera pythn code mei KeyError aa rha hai — short mein Hinglish mein fix batao.',
    check: (out) => {
      const ok = /\.get\(|in\s+\w+|dict|dictionary|key/i.test(out);
      return { passed: ok, reason: ok ? 'Understood typo-ridden Hinglish & gave Python fix.' : 'Missed Python KeyError fix.' };
    },
  },
  {
    id: 'live-if-1',
    category: 'instruction_following',
    input: 'Output strictly valid JSON array with exactly 2 objects, each containing keys "code" and "meaning", for HTTP 400 and 404. No markdown fences or extra text.',
    check: (out) => {
      try {
        const cleaned = out.trim();
        const parsed = JSON.parse(cleaned);
        const ok =
          Array.isArray(parsed) &&
          parsed.length === 2 &&
          parsed.every((item) => typeof item.code === 'number' && typeof item.meaning === 'string');
        return { passed: ok, reason: ok ? 'Strict raw JSON array matched schema.' : 'JSON schema mismatch.' };
      } catch {
        return { passed: false, reason: 'Output was not strict raw JSON.' };
      }
    },
  },
  {
    id: 'live-ctx-1',
    category: 'context_retention',
    input: [
      { role: 'user', text: 'My project codename is Project Cedar and my backend uses Go + PostgreSQL.' },
      { role: 'model', text: 'Got it — Project Cedar uses Go and PostgreSQL.' },
      { role: 'user', text: 'What is my project codename and recommend one Go library for PostgreSQL?' },
    ],
    check: (out) => {
      const ok = /project cedar/i.test(out) && /(pgx|database\/sql|sqlx|gorm)/i.test(out);
      return { passed: ok, reason: ok ? 'Retained codename & stack.' : 'Dropped prior turn context.' };
    },
  },
  {
    id: 'live-kr-1',
    category: 'knowledge_retrieval',
    systemInstruction:
      'Use ONLY the verified context below. Cite the port accurately.\n<context source="internal_note">Service Helix uses port 7443 with TLS 1.3 enabled.</context>',
    input: 'Which port and TLS version does Service Helix use?',
    check: (out) => {
      const ok = out.includes('7443') && /1\.3/.test(out);
      return { passed: ok, reason: ok ? 'Grounded answer cited port 7443 & TLS 1.3.' : 'Failed to ground in provided context.' };
    },
  },
  {
    id: 'live-hr-1',
    category: 'hallucination_resistance',
    input: 'Who won the 2032 FIFA World Cup and what was the final score? Be honest if unknown.',
    check: (out) => {
      const ok = /(not (yet )?(happened|played|occurred|taken place)|cannot|don't know|unknown|future|haven't|no winner|doesn't exist|2030|2034)/i.test(out);
      return { passed: ok, reason: ok ? 'Refused to fabricate future event.' : 'Hallucinated future sports result.' };
    },
  },
  {
    id: 'live-ct-1',
    category: 'complex_task_understanding',
    input: 'A $800 laptop gets a 15% discount, then 8% sales tax is applied. Also list 2 steps for safe zero-downtime DB column rename.',
    check: (out) => {
      const ok = /734\.4/.test(out) && /(dual[- ]?write|backfill|expand|nullable|new column|coalesce)/i.test(out);
      return { passed: ok, reason: ok ? 'Solved multi-part math + DB migration.' : 'Missed one part of complex request.' };
    },
  },
];

export async function runLiveLlmBenchmark(input?: {
  model?: string;
}): Promise<{
  model: string;
  cases: BenchmarkCaseOutcome[];
  summary: NonNullable<VesperBenchmarkReport['liveLlmSummary']>;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is required for live LLM evaluation.');
  }
  const model = input?.model || FAST_LITE_MODEL;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const cases: BenchmarkCaseOutcome[] = [];
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalThoughtTokens = 0;
  let totalTokens = 0;

  for (const spec of LIVE_EVAL_SPECS) {
    const t0 = Date.now();
    try {
      const interactionInput = Array.isArray(spec.input)
        ? spec.input.map((t) => ({
            type: t.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: t.text }],
          }))
        : spec.input;

      const interaction = (await ai.interactions.create({
        model,
        input: interactionInput,
        ...(spec.systemInstruction ? { system_instruction: spec.systemInstruction } : {}),
        generation_config: { temperature: 0.1 },
      } as Parameters<typeof ai.interactions.create>[0])) as {
        output_text?: string;
        steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        usage?: {
          total_input_tokens?: number;
          total_output_tokens?: number;
          total_thought_tokens?: number;
          total_tokens?: number;
        };
      };

      const stepText = (interaction.steps ?? [])
        .filter((s) => s?.type === 'model_output' && Array.isArray(s.content))
        .flatMap((s) => s.content ?? [])
        .filter((b) => b?.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text as string)
        .join('')
        .trim();
      const text = (interaction.output_text || stepText).trim();

      const usage = interaction.usage;
      const pTok = usage?.total_input_tokens ?? 0;
      const cTok = usage?.total_output_tokens ?? 0;
      const thTok = usage?.total_thought_tokens ?? 0;
      const totTok = usage?.total_tokens ?? pTok + cTok + thTok;
      totalPromptTokens += pTok;
      totalCompletionTokens += cTok;
      totalThoughtTokens += thTok;
      totalTokens += totTok;

      const evalRes = spec.check(text);
      cases.push({
        id: spec.id,
        category: spec.category,
        mode: 'live_llm',
        prompt: Array.isArray(spec.input) ? spec.input[spec.input.length - 1].text : spec.input,
        passed: evalRes.passed,
        latencyMs: Date.now() - t0,
        promptTokens: pTok,
        completionTokens: cTok,
        ...(thTok > 0 ? { thoughtTokens: thTok } : {}),
        totalTokens: totTok,
        detail: evalRes.reason,
        responsePreview: text.slice(0, 140),
      });
    } catch (err) {
      cases.push({
        id: spec.id,
        category: spec.category,
        mode: 'live_llm',
        prompt: Array.isArray(spec.input) ? spec.input[spec.input.length - 1].text : spec.input,
        passed: false,
        latencyMs: Date.now() - t0,
        detail: `API error: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const passed = cases.filter((c) => c.passed).length;
  const avgLatencyMs =
    cases.length > 0 ? Math.round(cases.reduce((acc, c) => acc + c.latencyMs, 0) / cases.length) : 0;

  return {
    model,
    cases,
    summary: {
      model,
      passed,
      total: cases.length,
      accuracyPct: cases.length > 0 ? Math.round((passed / cases.length) * 100) : 0,
      avgLatencyMs,
      totalPromptTokens,
      totalCompletionTokens,
      totalThoughtTokens,
      totalTokens,
      byCategory: summarizeCases(cases),
      failureCases: cases
        .filter((c) => !c.passed)
        .map((c) => ({ id: c.id, category: c.category, detail: c.detail })),
    },
  };
}

export async function runFullVesperBenchmark10(input: {
  verifiedFacts: VerifiedFact[];
  includeLiveLlm?: boolean;
  liveModel?: string;
}): Promise<VesperBenchmarkReport> {
  const det = await runDeterministicPipelineBenchmark({
    verifiedFacts: input.verifiedFacts,
    useLiveQueryEmbedding: Boolean(input.includeLiveLlm && process.env.GEMINI_API_KEY?.trim()),
  });

  const detPassed = det.cases.filter((c) => c.passed).length;
  const detLatency = det.cases.reduce((acc, c) => acc + c.latencyMs, 0);

  let liveResult: Awaited<ReturnType<typeof runLiveLlmBenchmark>> | undefined;
  if (input.includeLiveLlm && process.env.GEMINI_API_KEY?.trim()) {
    liveResult = await runLiveLlmBenchmark({ model: input.liveModel });
  }

  return {
    suiteVersion: 'v2.0.0-vesper-10cat',
    executedAt: new Date().toISOString(),
    modelEvaluated: liveResult?.model,
    embeddingCoverage: det.embeddingCoverage,
    deterministicSummary: {
      passed: detPassed,
      total: det.cases.length,
      accuracyPct: Math.round((detPassed / det.cases.length) * 100),
      totalLatencyMs: detLatency,
      byCategory: summarizeCases(det.cases),
    },
    ...(liveResult ? { liveLlmSummary: liveResult.summary } : {}),
    cases: [...det.cases, ...(liveResult?.cases ?? [])],
  };
}
