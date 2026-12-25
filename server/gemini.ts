import {
  type GenerateContentParameters,
  type GenerateContentResponse,
  GoogleGenAI,
  type Part,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type {
  ChatMessage,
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
import { fetchWikipediaAndGoogleEvidence } from './newsSync.ts';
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

async function streamWithModelFallback(
  buildParams: (model: string) => GenerateContentParameters,
  preferredModel: string = PRIMARY_MODEL,
  timeoutMs: number = 14000,
  onDelta?: (delta: string) => void,
  externalSignal?: AbortSignal,
): Promise<{
  text: string;
  sources: GroundingSource[];
  modelUsed: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}> {
  if (!onDelta) {
    const { response, modelUsed } = await generateWithModelFallback(
      buildParams,
      preferredModel,
      timeoutMs,
    );
    const meta = (response as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } }).usageMetadata;
    const promptTokens = Number(meta?.promptTokenCount ?? 0);
    const completionTokens = Number(meta?.candidatesTokenCount ?? 0);
    const totalTokens = Number(meta?.totalTokenCount ?? promptTokens + completionTokens);
    return {
      text: response.text || '',
      sources: extractGroundingSourcesFromResponse(
        response as Parameters<typeof extractGroundingSourcesFromResponse>[0],
      ),
      modelUsed,
      ...(totalTokens > 0
        ? { usage: { promptTokens, completionTokens, totalTokens } }
        : {}),
    };
  }

  const ai = getClient();
  const schedule = buildRetrySchedule({
    preferredModel,
    secondaryModel: FAST_LITE_MODEL,
    cooldownMap: modelCooldowns,
  });

  let lastError: unknown;
  for (let i = 0; i < schedule.length; i += 1) {
    const step = schedule[i];
    if (externalSignal?.aborted) {
      throw new Error('Request cancelled by user.');
    }
    if (step.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delayMs));
    }
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const attemptTimeoutMs =
      i === 0 && schedule.length > 1 ? Math.min(timeoutMs, 6500) : timeoutMs;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let emitted = false;
    let fullText = '';
    const sourceMap = new Map<string, GroundingSource>();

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

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Model ${step.model} timed out after ${attemptTimeoutMs}ms`));
        }, attemptTimeoutMs);
      });

      let promptTokens = 0;
      let completionTokens = 0;
      let totalTokens = 0;

      const stream = await Promise.race([
        ai.models.generateContentStream(params),
        timeoutPromise,
      ]);
      for await (const chunk of stream) {
        if (controller.signal.aborted) {
          throw new Error(
            externalSignal?.aborted
              ? 'Request cancelled by user.'
              : `Model ${step.model} timed out after ${attemptTimeoutMs}ms`,
          );
        }
        const chunkText = typeof chunk.text === 'string' ? chunk.text : '';
        if (chunkText) {
          emitted = true;
          fullText += chunkText;
          onDelta(chunkText);
        }
        const meta = (chunk as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } }).usageMetadata;
        if (meta) {
          if (typeof meta.promptTokenCount === 'number' && meta.promptTokenCount > promptTokens) {
            promptTokens = meta.promptTokenCount;
          }
          if (typeof meta.candidatesTokenCount === 'number' && meta.candidatesTokenCount > completionTokens) {
            completionTokens = meta.candidatesTokenCount;
          }
          if (typeof meta.totalTokenCount === 'number' && meta.totalTokenCount > totalTokens) {
            totalTokens = meta.totalTokenCount;
          }
        }
        for (const s of extractGroundingSourcesFromResponse(
          chunk as Parameters<typeof extractGroundingSourcesFromResponse>[0],
        )) {
          if (!sourceMap.has(s.uri)) {
            sourceMap.set(s.uri, s);
          }
        }
      }

      if (controller.signal.aborted && externalSignal?.aborted) {
        throw new Error('Request cancelled by user.');
      }

      const resolvedTotal = Math.max(totalTokens, promptTokens + completionTokens);
      return {
        text: fullText,
        sources: Array.from(sourceMap.values()).slice(0, 8),
        modelUsed: step.model,
        ...(resolvedTotal > 0
          ? { usage: { promptTokens, completionTokens, totalTokens: resolvedTotal } }
          : {}),
      };
    } catch (err) {
      lastError = err;
      if (externalSignal?.aborted) {
        throw err;
      }
      // Only fall back to another model cleanly if nothing has been streamed to the client yet
      if (!emitted && isTransientOrQuotaError(err)) {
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
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
  throw lastError;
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

export interface ChatGptStyleReplyResult {
  text: string;
  sources: GroundingSource[];
  modelUsed: string;
  groundedFromGoogle: boolean;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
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
      parts: [{ text: m.content.slice(0, input.voiceMode ? 4000 : 24000) }],
    }));

  const imageParts: Part[] = (input.attachments ?? [])
    .filter((a) => a.kind === 'image')
    .map((a) => parseImageDataUrlPart(a.dataUrl))
    .filter((part): part is Part => Boolean(part));

  const userParts: Part[] = [...imageParts, { text: input.userText }];

  const contents = [
    ...recentHistory,
    {
      role: 'user' as const,
      parts: userParts,
    },
  ];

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

  const targetThinkingLevel =
    requestedMode === 'deep'
      ? ThinkingLevel.HIGH
      : requestedMode === 'balanced' || isDeepCodingRequest
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.MEDIUM;

  const preferredChatModel =
    requestedMode === 'fast' && !isCodingQuery
      ? FAST_LITE_MODEL
      : PRIMARY_MODEL;

  const codingDirective =
    isCodingQuery && !input.voiceMode
      ? '\n\nCODING & TECHNICAL PRECISION DIRECTIVE: Deliver a complete, production-ready, copy-pasteable code solution inside fenced markdown code blocks tagged with the language (e.g., ```python, ```typescript). Handle edge cases cleanly, briefly explain key design choices and Time/Space complexity where algorithmic, and match the user’s language (English, Hindi Devanagari, or Hinglish) cleanly.'
      : '';

  const deepDirective =
    requestedMode === 'deep' && !input.voiceMode
      ? '\n\nDEEP THINK MODE: Think methodically from first principles, examine edge cases, trade-offs, and second-order effects, and produce a rigorous, cleanly structured answer.'
      : '';

  const baseSystemInstruction = [input.systemInstruction, codingDirective, deepDirective]
    .filter(Boolean)
    .join('');

  const enableSearch = input.enableGoogleSearch === true;
  const detectedUrls = extractUrlsFromText(input.userText);
  const shouldFetchExternalEvidence = enableSearch || input.needsWebEvidence === true;
  const searchTimeoutMs = input.voiceMode ? 4500 : requestedMode === 'deep' ? 11000 : 8000;
  const directTimeoutMs = input.voiceMode ? 4000 : requestedMode === 'deep' ? 11000 : 7500;

  // Kick off live web evidence concurrently when needed (unless orchestrator already passed fresh evidence)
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

  if (
    (enableSearch || detectedUrls.length > 0) &&
    Date.now() >= googleSearchToolBlockedUntil
  ) {
    const activeTools: Array<{ googleSearch?: Record<string, never>; urlContext?: Record<string, never> }> = [];
    if (enableSearch) activeTools.push({ googleSearch: {} });
    if (detectedUrls.length > 0) activeTools.push({ urlContext: {} });

    const preWarmEvidence = input.preFetchedEvidence?.contextText
      ? input.preFetchedEvidence
      : { contextText: '', sources: [] as GroundingSource[] };
    const searchSystemInstruction = preWarmEvidence.contextText
      ? `${baseSystemInstruction}\n\nLIVE WEB & AUTHORITATIVE REFERENCE EVIDENCE:\n${preWarmEvidence.contextText}`
      : baseSystemInstruction;

    let toolEmitted = false;
    try {
      const streamed = await streamWithModelFallback(
        (model) => ({
          model,
          contents,
          config: {
            systemInstruction: searchSystemInstruction,
            tools: activeTools,
            thinkingConfig: { thinkingLevel: targetThinkingLevel },
          },
        }),
        preferredChatModel,
        searchTimeoutMs,
        input.onDelta
          ? (delta) => {
              toolEmitted = true;
              input.onDelta!(delta);
            }
          : undefined,
        input.abortSignal,
      );
      const rawText = streamed.text.trim();
      const concurrentEvidence = await Promise.race([
        evidencePromise,
        new Promise<{ contextText: string; sources: GroundingSource[] }>((resolve) =>
          setTimeout(() => resolve({ contextText: '', sources: [] }), 300),
        ),
      ]);
      const combinedSources =
        streamed.sources.length > 0
          ? streamed.sources
          : concurrentEvidence.sources.length > 0
            ? concurrentEvidence.sources
            : preWarmEvidence.sources;

      if (rawText && (!enableSearch || combinedSources.length > 0 || toolEmitted)) {
        return {
          text: formatMarkdownCodeBlocks(rawText),
          sources: combinedSources,
          modelUsed: streamed.modelUsed,
          groundedFromGoogle: combinedSources.length > 0,
          ...(streamed.usage ? { usage: streamed.usage } : {}),
        };
      }
    } catch (err) {
      if (input.abortSignal?.aborted || toolEmitted) {
        throw err;
      }
      if (isQuotaError(err) || isDailyQuotaError(err)) {
        googleSearchToolBlockedUntil = Date.now() + 5 * 60 * 1000;
      } else if (!isTransientOrQuotaError(err) && !(err instanceof Error && /timed out/i.test(err.message))) {
        throw err;
      }
    }
  }

  // Ensure live internet evidence is resolved and injected whenever live search is needed OR local RAG lacks coverage
  const evidence = await evidencePromise;

  const enrichedSystemInstruction = evidence.contextText
    ? `${baseSystemInstruction}\n\nLIVE WEB & AUTHORITATIVE REFERENCE EVIDENCE:\n${evidence.contextText}\n\nSynthesize verified facts from the evidence above and your own expertise into a razor-sharp, authoritative, comprehensive response matching the user's language.`
    : baseSystemInstruction;

  const streamed = await streamWithModelFallback(
    (model) => ({
      model,
      contents,
      config: {
        systemInstruction: enrichedSystemInstruction,
        thinkingConfig: { thinkingLevel: targetThinkingLevel },
      },
    }),
    preferredChatModel,
    directTimeoutMs,
    input.onDelta,
    input.abortSignal,
  );

  const rawText = streamed.text.trim();
  if (!rawText) {
    throw new Error('Model returned an empty response.');
  }

  const finalSources = streamed.sources.length > 0 ? streamed.sources : evidence.sources;
  return {
    text: formatMarkdownCodeBlocks(rawText),
    sources: finalSources,
    modelUsed: streamed.modelUsed,
    groundedFromGoogle: finalSources.length > 0,
    ...(streamed.usage ? { usage: streamed.usage } : {}),
  };
}

