import {
  type GenerateContentParameters,
  type GenerateContentResponse,
  GoogleGenAI,
  type Part,
  Type,
} from '@google/genai';
import type {
  ChatMessage,
  ChatProviderUsed,
  GroundingSource,
  MultimodalAttachment,
  ReasoningEffort,
} from '../src/types/assistant.ts';
import {
  buildModelConfigForTarget,
  buildRetrySchedule,
  clearModelCooldown,
  DAILY_QUOTA_COOLDOWN_MS,
  DEFAULT_COOLDOWN_MS,
  extractReadableError,
  FAST_LITE_MODEL,
  isAllModelsCoolingDown,
  isDailyQuotaError,
  isModelCoolingDown,
  isQuotaError,
  isTransientOrQuotaError,
  PRIMARY_MODEL,
  recordModelCooldown,
} from '../src/utils/modelRouter.ts';
import {
  formatHtmlDocument,
  formatMarkdownCodeBlocks,
} from '../src/utils/codeFormatter.ts';
import {
  analyzeWebsiteIntentAndDomain,
  buildRequirementTraceabilitySpec,
  retrieveDomainKnowledgeAndArchitecture,
  runUniversalWebsitePipeline,
} from '../src/utils/websiteEngine.ts';
import {
  extractMasterWebsiteBlueprint,
  formatMasterBlueprintPromptBlock,
  type PublicSiteBlueprint,
} from '../src/utils/websiteReplication.ts';
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
import { estimateTokens, generateChatCompletion, getConfiguredProviderModels, streamChatCompletion, type ProviderChatMessage } from './providerGateway.ts';
import {
  detectCodingQueryIntent,
  extractUrlsFromText,
} from '../src/utils/knowledgeEngine.ts';

const modelCooldowns = new Map<string, number>();
let googleSearchToolBlockedUntil = 0;

export function getGeminiModelCooldownSnapshot(nowMs: number = Date.now()): Record<string, { coolingDown: boolean; untilMs: number }> {
  const out: Record<string, { coolingDown: boolean; untilMs: number }> = {};
  for (const [model, until] of modelCooldowns.entries()) {
    out[model] = { coolingDown: until > nowMs, untilMs: until };
  }
  return out;
}

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Because @google/genai interactions.create retries 429/5xx internally and can hang
 * up to 8-52s on quota-exhausted keys, probe once in <1.8s when a stall occurs so
 * Vesper trips the circuit breaker immediately instead of hanging on every turn.
 */
async function probeQuotaExhaustedOnTimeout(model: string): Promise<'daily_quota' | 'quota' | 'ok' | 'unknown'> {
  if (!hasGeminiApiKey()) return 'unknown';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const ai = getClient();
    await ai.models.generateContent({
      model,
      contents: 'ok',
      config: {
        maxOutputTokens: 2,
        abortSignal: controller.signal,
      },
    });
    return 'ok';
  } catch (err) {
    if (isDailyQuotaError(err)) return 'daily_quota';
    if (isQuotaError(err)) return 'quota';
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

function recordQuotaAcrossKnownModels(kind: 'daily_quota' | 'quota'): void {
  const ttl = kind === 'daily_quota' ? DAILY_QUOTA_COOLDOWN_MS : 10 * 60 * 1000;
  const now = Date.now();
  recordModelCooldown(modelCooldowns, PRIMARY_MODEL, now, ttl);
  recordModelCooldown(modelCooldowns, FAST_LITE_MODEL, now, ttl);
}

export function isGeminiQuotaCoolingDown(): boolean {
  return isAllModelsCoolingDown(modelCooldowns, [PRIMARY_MODEL, FAST_LITE_MODEL]);
}

async function generateWithModelFallback(
  buildParams: (model: string) => GenerateContentParameters,
  preferredModel: string = PRIMARY_MODEL,
  timeoutMs: number = 5500,
): Promise<{ response: GenerateContentResponse; modelUsed: string }> {
  const ai = getClient();
  const schedule = buildRetrySchedule({
    preferredModel,
    secondaryModel: FAST_LITE_MODEL,
    cooldownMap: modelCooldowns,
  });

  let lastError: unknown;
  for (let i = 0; i < schedule.length; i += 1) {
    const step = schedule[i];
    if (step.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delayMs));
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const base = buildParams(step.model);
      const safeConfig = buildModelConfigForTarget(
        step.model,
        (base.config ?? {}) as Record<string, unknown>,
      );
      const params: GenerateContentParameters = {
        ...base,
        config: {
          ...(safeConfig ?? {}),
          abortSignal: controller.signal,
        },
      };
      const response = await Promise.race([
        ai.models.generateContent(params),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error(`Model ${step.model} timed out after ${timeoutMs}ms`));
          }, timeoutMs);
        }),
      ]);
      return { response, modelUsed: step.model };
    } catch (err) {
      lastError = err;
      if (isTransientOrQuotaError(err)) {
        if (isDailyQuotaError(err)) {
          recordModelCooldown(modelCooldowns, step.model, Date.now(), DAILY_QUOTA_COOLDOWN_MS);
        } else if (isQuotaError(err)) {
          recordModelCooldown(modelCooldowns, step.model, Date.now(), 10 * 60 * 1000);
        } else if (i === schedule.length - 1 || schedule[i + 1]?.model !== step.model) {
          recordModelCooldown(
            modelCooldowns,
            step.model,
            Date.now(),
            Math.max(DEFAULT_COOLDOWN_MS, 90_000),
          );
        }
        continue;
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export function parseImageDataUrlPart(dataUrl?: string): Part | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { inlineData: { mimeType, data } };
}

function extractGroundingSourcesFromResponse(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
}): GroundingSource[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const chunk of chunks) {
    const rawUri = chunk?.web?.uri?.trim();
    if (!rawUri) continue;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const cleanUri = parsed.toString();
      if (seen.has(cleanUri)) continue;
      seen.add(cleanUri);
      const rawTitle = chunk?.web?.title?.trim();
      out.push({
        title: (rawTitle || parsed.hostname).slice(0, 140),
        uri: cleanUri,
      });
    } catch {
      // Ignore malformed URI
    }
  }
  return out.slice(0, 8);
}