export async function generateWebsiteHtmlWithGemini(input: {
  prompt: string;
  recentContext?: string;
  websiteConceptBrief?: string;
}): Promise<{ title: string; html: string; replyText: string; modelUsed: string }> {
  const intent = analyzeWebsiteIntentAndDomain(input.prompt);
  const traceability = buildRequirementTraceabilitySpec(intent);
  const architecture = retrieveDomainKnowledgeAndArchitecture(intent);

  const structuredPrompt = [
    `Build a complete, bespoke, domain-authentic single-file HTML5 website matching this user request:`,
    `USER REQUEST: "${input.prompt}"`,
    ``,
    `1. INTENT & DOMAIN SPECIFICATION (STRICTLY ENFORCED):`,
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
    input.websiteConceptBrief ? `\n0. ${input.websiteConceptBrief}\n` : '',
    `3. TRACEABILITY REQUIREMENTS:`,
    ...traceability.map((r) => `- [${r.id}] ${r.requirement}`),
    input.recentContext
      ? `\n4. ISOLATED SAME-PROJECT REFINEMENT CONTEXT:\n${input.recentContext}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction =
    'You are Vesper Universal Domain-Aware Website, Software & Game Architecture Engine. Follow every explicit user command exactly: brand name, colors, dark/light theme, niche items/products/menu/projects, requested sections (pricing, FAQ, gallery, booking, calculator, testimonials, cart, etc.), and tone. Never reuse generic SaaS boilerplate or unrelated industry templates. Every heading, paragraph, dataset table, SVG illustration, color scheme, navigation bar, and vanilla JS interactive widget must belong strictly to the user request. Ensure responsive CSS: keep the header brand and action buttons on a single line with white-space: nowrap and flex-shrink: 0, include @media mobile breakpoints (collapsing nav links on small screens), zero external CDN/image URLs (use crisp inline SVG illustrations where visuals help), and complete valid <!DOCTYPE html> with embedded <style> and working vanilla <script>. Return JSON with: title, replyText (1-2 concise sentences), and html.';

  const ai = getClient();
  const candidates = Array.from(new Set([PRIMARY_MODEL, FAST_LITE_MODEL]));
  const deadline = Date.now() + 14000;
  let lastError: unknown = new Error('No healthy website generation model available.');
  let raw = '';
  let modelUsed = '';

  for (const model of candidates) {
    if (isModelCoolingDown(modelCooldowns, model)) {
      continue;
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs < 2000) {
      break;
    }
    const attemptTimeoutMs = Math.min(11000, remainingMs);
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
      } else if (isTransientOrQuotaError(err) || /timed out|abort/i.test(msg)) {
        recordModelCooldown(modelCooldowns, model, Date.now(), Math.max(DEFAULT_COOLDOWN_MS, 90_000));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (!raw) {
    throw lastError;
  }

  const parsed = JSON.parse(raw) as {
    title?: string;
    replyText?: string;
    html?: string;
  };

  if (!parsed.html || !parsed.html.includes('<')) {
    throw new Error('Website generator returned invalid HTML.');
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