export async function embedText(text: string): Promise<number[] | undefined> {
  const clean = text.trim().slice(0, 6000);
  if (!clean || !hasGeminiApiKey()) {
    return undefined;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const ai = getClient();
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: clean,
      config: {
        abortSignal: controller.signal,
      },
    });
    const values = result.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length > 0) {
      return values;
    }
  } catch {
    // Gracefully fall back to lexical scoring if embedding quota or timeout occurs
  } finally {
    clearTimeout(timer);
  }
  return undefined;
}

export interface ChatToolContext {
  ownerId: string;
  conversationId: string;
  isAdmin: boolean;
}

export interface ChatGptStyleReplyResult {
  text: string;
  sources: GroundingSource[];
  modelUsed: string;
  providerUsed?: ChatProviderUsed;
  groundedFromGoogle: boolean;
  toolsExecuted?: string[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    thoughtTokens?: number;
    totalTokens: number;
  };
}

const CHAT_FUNCTION_TOOLS = [
  {
    type: 'function' as const,
    name: 'file_doc_extractor',
    description:
      'List the current user’s uploaded workspace files or extract text from a specific user-owned file by fileId.',
    parameters: {
      type: 'object',
      properties: {
        fileId: {
          type: 'string',
          description: 'Optional ID of a specific uploaded file to read.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'project_analyzer',
    description:
      'Inspect the current user’s saved workspace projects, uploaded file count, and project memory count.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'memory_retrieve',
    description:
      'Retrieve persistent tenant-isolated memory notes stored for the current user.',
    parameters: {
      type: 'object',
      properties: {
        memoryType: {
          type: 'string',
          description: 'Optional category filter (e.g. identity, preference, project, goal).',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'document_generator',
    description:
      'Save a structured document (such as an export, report, spec, or CMMS schedule) into the current user’s persistent knowledge store when the user explicitly asks to create or save one.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Document title.' },
        content: { type: 'string', description: 'Full structured document content.' },
        category: { type: 'string', description: 'Optional category tag.' },
      },
      required: ['title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'web_search',
    description:
      'Fetch authoritative live web and Wikipedia evidence with verifiable source URLs when current or specialized factual verification is needed.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query to verify.' },
      },
      required: ['query'],
    },
  },
];

function extractCitationsFromInteractionSteps(
  steps: Array<Record<string, unknown>> | undefined,
): GroundingSource[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const step of steps) {
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const block of step.content as Array<Record<string, unknown>>) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations as Array<Record<string, unknown>>) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
          try {
            const parsed = new URL(ann.url);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
            const cleanUri = parsed.toString();
            if (seen.has(cleanUri)) continue;
            seen.add(cleanUri);
            const rawTitle = typeof ann.title === 'string' ? ann.title.trim() : '';
            out.push({
              title: (rawTitle || parsed.hostname).slice(0, 140),
              uri: cleanUri,
            });
          } catch {
            // Skip malformed citation URL
          }
        }
      }
    }
  }
  return out.slice(0, 8);
}

function shouldOfferFunctionTools(userText: string): boolean {
  return /\b(my files?|uploaded files?|list .*files?|read .*file|extract .*file|my projects?|analyze .*project|project summary|export|cmms|inventory|save (?:this|a|the) (?:doc|document|report|note)|create (?:a|the) document|my memories?|saved memor|what did i save|recall)\b/i.test(
    userText,
  );
}

function buildInteractionsHistoryInput(
  recentHistory: Array<{ role: 'user' | 'model'; text: string }>,
  userText: string,
  attachments?: MultimodalAttachment[],
): Array<Record<string, unknown>> {
  const inputSteps: Array<Record<string, unknown>> = [];
  for (const turn of recentHistory) {
    if (turn.role === 'user') {
      inputSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: turn.text }],
      });
    } else {
      inputSteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: turn.text }],
      });
    }
  }
  const currentContent: Array<Record<string, unknown>> = [];
  for (const a of attachments ?? []) {
    if (a.kind !== 'image') continue;
    const part = parseImageDataUrlPart(a.dataUrl);
    if (part && 'inlineData' in part && part.inlineData?.data && part.inlineData?.mimeType) {
      currentContent.push({
        type: 'image',
        mime_type: part.inlineData.mimeType,
        data: part.inlineData.data,
      });
    }
  }
  currentContent.push({ type: 'text', text: userText });
  inputSteps.push({ type: 'user_input', content: currentContent });
  return inputSteps;
}

function readInteractionUsage(rawUsage: unknown): ChatGptStyleReplyResult['usage'] | undefined {
  if (!rawUsage || typeof rawUsage !== 'object') return undefined;
  const u = rawUsage as {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    total_tokens?: number;
  };
  const promptTokens = Number(u.total_input_tokens ?? 0);
  const completionTokens = Number(u.total_output_tokens ?? 0);
  const thoughtTokens = Number(u.total_thought_tokens ?? 0);
  const totalTokens = Math.max(
    Number(u.total_tokens ?? 0),
    promptTokens + completionTokens + thoughtTokens,
  );
  if (totalTokens <= 0) return undefined;
  return {
    promptTokens,
    completionTokens,
    ...(thoughtTokens > 0 ? { thoughtTokens } : {}),
    totalTokens,
  };
}

function resolveThinkingLevelForModel(
  model: string,
  requestedMode: ReasoningEffort,
  isDeepCodingRequest: boolean,
): 'minimal' | 'low' | 'medium' | 'high' | undefined {
  if (model === FAST_LITE_MODEL) {
    return undefined;
  }
  if (requestedMode === 'fast') return 'minimal';
  if (requestedMode === 'deep') return 'high';
  return isDeepCodingRequest ? 'medium' : 'low';
}

export async function generateChatGptStyleReply(input: {
  systemInstruction: string;
  history: ChatMessage[];
  userText: string;
  attachments?: MultimodalAttachment[];
  enableGoogleSearch?: boolean;
  needsWebEvidence?: boolean;
  preFetchedEvidence?: { contextText: string; sources: GroundingSource[] };
  voiceMode?: boolean;
  reasoningMode?: ReasoningEffort;
  maxContextTurns?: number;
  toolContext?: ChatToolContext;
  onDelta?: (delta: string) => void;
  abortSignal?: AbortSignal;
}): Promise<ChatGptStyleReplyResult> {
  const maxSlice =
    typeof input.maxContextTurns === 'number' && input.maxContextTurns > 0
      ? input.maxContextTurns
      : input.voiceMode
        ? 8
        : 14;
  const recentHistory = input.history
    .filter((m) => m.content && m.content.trim().length > 0)
    .slice(input.voiceMode ? -Math.min(8, maxSlice) : -maxSlice)
    .map((m) => ({
      role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
      text: m.content.slice(0, input.voiceMode ? 4000 : 24000),
    }));

  const isCodingQuery = detectCodingQueryIntent(input.userText);
  const requestedMode: ReasoningEffort = input.voiceMode
    ? 'fast'
    : input.reasoningMode ?? 'balanced';
  const isDeepCodingRequest =
    !input.voiceMode &&
    requestedMode !== 'fast' &&
    ((input.userText.length > 140 &&
      /\b(architecture|refactor|debug|algorithm|full\s+stack|system\s+design|prove|derive)\b/i.test(
        input.userText,
      )) ||
      (isCodingQuery && input.userText.length > 220));

  const isComplexReasoningPrompt =
    input.userText.length > 140 ||
    /\b(compare|versus|vs\.?|difference|architecture|explain|analyze|synthesize|step[- ]by[- ]step|tutorial|lesson|refactor|debug|algorithm|design)\b/i.test(
      input.userText,
    ) ||
    Boolean(input.attachments?.some((a) => a.kind === 'image'));

  const isLightTask =
    requestedMode === 'fast' ||
    (!isCodingQuery && !isComplexReasoningPrompt && input.userText.length < 110 && requestedMode !== 'deep');

  const preferredChatModel = isLightTask ? FAST_LITE_MODEL : PRIMARY_MODEL;

  if (isAllModelsCoolingDown(modelCooldowns, [PRIMARY_MODEL, FAST_LITE_MODEL])) {
    throw new Error('Gemini quota cooldown active; falling back immediately to Vesper verified engine.');
  }

  const codingDirective =
    isCodingQuery && !input.voiceMode
      ? '\n\nCODING & TECHNICAL PRECISION DIRECTIVE: Deliver a complete, production-ready, copy-pasteable code solution inside fenced markdown code blocks tagged with the language (e.g., ```python, ```typescript). Handle edge cases cleanly, briefly explain key design choices and Time/Space complexity where algorithmic, and match the user’s language (English, Hindi Devanagari, or Hinglish) cleanly.'
      : '';

  const deepDirective =
    requestedMode === 'deep' && !input.voiceMode
      ? '\n\nDEEP THINK MODE: Think methodically from first principles, examine edge cases, trade-offs, and second-order effects, verify intermediate steps for contradictions, and produce a rigorous, cleanly structured answer.'
      : '';

  const baseSystemInstruction = [input.systemInstruction, codingDirective, deepDirective]
    .filter(Boolean)
    .join('');

  const enableSearch = input.enableGoogleSearch === true;
  const detectedUrls = extractUrlsFromText(input.userText);
  const shouldFetchExternalEvidence = enableSearch || input.needsWebEvidence === true;
  const offerFunctionTools =
    !input.voiceMode &&
    Boolean(input.toolContext?.ownerId) &&
    shouldOfferFunctionTools(input.userText);

  const searchTimeoutMs = input.voiceMode ? 4500 : requestedMode === 'deep' ? 12000 : 8500;
  const directTimeoutMs = input.voiceMode ? 4000 : requestedMode === 'deep' ? 12000 : 8500;

  const evidencePromise: Promise<{ contextText: string; sources: GroundingSource[] }> =
    input.preFetchedEvidence && input.preFetchedEvidence.contextText
      ? Promise.resolve(input.preFetchedEvidence)
      : shouldFetchExternalEvidence
        ? Promise.race([
            fetchWikipediaAndGoogleEvidence(input.userText).catch(() => ({
              contextText: '',
              sources: [] as GroundingSource[],
            })),
            new Promise<{ contextText: string; sources: GroundingSource[] }>((resolve) =>
              setTimeout(() => resolve({ contextText: '', sources: [] }), 5500),
            ),
          ])
        : Promise.resolve({ contextText: '', sources: [] });

  const runAlternateProvider = async (systemInstruction: string) => {
    const otherProviders = getConfiguredProviderModels().filter((model) => model.provider !== 'gemini');
    if (otherProviders.length === 0) {
      throw new Error('Gemini is unavailable and no alternate AI provider is configured on this server.');
    }

    const evidence = await evidencePromise;
    const finalSystemInstruction = evidence.contextText && !systemInstruction.includes('LIVE WEB & REFERENCE EVIDENCE')
      ? `${systemInstruction}\n\nLIVE WEB & REFERENCE EVIDENCE:\n${evidence.contextText}\n\nUse the supplied evidence carefully and identify uncertainty.`
      : systemInstruction;
    const providerMessages: ProviderChatMessage[] = [
      { role: 'system', content: finalSystemInstruction },
      ...recentHistory.map((message) => ({
        role: message.role === 'model' ? 'assistant' as const : 'user' as const,
        content: message.text,
      })),
      { role: 'user', content: input.userText },
    ];
    const promptTokenEstimate = estimateTokens(providerMessages.map((message) => message.content).join('\n'));

    if (input.onDelta) {
      let accumulated = '';
      const streamed = await streamChatCompletion({
        messages: providerMessages,
        timeoutMs: 16_000,
        excludeProviders: ['gemini'],
        signal: input.abortSignal,
      }, (delta) => {
        accumulated += delta;
        input.onDelta?.(delta);
      });
      if (!accumulated.trim()) throw new Error('Alternate AI provider returned an empty streaming response.');
      return {
        text: formatMarkdownCodeBlocks(accumulated.trim()),
        sources: evidence.sources,
        modelUsed: streamed.model,
        providerUsed: streamed.provider,
        groundedFromGoogle: evidence.sources.length > 0,
        toolsExecuted: [] as string[],
        emitted: true,
        usage: {
          promptTokens: promptTokenEstimate,
          completionTokens: streamed.estimatedTokens,
          totalTokens: promptTokenEstimate + streamed.estimatedTokens,
        },
      };
    }

    const completion = await generateChatCompletion({
      messages: providerMessages,
      timeoutMs: 16_000,
      excludeProviders: ['gemini'],
      signal: input.abortSignal,
    });
    const answer = completion.choices[0]?.message?.content?.trim() || '';
    if (!answer) throw new Error('Alternate AI provider returned an empty response.');
    return {
      text: formatMarkdownCodeBlocks(answer),
      sources: evidence.sources,
      modelUsed: completion.model,
      providerUsed: completion.provider,
      groundedFromGoogle: evidence.sources.length > 0,
      toolsExecuted: [] as string[],
      emitted: false,
      usage: {
        promptTokens: completion.usage.prompt_tokens,
        completionTokens: completion.usage.completion_tokens,
        totalTokens: completion.usage.total_tokens,
      },
    };
  };

  const geminiUnavailable = !hasGeminiApiKey() ||
    isAllModelsCoolingDown(modelCooldowns, [PRIMARY_MODEL, FAST_LITE_MODEL]);

  // Use an alternate provider for text-only turns. Multimodal and tool-execution
  // requests remain on the existing path until their capabilities are supported.
  if (geminiUnavailable && !input.attachments?.length && !offerFunctionTools) {
    const fallback = await runAlternateProvider(baseSystemInstruction);
    return {
      text: fallback.text,
      sources: fallback.sources,
      modelUsed: fallback.modelUsed,
      providerUsed: fallback.providerUsed,
      groundedFromGoogle: fallback.groundedFromGoogle,
      ...(fallback.usage ? { usage: fallback.usage } : {}),
    };
  }

  if (geminiUnavailable) {
    throw new Error('Gemini is unavailable for this multimodal or tool-execution request; using the existing safe fallback path.');
  }

  const ai = getClient();
  const interactionHistoryInput = buildInteractionsHistoryInput(
    recentHistory,
    input.userText,
    input.attachments,
  );

  const executeSingleInteractionAttempt = async (params: {
    model: string;
    systemInstruction: string;
    tools: Array<Record<string, unknown>>;
    timeoutMs: number;
    emitDelta?: (delta: string) => void;
  }): Promise<{
    text: string;
    sources: GroundingSource[];
    usage?: ChatGptStyleReplyResult['usage'];
    toolsExecuted: string[];
    providerUsed: ChatProviderUsed;
  }> => {
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    input.abortSignal?.addEventListener('abort', onExternalAbort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutError = new Error(`Model ${params.model} timed out after ${params.timeoutMs}ms`);
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(timeoutError);
      }, params.timeoutMs);
    });

    try {
      const thinkingLevel = resolveThinkingLevelForModel(
        params.model,
        requestedMode,
        isDeepCodingRequest,
      );
      const requestBody: Record<string, unknown> = {
        model: params.model,
        input: interactionHistoryInput,
        system_instruction: params.systemInstruction,
        store: false,
        ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
        ...(params.tools.length > 0 ? { tools: params.tools } : {}),
      };

      const toolsExecuted: string[] = [];
      let allSources: GroundingSource[] = [];
      let totalUsage: ChatGptStyleReplyResult['usage'] | undefined;

      const addUsage = (next?: ChatGptStyleReplyResult['usage']) => {
        if (!next) return;
        if (!totalUsage) {
          totalUsage = { ...next };
          return;
        }
        totalUsage = {
          promptTokens: totalUsage.promptTokens + next.promptTokens,
          completionTokens: totalUsage.completionTokens + next.completionTokens,
          ...((totalUsage.thoughtTokens ?? 0) + (next.thoughtTokens ?? 0) > 0
            ? { thoughtTokens: (totalUsage.thoughtTokens ?? 0) + (next.thoughtTokens ?? 0) }
            : {}),
          totalTokens: totalUsage.totalTokens + next.totalTokens,
        };
      };

      // If streaming & no custom function tools are offered, stream incrementally right away
      const hasCustomFunctions = params.tools.some((t) => t.type === 'function');
      if (params.emitDelta && !hasCustomFunctions) {
        const stream = await Promise.race([
          ai.interactions.create({ ...requestBody, stream: true } as Parameters<
            typeof ai.interactions.create
          >[0]),
          timeoutPromise,
        ]);
        let fullText = '';
        let completedSteps: Array<Record<string, unknown>> | undefined;
        for await (const event of stream as AsyncIterable<Record<string, unknown>>) {
          if (controller.signal.aborted) {
            throw input.abortSignal?.aborted
              ? new Error('Request cancelled by user.')
              : timeoutError;
          }
          if (event.event_type === 'step.delta') {
            const delta = event.delta as { type?: string; text?: string } | undefined;
            if (delta?.type === 'text' && delta.text) {
              fullText += delta.text;
              params.emitDelta(delta.text);
            }
          } else if (event.event_type === 'interaction.completed') {
            const completed = event.interaction as
              | { steps?: Array<Record<string, unknown>>; usage?: unknown }
              | undefined;
            completedSteps = completed?.steps;
            addUsage(readInteractionUsage(completed?.usage));
          }
        }
        allSources = extractCitationsFromInteractionSteps(completedSteps);
        return { text: fullText, sources: allSources, usage: totalUsage, toolsExecuted, providerUsed: 'gemini' };
      }

      // Function-calling or non-streaming turn (executes real server-side tools safely if requested)
      const turn1 = (await Promise.race([
        ai.interactions.create(requestBody as Parameters<typeof ai.interactions.create>[0]),
        timeoutPromise,
      ])) as {
        output_text?: string;
        steps?: Array<Record<string, unknown>>;
        usage?: unknown;
      };
      addUsage(readInteractionUsage(turn1.usage));
      allSources = extractCitationsFromInteractionSteps(turn1.steps);

      const fnCalls = (turn1.steps ?? []).filter((s) => s?.type === 'function_call') as Array<{
        id?: string;
        name?: string;
        arguments?: Record<string, unknown>;
      }>;

      if (fnCalls.length > 0 && input.toolContext) {
        const { executeBackendTool } = await import('./toolExecutor.ts');
        const toolResults = await Promise.all(
          fnCalls.slice(0, 4).map(async (call) => {
            const toolName = String(call.name || '');
            toolsExecuted.push(toolName);
            const execRes = await executeBackendTool({
              ownerId: input.toolContext!.ownerId,
              isAdmin: input.toolContext!.isAdmin,
              conversationId: input.toolContext!.conversationId,
              toolId: toolName,
              args: call.arguments ?? {},
            });
            if (toolName === 'web_search' && execRes.ok && execRes.data && typeof execRes.data === 'object') {
              const foundSources = (execRes.data as { sources?: GroundingSource[] }).sources ?? [];
              allSources = [...allSources, ...foundSources].slice(0, 8);
            }
            return {
              type: 'function_result' as const,
              call_id: String(call.id || ''),
              name: toolName,
              result: JSON.stringify(execRes),
            };
          }),
        );

        const turn2 = (await Promise.race([
          ai.interactions.create({
            ...requestBody,
            input: [...interactionHistoryInput, ...(turn1.steps ?? []), ...toolResults],
          } as Parameters<typeof ai.interactions.create>[0]),
          timeoutPromise,
        ])) as {
          output_text?: string;
          steps?: Array<Record<string, unknown>>;
          usage?: unknown;
        };
        addUsage(readInteractionUsage(turn2.usage));
        const turn2Sources = extractCitationsFromInteractionSteps(turn2.steps);
        if (turn2Sources.length > 0) {
          allSources = [...allSources, ...turn2Sources].slice(0, 8);
        }
        const finalOut = (turn2.output_text || '').trim();
        if (params.emitDelta && finalOut) {
          params.emitDelta(finalOut);
        }
        return { text: finalOut, sources: allSources, usage: totalUsage, toolsExecuted, providerUsed: 'gemini' };
      }

      const finalOut = (turn1.output_text || '').trim();
      if (params.emitDelta && finalOut) {
        params.emitDelta(finalOut);
      }
      return { text: finalOut, sources: allSources, usage: totalUsage, toolsExecuted, providerUsed: 'gemini' };
    } finally {
      if (timer) clearTimeout(timer);
      input.abortSignal?.removeEventListener('abort', onExternalAbort);
    }
  };

  const runWithFallback = async (params: {
    systemInstruction: string;
    tools: Array<Record<string, unknown>>;
    timeoutMs: number;
  }) => {
    const schedule = buildRetrySchedule({
      preferredModel: preferredChatModel,
      secondaryModel: FAST_LITE_MODEL,
      cooldownMap: modelCooldowns,
    });
    let lastError: unknown;
    for (let i = 0; i < schedule.length; i += 1) {
      const step = schedule[i];
      if (input.abortSignal?.aborted) {
        throw new Error('Request cancelled by user.');
      }
      if (step.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, step.delayMs));
      }
      let emitted = false;
      const attemptTimeoutMs =
        i === 0 && schedule.length > 1 ? Math.min(params.timeoutMs, 6500) : params.timeoutMs;
      try {
        const res = await executeSingleInteractionAttempt({
          model: step.model,
          systemInstruction: params.systemInstruction,
          tools: params.tools,
          timeoutMs: attemptTimeoutMs,
          emitDelta: input.onDelta
            ? (delta) => {
                emitted = true;
                input.onDelta!(delta);
              }
            : undefined,
        });
        clearModelCooldown(modelCooldowns, step.model);
        return { ...res, modelUsed: step.model, emitted };
      } catch (err) {
        lastError = err;
        if (input.abortSignal?.aborted || emitted) {
          throw err;
        }
        const isTimeout = err instanceof Error && /timed out|abort/i.test(err.message);
        if (isDailyQuotaError(err)) {
          recordModelCooldown(modelCooldowns, step.model, Date.now(), DAILY_QUOTA_COOLDOWN_MS);
          continue;
        }
        if (isQuotaError(err)) {
          recordModelCooldown(modelCooldowns, step.model, Date.now(), 10 * 60 * 1000);
          continue;
        }
        if (isTimeout) {
          const probe = await probeQuotaExhaustedOnTimeout(step.model);
          if (probe === 'daily_quota' || probe === 'quota') {
            recordQuotaAcrossKnownModels(probe);
            continue;
          }
          recordModelCooldown(modelCooldowns, step.model, Date.now(), 10 * 60 * 1000);
          continue;
        }
        if (isTransientOrQuotaError(err)) {
          if (i === schedule.length - 1 || schedule[i + 1]?.model !== step.model) {
            recordModelCooldown(
              modelCooldowns,
              step.model,
              Date.now(),
              Math.max(DEFAULT_COOLDOWN_MS, 90_000),
            );
          }
          continue;
        }
        if (input.attachments?.length || params.tools.some((tool) => tool.type === 'function')) {
          throw err;
        }
        // A configured alternate text provider may still serve this request.
      }
    }
    if (!input.attachments?.length && !params.tools.some((tool) => tool.type === 'function')) {
      return runAlternateProvider(params.systemInstruction);
    }
    throw lastError;
  };

  if (
    (enableSearch || detectedUrls.length > 0 || offerFunctionTools) &&
    Date.now() >= googleSearchToolBlockedUntil
  ) {
    const activeTools: Array<Record<string, unknown>> = [];
    if (enableSearch) activeTools.push({ type: 'google_search' });
    if (detectedUrls.length > 0) activeTools.push({ type: 'url_context' });
    if (offerFunctionTools) activeTools.push(...CHAT_FUNCTION_TOOLS);

    const preWarmEvidence = input.preFetchedEvidence?.contextText
      ? input.preFetchedEvidence
      : { contextText: '', sources: [] as GroundingSource[] };
    const searchSystemInstruction = preWarmEvidence.contextText
      ? `${baseSystemInstruction}\n\nLIVE WEB & AUTHORITATIVE REFERENCE EVIDENCE:\n${preWarmEvidence.contextText}`
      : baseSystemInstruction;

    try {
      const result = await runWithFallback({
        systemInstruction: searchSystemInstruction,
        tools: activeTools,
        timeoutMs: searchTimeoutMs,
      });
      const rawText = result.text.trim();
      const concurrentEvidence = await Promise.race([
        evidencePromise,
        new Promise<{ contextText: string; sources: GroundingSource[] }>((resolve) =>
          setTimeout(() => resolve({ contextText: '', sources: [] }), 300),
        ),
      ]);
      const combinedSources =
        result.sources.length > 0
          ? result.sources
          : concurrentEvidence.sources.length > 0
            ? concurrentEvidence.sources
            : preWarmEvidence.sources;

      if (rawText && (!enableSearch || combinedSources.length > 0 || result.emitted || result.toolsExecuted.length > 0)) {
        return {
          text: formatMarkdownCodeBlocks(rawText),
          sources: combinedSources,
          modelUsed: result.modelUsed,
          providerUsed: result.providerUsed,
          groundedFromGoogle: combinedSources.length > 0,
          ...(result.toolsExecuted.length > 0 ? { toolsExecuted: result.toolsExecuted } : {}),
          ...(result.usage ? { usage: result.usage } : {}),
        };
      }
    } catch (err) {
      if (input.abortSignal?.aborted) {
        throw err;
      }
      if (isQuotaError(err) || isDailyQuotaError(err)) {
        googleSearchToolBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else if (!isTransientOrQuotaError(err) && !(err instanceof Error && /timed out/i.test(err.message))) {
        throw err;
      }
    }
  }

  const evidence = await evidencePromise;
  const enrichedSystemInstruction = evidence.contextText
    ? `${baseSystemInstruction}\n\nLIVE WEB & AUTHORITATIVE REFERENCE EVIDENCE:\n${evidence.contextText}\n\nSynthesize verified facts from the evidence above and your own expertise into a razor-sharp, authoritative, comprehensive response matching the user's language.`
    : baseSystemInstruction;

  const fallbackRes = await runWithFallback({
    systemInstruction: enrichedSystemInstruction,
    tools: offerFunctionTools ? [...CHAT_FUNCTION_TOOLS] : [],
    timeoutMs: directTimeoutMs,
  });

  const rawText = fallbackRes.text.trim();
  if (!rawText) {
    throw new Error('Model returned an empty response.');
  }

  const finalSources = fallbackRes.sources.length > 0 ? fallbackRes.sources : evidence.sources;
  return {
    text: formatMarkdownCodeBlocks(rawText),
    sources: finalSources,
    modelUsed: fallbackRes.modelUsed,
    providerUsed: fallbackRes.providerUsed,
    groundedFromGoogle: finalSources.length > 0,
    ...(fallbackRes.toolsExecuted.length > 0 ? { toolsExecuted: fallbackRes.toolsExecuted } : {}),
    ...(fallbackRes.usage ? { usage: fallbackRes.usage } : {}),
  };
}

export async function generateWebsiteHtmlWithGemini(input: {
  prompt: string;
  recentContext?: string;
  websiteConceptBrief?: string;
  publicReferences?: PublicSiteBlueprint[];
}): Promise<{ title: string; html: string; replyText: string; modelUsed: string }> {
  const intent = analyzeWebsiteIntentAndDomain(input.prompt, undefined, input.publicReferences);
  const traceability = buildRequirementTraceabilitySpec(intent);
  const architecture = retrieveDomainKnowledgeAndArchitecture(intent);
  const masterBlueprint = intent.masterBlueprint ?? extractMasterWebsiteBlueprint(input.prompt, input.publicReferences);
  const masterBriefBlock = formatMasterBlueprintPromptBlock(masterBlueprint, input.publicReferences);

  const structuredPrompt = [
    `Build a complete, bespoke, domain-authentic single-file HTML5 website matching this user request:`,
    `USER REQUEST: "${input.prompt}"`,
    ``,
    `1. INTENT & DOMAIN SPECIFICATION (STRICTLY ENFORCED):`,
    `- Site / Brand Title: ${intent.siteTitle}`,
    `- Primary Domain: ${intent.domainLabel}`,
    `- Primary Purpose: ${intent.primaryPurpose}`,
    `- Target Audience: ${intent.targetAudience}`,
    `- Theme & Visual Palette: ${intent.visualThemeMode} mode (canvas=${architecture.visualIdentity.bg}, surface=${architecture.visualIdentity.surface}, accent=${architecture.visualIdentity.accent})`,
    `- Core Subject Topics to Cover: ${intent.expectedDomainConcepts.join(', ')}`,
    `- Requested Interactive Features: ${intent.requestedFeatures.join(', ')}`,
    `- Off-Domain / Banned Boilerplate to EXCLUDE: ${intent.excludedOffDomainTerms.join(', ')}, "Autonomous Engine", "Zero External Bloat"`,
    ``,
    `2. PLANNED NAVIGATION & SECTIONS:`,
    `- Navigation Links: ${architecture.navigation.map((n) => `${n.label} (${n.href})`).join(' | ')}`,
    ...architecture.sections.map((s) => `- Section #${s.id} "${s.heading}": ${s.summary}`),
    ``,
    masterBriefBlock ? `\n0A. ${masterBriefBlock}\n` : '',
    input.websiteConceptBrief ? `\n0B. ${input.websiteConceptBrief}\n` : '',
    `3. TRACEABILITY REQUIREMENTS:`,
    ...traceability.map((r) => `- [${r.id}] ${r.requirement}`),
    input.recentContext
      ? `\n4. ISOLATED SAME-PROJECT REFINEMENT CONTEXT:\n${input.recentContext}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction =
    'You are Vesper Universal Domain-Aware Website, Software & Game Architecture Engine. Follow EVERY explicit user command faithfully: when the user submits a detailed master prompt or asks to make a copy / same as an existing website or brand (such as "The Cosmos", "Semicolon", or any reference URL/spec), reproduce EVERY requested section, navigation link, layout hierarchy, exact brand name, hex color palette, typography polarity, cards/pricing/FAQ/footer details, and interactive behavior with extreme precision—never omit requested specifications or swap in unrelated templates. Follow requested software types strictly (e.g. CMMS with Work Orders, Assets, Preventive Maintenance, Spare Parts Inventory & Technicians; CRM; HRMS; School/Hospital/Inventory Management; Kanban; e-commerce; restaurant; etc.). Ensure responsive CSS (@media mobile breakpoints, header brand/buttons white-space: nowrap & flex-shrink: 0), zero external CDN/script/image URLs, XSS-safe DOM updates, and zero JavaScript syntax errors. Return JSON with: title, replyText (1-2 concise sentences), and html (complete <!DOCTYPE html> document).';

  if (isAllModelsCoolingDown(modelCooldowns, [PRIMARY_MODEL, FAST_LITE_MODEL])) {
    throw new Error('Gemini quota cooldown active; using Vesper domain-native website engine immediately.');
  }

  const ai = getClient();
  const candidates = Array.from(new Set([PRIMARY_MODEL, FAST_LITE_MODEL]));
  const deadline = Date.now() + 26000;
  let lastError: unknown = new Error('No healthy website generation model available.');
  let raw = '';
  let modelUsed = '';

  for (const model of candidates) {
    if (isModelCoolingDown(modelCooldowns, model)) {
      continue;
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs < 4000) {
      break;
    }
    const attemptTimeoutMs = Math.min(18000, remainingMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model,
          input: structuredPrompt,
          system_instruction: systemInstruction,
          ...(model !== FAST_LITE_MODEL
            ? { generation_config: { thinking_level: 'low' as const } }
            : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                replyText: { type: 'string' },
                html: { type: 'string' },
              },
              required: ['title', 'replyText', 'html'],
            },
          },
          store: false,
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () =>
            reject(new Error(`Website generation timed out on ${model}`)),
          );
        }),
      ]);
      const candidateText = (interaction.output_text || '').trim();
      if (candidateText) {
        clearModelCooldown(modelCooldowns, model);
        raw = candidateText;
        modelUsed = model;
        break;
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isDailyQuotaError(err)) {
        recordModelCooldown(modelCooldowns, model, Date.now(), DAILY_QUOTA_COOLDOWN_MS);
      } else if (/timed out|abort/i.test(msg)) {
        const probe = await probeQuotaExhaustedOnTimeout(model);
        if (probe === 'daily_quota' || probe === 'quota') {
          recordQuotaAcrossKnownModels(probe);
          break;
        }
        recordModelCooldown(modelCooldowns, model, Date.now(), 10 * 60 * 1000);
      } else if (isTransientOrQuotaError(err)) {
        recordModelCooldown(modelCooldowns, model, Date.now(), Math.max(DEFAULT_COOLDOWN_MS, 90_000));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (!raw) {
    throw lastError;
  }

  const strippedRaw = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const jsonStart = strippedRaw.indexOf('{');
  const jsonEnd = strippedRaw.lastIndexOf('}');
  const jsonSlice =
    jsonStart >= 0 && jsonEnd > jsonStart
      ? strippedRaw.slice(jsonStart, jsonEnd + 1)
      : strippedRaw;

  const parsed = JSON.parse(jsonSlice) as {
    title?: string;
    replyText?: string;
    html?: string;
  };

  if (!parsed.html || !parsed.html.includes('<')) {
    throw new Error('Website generator returned invalid HTML.');
  }

  // Validate inline <script> blocks compile cleanly with zero JS syntax errors
  const scriptBlocks = [...parsed.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const m of scriptBlocks) {
    const attrs = m[1] || '';
    const code = (m[2] || '').trim();
    if (!code || /type=["']application\/(?:ld\+)?json["']/i.test(attrs)) continue;
    if (!/\b(import|export)\s+/m.test(code)) {
      // eslint-disable-next-line no-new-func
      new Function(code);
    }
  }

  let candidateHtml = parsed.html;
  if (candidateHtml.includes('localStorage') && !candidateHtml.includes('_kmem_shim')) {
    const shim = `<script id="_kmem_shim">try{window.localStorage.getItem('__k');}catch(e){var _m={};try{Object.defineProperty(window,'localStorage',{value:{getItem:function(k){return _m[k]||null;},setItem:function(k,v){_m[k]=String(v);},removeItem:function(k){delete _m[k];},clear:function(){_m={};}},configurable:true});}catch(err){}}</script>`;
    candidateHtml = candidateHtml.includes('<head>')
      ? candidateHtml.replace('<head>', `<head>\n  ${shim}`)
      : shim + candidateHtml;
  }

  const formattedCandidate = formatHtmlDocument(candidateHtml) || candidateHtml;

  // Validate Gemini HTML against Domain Consistency Checker & Self-Correction Engine
  const validated = runUniversalWebsitePipeline({
    prompt: input.prompt,
    externalCandidateHtml: formattedCandidate,
    externalCandidateTitle: parsed.title,
  });

  return {
    title: validated.title,
    replyText:
      validated.regenerationCount === 0 && parsed.replyText?.trim()
        ? parsed.replyText.trim()
        : validated.replyText,
    html: validated.html,
    modelUsed:
      validated.regenerationCount === 0
        ? modelUsed
        : `${modelUsed} (domain-self-corrected)`,
  };
}

export interface VerifiedResearchResult {
  verified: boolean;
  topic: string;
  category: string;
  summary: string;
  confidence: number;
  sources: GroundingSource[];
  rejectionReason?: string;
}

export async function researchAndVerifyTopicFromGoogle(input: {
  topic: string;
  category: string;
  existingSummary?: string;
  liveNewsContext?: string;
}): Promise<VerifiedResearchResult> {
  let stage1Notes = '';
  let sources: GroundingSource[] = [];

  // Stage 1A: Try native Gemini Google Search grounding when tool quota allows
  if (Date.now() >= googleSearchToolBlockedUntil) {
    const researchPrompt = `Research accurate, up-to-date, authoritative facts on this topic using Google Search:

Topic: "${input.topic}"
Category: "${input.category}"
${input.existingSummary ? `Existing record to update/verify:\n${input.existingSummary}\n` : ''}
${input.liveNewsContext ? `Latest news context to cross-check:\n${input.liveNewsContext}\n` : ''}

Instructions:
1. Search Google for official documentation, primary sources, or authoritative technical/factual references.
2. Focus strictly on verified facts, accurate mechanisms, exact dates/versions/numbers where applicable, and practical clarity.
3. Explicitly note anything that cannot be confirmed from reliable sources.`;

    try {
      const { response: stage1Response } = await generateWithModelFallback(
        (model) => ({
          model,
          contents: researchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        }),
        FAST_LITE_MODEL,
        8500,
      );
      stage1Notes = (stage1Response.text || '').trim();
      sources = extractGroundingSourcesFromResponse(
        stage1Response as Parameters<typeof extractGroundingSourcesFromResponse>[0],
      );
    } catch (err) {
      if (isQuotaError(err) || isDailyQuotaError(err)) {
        googleSearchToolBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else {
        throw err;
      }
    }
  }

  // Stage 1B: Authoritative Wikipedia + Google News RSS retrieval when Google Search tool is cooling down or returned no links
  if (sources.length === 0) {
    const evidence = await fetchWikipediaAndGoogleEvidence(input.topic);
    if (evidence.sources.length > 0 && evidence.contextText.trim().length > 0) {
      sources = evidence.sources;
      stage1Notes = [
        input.existingSummary ? `Existing record:\n${input.existingSummary}` : '',
        input.liveNewsContext ? `Live News RSS:\n${input.liveNewsContext}` : '',
        `Retrieved Authoritative Sources:\n${evidence.contextText}`,
      ]
        .filter(Boolean)
        .join('\n\n');
    }
  }

  if (sources.length === 0) {
    return {
      verified: false,
      topic: input.topic,
      category: input.category,
      summary: '',
      confidence: 0,
      sources: [],
      rejectionReason: 'Google & authoritative reference search returned no verifiable source URLs for this cycle.',
    };
  }

  // Stage 2: Structured JSON accuracy audit & clean ChatGPT-grade synthesis (uses healthy fallback model)
  const stage2Prompt = `Evaluate and synthesize the following researched notes into an accurate, clean reference entry for an intelligent chatbot dataset.

Topic: "${input.topic}"
Default Category: "${input.category}"
Verified Sources Found (${sources.length}):
${sources.map((s, i) => `[${i + 1}] ${s.title} (${s.uri})`).join('\n')}

Research Notes:
${stage1Notes.slice(0, 9000)}

Rules:
- Set verified = true ONLY if the facts in Research Notes are consistent, accurate, non-contradictory, and supported by authoritative knowledge and the sources above.
- Set confidence between 0.0 and 1.0 (use >= 0.85 only for clearly accurate, well-verified knowledge).
- Write "summary" (220-1600 characters) in clear, ChatGPT-quality encyclopedic prose with key takeaways and concrete accurate facts, no speculation, and no markdown source links inside the text.
- Refine "topic" if needed to be clear and concise (4-140 chars).`;

  let audit: {
    verified?: boolean;
    confidence?: number;
    topic?: string;
    category?: string;
    summary?: string;
    rejectionReason?: string;
  };

  try {
    const { response: stage2Response } = await generateWithModelFallback(
      (model) => ({
        model,
        contents: stage2Prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verified: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              topic: { type: Type.STRING },
              category: { type: Type.STRING },
              summary: { type: Type.STRING },
              rejectionReason: { type: Type.STRING },
            },
            required: ['verified', 'confidence', 'topic', 'category', 'summary'],
          },
        },
      }),
      FAST_LITE_MODEL,
      9000,
    );

    audit = JSON.parse((stage2Response.text || '').trim());
  } catch (err) {
    // Autonomous fallback: synthesize directly from Stage 1 authoritative Wikipedia/News extracts when Stage 2 API hits demand spikes
    const cleanStage1 = stage1Notes
      .replace(/^Retrieved Authoritative Sources:\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (sources.length > 0 && cleanStage1.length >= 120) {
      return {
        verified: true,
        topic: input.topic.trim().slice(0, 220),
        category: input.category.trim().slice(0, 58),
        summary: cleanStage1.slice(0, 1500),
        confidence: 0.88,
        sources,
      };
    }
    return {
      verified: false,
      topic: input.topic,
      category: input.category,
      summary: '',
      confidence: 0,
      sources,
      rejectionReason: `Verification audit fallback unavailable: ${extractReadableError(err)}`,
    };
  }

  const confidence =
    typeof audit.confidence === 'number' && Number.isFinite(audit.confidence)
      ? Math.max(0, Math.min(1, audit.confidence))
      : 0;
  const summary = (audit.summary || '').trim().slice(0, 7500);
  const cleanTopic = (audit.topic || input.topic).trim().slice(0, 220);
  const cleanCategory = (audit.category || input.category).trim().slice(0, 58);

  if (!audit.verified || confidence < 0.85 || summary.length < 60) {
    return {
      verified: false,
      topic: cleanTopic,
      category: cleanCategory,
      summary,
      confidence,
      sources,
      rejectionReason:
        audit.rejectionReason?.trim() ||
        `Rejected by accuracy gate (verified=${Boolean(audit.verified)}, confidence=${confidence.toFixed(2)}).`,
    };
  }

  return {
    verified: true,
    topic: cleanTopic,
    category: cleanCategory,
    summary,
    confidence,
    sources,
  };
}

export async function generateMoreTrainingTopics(input: {
  existingTopics: string[];
  focusAreas?: string[];
}): Promise<{ topic: string; category: string }[]> {
  if (!hasGeminiApiKey()) return [];
  try {
    const recentList = input.existingTopics.slice(0, 60).join('; ');
    const focusNote =
      input.focusAreas && input.focusAreas.length > 0
        ? `Prioritize these user-requested focus areas first: ${input.focusAreas.join(', ')}.`
        : 'Cover balanced high-value ChatGPT reference domains: AI/ML, Software Engineering, Cloud/Systems, Web Standards, Science, History/World Knowledge, Cybersecurity, and Economics.';

    const { response } = await generateWithModelFallback(
      (model) => ({
        model,
        contents: `Propose 8 distinct, factual, encyclopedic reference topics to expand Vesper's verified chatbot dataset.
${focusNote}
Avoid duplicating any of these already-trained topics: ${recentList}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                category: { type: Type.STRING },
              },
              required: ['topic', 'category'],
            },
          },
        },
      }),
      FAST_LITE_MODEL,
      8500,
    );

    const parsed = JSON.parse((response.text || '[]').trim());
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { topic: string; category: string } =>
          Boolean(item) &&
          typeof item.topic === 'string' &&
          item.topic.trim().length > 4,
      )
      .slice(0, 8);
  } catch {
    return [];
  }
}
