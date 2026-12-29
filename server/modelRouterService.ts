import type {
  ModelProviderStatus,
  ModelTaskType,
  ModelUsageLog,
} from '../src/types/assistant.ts';
import {
  pgListModelProviderConfigs,
  pgRecordModelTestResult,
  pgRecordModelUsage,
} from '../src/db/postgresRepo.ts';
import { FAST_LITE_MODEL, PRIMARY_MODEL } from '../src/utils/modelRouter.ts';
import { normalizeProviderError } from './core/modelRegistry.ts';
import { observability } from './core/observability.ts';
import { decryptSecret } from './cryptoVault.ts';
import { generateChatGptStyleReply, getGeminiModelCooldownSnapshot, hasGeminiApiKey } from './gemini.ts';
import { listModelUsageLogs, recordModelUsage } from './sqliteDb.ts';
import { isPrivateOrUnsafeHost } from './toolExecutor.ts';
import { assertPublicDnsResolution } from './websiteAuditor.ts';

export type ModelProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'ollama'
  | 'kestrel-native';

export interface ModelRoutingSelection {
  provider: ModelProviderId;
  modelId: string;
  taskType: ModelTaskType;
  reason: string;
}

export interface ProviderCompletionResult {
  text: string;
  provider: ModelProviderId;
  modelId: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ResolvedProviderCredentials {
  apiKey?: string;
  baseUrl?: string;
  defaultModel?: string;
  fallbackModel?: string;
  timeoutMs: number;
}

async function resolveProviderCredentials(
  provider: ModelProviderId,
): Promise<ResolvedProviderCredentials> {
  const dbConfigs = await pgListModelProviderConfigs().catch(() => []);
  const matched = dbConfigs.find((c) => c.provider === provider && c.isEnabled);

  let dbApiKey: string | undefined;
  if (matched?.encryptedApiKey) {
    try {
      dbApiKey = decryptSecret(matched.encryptedApiKey);
    } catch {
      dbApiKey = undefined;
    }
  }

  const timeoutMs = matched?.timeoutMs ?? 15_000;

  switch (provider) {
    case 'gemini':
      return {
        apiKey: dbApiKey || process.env.GEMINI_API_KEY?.trim(),
        defaultModel: matched?.defaultModel || PRIMARY_MODEL,
        fallbackModel: matched?.fallbackModel || FAST_LITE_MODEL,
        timeoutMs,
      };
    case 'openai':
      return {
        apiKey: dbApiKey || process.env.OPENAI_API_KEY?.trim(),
        baseUrl: matched?.baseUrl || 'https://api.openai.com/v1',
        defaultModel: matched?.defaultModel || 'gpt-4o-mini',
        fallbackModel: matched?.fallbackModel || undefined,
        timeoutMs,
      };
    case 'anthropic':
      return {
        apiKey: dbApiKey || process.env.ANTHROPIC_API_KEY?.trim(),
        baseUrl: matched?.baseUrl || 'https://api.anthropic.com/v1',
        defaultModel: matched?.defaultModel || 'claude-3-5-sonnet-latest',
        fallbackModel: matched?.fallbackModel || undefined,
        timeoutMs,
      };
    case 'groq':
      return {
        apiKey: dbApiKey || process.env.GROQ_API_KEY?.trim(),
        baseUrl: matched?.baseUrl || 'https://api.groq.com/openai/v1',
        defaultModel: matched?.defaultModel || 'llama-3.3-70b-versatile',
        fallbackModel: matched?.fallbackModel || undefined,
        timeoutMs,
      };
    case 'openrouter':
      return {
        apiKey: dbApiKey || process.env.OPENROUTER_API_KEY?.trim(),
        baseUrl: matched?.baseUrl || 'https://openrouter.ai/api/v1',
        defaultModel: matched?.defaultModel || 'openrouter/auto',
        fallbackModel: matched?.fallbackModel || undefined,
        timeoutMs,
      };
    case 'ollama':
      return {
        baseUrl: (matched?.baseUrl || process.env.OLLAMA_BASE_URL?.trim() || '').replace(/\/+$/, ''),
        defaultModel: matched?.defaultModel || process.env.OLLAMA_MODEL?.trim() || 'qwen2.5-coder',
        timeoutMs,
      };
    default:
      return { defaultModel: 'kestrel-autonomous-v2', timeoutMs };
  }
}

export function classifyModelTaskType(text: string): ModelTaskType {
  if (
    /\b(architecture|microservice|scalable|distributed|schema|migration|system design)\b/i.test(
      text,
    )
  ) {
    return 'architecture';
  }
  if (
    /\b(code|typescript|python|react|sql|website|html|css|function|debug|api|endpoint)\b/i.test(
      text,
    )
  ) {
    return 'coding';
  }
  if (
    /\b(research|verify|citation|wikipedia|latest|news|compare|analyze|benchmark)\b/i.test(
      text,
    )
  ) {
    return 'research';
  }
  if (/[\u0900-\u097F\u0600-\u06FF\u4E00-\u9FFF]|\b(translate|hinglish|karo|batao)\b/i.test(text)) {
    return 'multilingual';
  }
  if (/\b(evaluate|evaluation|regression|scorecard)\b/i.test(text)) {
    return 'evaluation';
  }
  return 'simple_chat';
}

export function getConfiguredProviders(): ModelProviderStatus[] {
  const logs = listModelUsageLogs(200);

  const summarize = (providerId: string) => {
    const matching = logs.filter((l) => l.provider === providerId);
    const totalCalls = matching.length;
    const okCount = matching.filter((l) => l.success).length;
    const avgLatencyMs =
      totalCalls > 0
        ? Math.round(matching.reduce((sum, l) => sum + l.latencyMs, 0) / totalCalls)
        : 0;
    return {
      totalCalls,
      successRate: totalCalls > 0 ? Math.round((okCount / totalCalls) * 100) : 100,
      avgLatencyMs,
    };
  };

  const providers: Array<
    Omit<ModelProviderStatus, 'totalCalls' | 'successRate' | 'avgLatencyMs'>
  > = [
    {
      id: 'gemini',
      name: 'Google AI (Gemini)',
      configured: hasGeminiApiKey(),
      healthy: hasGeminiApiKey(),
      defaultModel: PRIMARY_MODEL,
      models: [PRIMARY_MODEL, FAST_LITE_MODEL],
      notes: hasGeminiApiKey()
        ? 'Server-side GEMINI_API_KEY active with Google Search grounding & embeddings.'
        : 'Set GEMINI_API_KEY or configure in Model Centre.',
    },
    {
      id: 'kestrel-native',
      name: 'Kestrel Autonomous Native Engine',
      configured: true,
      healthy: true,
      defaultModel: 'kestrel-autonomous-v2',
      models: ['kestrel-autonomous-v2', 'kestrel-native-architect-v2'],
      notes: 'Always online locally — zero external API dependency.',
    },
    {
      id: 'openai',
      name: 'OpenAI-Compatible Provider',
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      healthy: Boolean(process.env.OPENAI_API_KEY?.trim()),
      defaultModel: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'gpt-4.1'],
      notes: process.env.OPENAI_API_KEY?.trim()
        ? 'Configured via server OPENAI_API_KEY.'
        : 'Set OPENAI_API_KEY or add encrypted key in Model Centre.',
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude',
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      healthy: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      defaultModel: 'claude-3-5-sonnet-latest',
      models: ['claude-3-5-sonnet-latest', 'claude-sonnet-4-20250514'],
      notes: process.env.ANTHROPIC_API_KEY?.trim()
        ? 'Configured via server ANTHROPIC_API_KEY.'
        : 'Set ANTHROPIC_API_KEY or add encrypted key in Model Centre.',
    },
    {
      id: 'groq',
      name: 'Groq High-Speed Inference',
      configured: Boolean(process.env.GROQ_API_KEY?.trim()),
      healthy: Boolean(process.env.GROQ_API_KEY?.trim()),
      defaultModel: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile'],
      notes: process.env.GROQ_API_KEY?.trim()
        ? 'Configured via server GROQ_API_KEY.'
        : 'Set GROQ_API_KEY or add encrypted key in Model Centre.',
    },
    {
      id: 'openrouter',
      name: 'OpenRouter Gateway',
      configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      healthy: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      defaultModel: 'openrouter/auto',
      models: ['openrouter/auto'],
      notes: process.env.OPENROUTER_API_KEY?.trim()
        ? 'Configured via server OPENROUTER_API_KEY.'
        : 'Set OPENROUTER_API_KEY or add encrypted key in Model Centre.',
    },
    {
      id: 'ollama',
      name: 'Local Ollama Endpoint',
      configured: Boolean(process.env.OLLAMA_BASE_URL?.trim()),
      healthy: Boolean(process.env.OLLAMA_BASE_URL?.trim()),
      defaultModel: process.env.OLLAMA_MODEL?.trim() || 'qwen2.5-coder',
      models: [process.env.OLLAMA_MODEL?.trim() || 'qwen2.5-coder'],
      notes: process.env.OLLAMA_BASE_URL?.trim()
        ? `Local endpoint configured at ${process.env.OLLAMA_BASE_URL.trim()}.`
        : 'Set OLLAMA_BASE_URL for local model inference.',
    },
  ];

  return providers.map((p) => ({
    ...p,
    ...summarize(p.id),
  }));
}

export function selectOptimalModelRoute(input: {
  text: string;
  preferredProvider?: string;
  preferredModelId?: string;
}): ModelRoutingSelection {
  const taskType = classifyModelTaskType(input.text);
  const providers = getConfiguredProviders();

  if (input.preferredProvider && input.preferredProvider !== 'auto') {
    const found = providers.find((p) => p.id === input.preferredProvider);
    if (found) {
      return {
        provider: found.id as ModelProviderId,
        modelId: input.preferredModelId || found.defaultModel,
        taskType,
        reason: found.configured
          ? `Honored user model preference (${found.name}).`
          : `Selected ${found.name} (note: credentials may need to be configured).`,
      };
    }
  }

  if (providers.find((p) => p.id === 'gemini')?.configured) {
    const cooldowns = getGeminiModelCooldownSnapshot();
    const primaryCooling = Boolean(cooldowns[PRIMARY_MODEL]?.coolingDown);
    const modelId =
      taskType === 'simple_chat' || primaryCooling ? FAST_LITE_MODEL : PRIMARY_MODEL;
    return {
      provider: 'gemini',
      modelId,
      taskType,
      reason: primaryCooling
        ? `Primary model cooling down (quota/rate limit); routed to ${modelId}.`
        : `Selected ${modelId} for ${taskType.replace('_', ' ')} reasoning.`,
    };
  }

  for (const id of ['openai', 'anthropic', 'groq', 'openrouter', 'ollama'] as const) {
    const match = providers.find((p) => p.id === id && p.configured);
    if (match) {
      return {
        provider: id,
        modelId: match.defaultModel,
        taskType,
        reason: `Selected ${match.name} server provider.`,
      };
    }
  }

  return {
    provider: 'kestrel-native',
    modelId: 'kestrel-autonomous-v2',
    taskType,
    reason: 'Routed to Kestrel Autonomous Native Engine (local corpus & tools).',
  };
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export async function callProviderCompletion(input: {
  provider: ModelProviderId;
  modelId?: string;
  systemInstruction: string;
  history?: Array<{ role: string; content: string }>;
  userText: string;
  temperature?: number;
  maxTokens?: number;
  ownerId?: string;
  taskType?: ModelTaskType;
}): Promise<ProviderCompletionResult> {
  const started = Date.now();
  const taskType = input.taskType ?? classifyModelTaskType(input.userText);
  const creds = await resolveProviderCredentials(input.provider);
  const modelId = input.modelId || creds.defaultModel || 'default';

  const recordOutcome = (res: {
    success: boolean;
    promptTokens: number;
    completionTokens: number;
    errorText?: string;
  }) => {
    const latencyMs = Math.max(1, Date.now() - started);
    logModelRouterExecution({
      provider: input.provider,
      modelId,
      taskType,
      latencyMs,
      success: res.success,
      textLength: (res.promptTokens + res.completionTokens) * 4,
      errorText: res.errorText,
      ownerId: input.ownerId,
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
    });
    return latencyMs;
  };

  try {
    if (input.provider === 'gemini') {
      if (!creds.apiKey) {
        throw new Error('Gemini API key is not configured.');
      }
      const geminiHistory = (input.history ?? [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m, idx) => ({
          id: `v1-hist-${idx}`,
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: String(m.content || ''),
          createdAt: new Date().toISOString(),
        }));
      const reply = await generateChatGptStyleReply({
        systemInstruction: input.systemInstruction,
        history: geminiHistory,
        userText: input.userText,
        enableGoogleSearch: false,
        needsWebEvidence: false,
      });
      const promptTokens = estimateTokens(input.systemInstruction + input.userText);
      const completionTokens = estimateTokens(reply.text);
      const latencyMs = recordOutcome({ success: true, promptTokens, completionTokens });
      return {
        text: reply.text,
        provider: 'gemini',
        modelId: reply.modelUsed,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      };
    }

    if (input.provider === 'openai' || input.provider === 'groq' || input.provider === 'openrouter') {
      if (!creds.apiKey) {
        throw new Error(`${input.provider} API key is not configured.`);
      }
      const endpoint = `${(creds.baseUrl || '').replace(/\/+$/, '')}/chat/completions`;
      if (isPrivateOrUnsafeHost(endpoint)) {
        throw new Error(`Unsafe base URL rejected for provider ${input.provider}.`);
      }
      await assertPublicDnsResolution(new URL(endpoint).hostname);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.apiKey}`,
      };
      if (input.provider === 'openrouter') {
        headers['HTTP-Referer'] = process.env.APP_URL || 'http://localhost:3000';
        headers['X-Title'] = 'Kestrel AI Platform';
      }
      const priorMessages = (input.history ?? [])
        .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'system')
        .map((m) => ({ role: m.role, content: String(m.content || '') }));
      const payload: Record<string, unknown> = {
        model: modelId,
        messages: [
          ...(input.systemInstruction ? [{ role: 'system', content: input.systemInstruction }] : []),
          ...priorMessages,
          { role: 'user', content: input.userText },
        ],
      };
      if (typeof input.temperature === 'number' && Number.isFinite(input.temperature)) {
        payload.temperature = Math.max(0, Math.min(2, input.temperature));
      }
      if (typeof input.maxTokens === 'number' && Number.isFinite(input.maxTokens)) {
        payload.max_tokens = Math.max(1, Math.min(8192, Math.floor(input.maxTokens)));
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(creds.timeoutMs),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`${input.provider} HTTP ${res.status}: ${errBody.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error(`${input.provider} returned an empty response.`);
      const promptTokens = data.usage?.prompt_tokens ?? estimateTokens(input.systemInstruction + input.userText);
      const completionTokens = data.usage?.completion_tokens ?? estimateTokens(text);
      const latencyMs = recordOutcome({ success: true, promptTokens, completionTokens });
      return {
        text,
        provider: input.provider,
        modelId,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
      };
    }

    if (input.provider === 'anthropic') {
      if (!creds.apiKey) {
        throw new Error('Anthropic API key is not configured.');
      }
      const endpoint = `${(creds.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '')}/messages`;
      if (isPrivateOrUnsafeHost(endpoint)) {
        throw new Error('Unsafe base URL rejected for Anthropic.');
      }
      await assertPublicDnsResolution(new URL(endpoint).hostname);
      const anthropicHistory = (input.history ?? [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || ''),
        }));
      const anthropicBody: Record<string, unknown> = {
        model: modelId,
        max_tokens:
          typeof input.maxTokens === 'number' && Number.isFinite(input.maxTokens)
            ? Math.max(1, Math.min(8192, Math.floor(input.maxTokens)))
            : 1500,
        system: input.systemInstruction,
        messages: [...anthropicHistory, { role: 'user', content: input.userText }],
      };
      if (typeof input.temperature === 'number' && Number.isFinite(input.temperature)) {
        anthropicBody.temperature = Math.max(0, Math.min(1, input.temperature));
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': creds.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(anthropicBody),
        signal: AbortSignal.timeout(creds.timeoutMs),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Anthropic HTTP ${res.status}: ${errBody.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = data.content?.find((b) => b.type === 'text')?.text?.trim();
      if (!text) throw new Error('Anthropic returned an empty response.');
      const promptTokens = data.usage?.input_tokens ?? estimateTokens(input.systemInstruction + input.userText);
      const completionTokens = data.usage?.output_tokens ?? estimateTokens(text);
      const latencyMs = recordOutcome({ success: true, promptTokens, completionTokens });
      return {
        text,
        provider: 'anthropic',
        modelId,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      };
    }

    if (input.provider === 'ollama') {
      if (!creds.baseUrl) {
        throw new Error('OLLAMA_BASE_URL is not configured.');
      }
      const parsed = new URL(`${creds.baseUrl}/api/generate`);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid OLLAMA_BASE_URL scheme.');
      }
      const ollamaHost = parsed.hostname.toLowerCase();
      if (
        ollamaHost === '169.254.169.254' ||
        ollamaHost.startsWith('169.254.') ||
        ollamaHost === 'metadata.google.internal' ||
        ollamaHost === 'metadata'
      ) {
        throw new Error('Unsafe OLLAMA_BASE_URL metadata host rejected.');
      }
      const transcript = (input.history ?? [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${String(m.content || '')}`)
        .join('\n\n');
      const ollamaOptions: Record<string, number> = {};
      if (typeof input.temperature === 'number' && Number.isFinite(input.temperature)) {
        ollamaOptions.temperature = Math.max(0, Math.min(2, input.temperature));
      }
      if (typeof input.maxTokens === 'number' && Number.isFinite(input.maxTokens)) {
        ollamaOptions.num_predict = Math.max(1, Math.min(8192, Math.floor(input.maxTokens)));
      }
      const res = await fetch(parsed.toString(), {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelId,
          prompt: [input.systemInstruction, transcript, `User: ${input.userText}`].filter(Boolean).join('\n\n'),
          stream: false,
          ...(Object.keys(ollamaOptions).length > 0 ? { options: ollamaOptions } : {}),
        }),
        signal: AbortSignal.timeout(creds.timeoutMs),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = (await res.json()) as { response?: string };
      const text = data.response?.trim();
      if (!text) throw new Error('Ollama returned an empty response.');
      const promptTokens = estimateTokens(input.systemInstruction + input.userText);
      const completionTokens = estimateTokens(text);
      const latencyMs = recordOutcome({ success: true, promptTokens, completionTokens });
      return {
        text,
        provider: 'ollama',
        modelId,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      };
    }

    throw new Error(`Provider "${input.provider}" is not an external completion API.`);
  } catch (err) {
    const normalized = normalizeProviderError(err);
    const errMsg = `[${normalized.code}] ${normalized.message}`;
    recordOutcome({
      success: false,
      promptTokens: estimateTokens(input.systemInstruction + input.userText),
      completionTokens: 0,
      errorText: errMsg,
    });
    throw err;
  }
}

export async function callOptionalExternalProvider(input: {
  provider: ModelProviderId;
  modelId: string;
  systemInstruction: string;
  userText: string;
}): Promise<string | null> {
  if (input.provider === 'kestrel-native') return null;
  const result = await callProviderCompletion(input);
  return result.text;
}

export async function testProviderConnection(input: {
  provider: ModelProviderId;
  modelId?: string;
}): Promise<{
  ok: boolean;
  provider: ModelProviderId;
  modelId: string;
  latencyMs: number;
  message: string;
}> {
  const started = Date.now();
  if (input.provider === 'kestrel-native') {
    return {
      ok: true,
      provider: 'kestrel-native',
      modelId: 'kestrel-autonomous-v2',
      latencyMs: 1,
      message: 'Kestrel local engine is online and ready.',
    };
  }

  try {
    const res = await callProviderCompletion({
      provider: input.provider,
      modelId: input.modelId,
      systemInstruction: 'Respond with exactly: OK',
      userText: 'Connection health check.',
      taskType: 'evaluation',
    });
    await pgRecordModelTestResult({
      provider: input.provider,
      status: 'connected',
      latencyMs: res.latencyMs,
    });
    return {
      ok: true,
      provider: input.provider,
      modelId: res.modelId,
      latencyMs: res.latencyMs,
      message: `Connected cleanly (${res.latencyMs}ms).`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const message = err instanceof Error ? err.message : 'Connection failed.';
    await pgRecordModelTestResult({
      provider: input.provider,
      status: 'failed',
      latencyMs,
    });
    return {
      ok: false,
      provider: input.provider,
      modelId: input.modelId || 'default',
      latencyMs,
      message,
    };
  }
}

export function logModelRouterExecution(input: {
  provider: string;
  modelId: string;
  taskType: ModelTaskType;
  latencyMs: number;
  success: boolean;
  textLength: number;
  errorText?: string;
  ownerId?: string;
  promptTokens?: number;
  completionTokens?: number;
}): ModelUsageLog {
  const totalTokens =
    (input.promptTokens ?? 0) + (input.completionTokens ?? 0) ||
    Math.max(12, Math.ceil(input.textLength / 4));

  observability.recordModelCall({
    provider: input.provider,
    success: input.success,
    promptTokens: input.promptTokens ?? Math.round(totalTokens * 0.6),
    completionTokens: input.completionTokens ?? Math.round(totalTokens * 0.4),
    totalTokens,
    errorMessage: input.errorText,
  });

  void pgRecordModelUsage({
    ownerId: input.ownerId ?? null,
    provider: input.provider,
    modelId: input.modelId,
    taskType: input.taskType,
    latencyMs: input.latencyMs,
    promptTokens: input.promptTokens ?? Math.round(totalTokens * 0.6),
    completionTokens: input.completionTokens ?? Math.round(totalTokens * 0.4),
    totalTokens,
    success: input.success,
    errorText: input.errorText,
  });

  return recordModelUsage({
    provider: input.provider,
    modelId: input.modelId,
    taskType: input.taskType,
    latencyMs: input.latencyMs,
    success: input.success,
    estimatedTokens: totalTokens,
    errorText: input.errorText,
  });
}

export interface ModelCapabilitySpec {
  modelId: string;
  provider: ModelProviderId;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStreaming: boolean;
  supportsToolCalling: boolean;
  supportsVision: boolean;
  supportsStructuredOutput: boolean;
  costPer1mPromptTokensUsd: number;
  costPer1mCompletionTokensUsd: number;
}

export const MODEL_CAPABILITIES: Record<string, ModelCapabilitySpec> = {
  [PRIMARY_MODEL]: {
    modelId: PRIMARY_MODEL,
    provider: 'gemini',
    displayName: 'Google Gemini 2.5 Pro / Flash',
    contextWindow: 1_048_576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: true,
    supportsStructuredOutput: true,
    costPer1mPromptTokensUsd: 0.075,
    costPer1mCompletionTokensUsd: 0.30,
  },
  [FAST_LITE_MODEL]: {
    modelId: FAST_LITE_MODEL,
    provider: 'gemini',
    displayName: 'Google Gemini Flash-Lite',
    contextWindow: 1_048_576,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: true,
    supportsStructuredOutput: true,
    costPer1mPromptTokensUsd: 0.0375,
    costPer1mCompletionTokensUsd: 0.15,
  },
  'gpt-4o-mini': {
    modelId: 'gpt-4o-mini',
    provider: 'openai',
    displayName: 'OpenAI GPT-4o Mini',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: true,
    supportsStructuredOutput: true,
    costPer1mPromptTokensUsd: 0.15,
    costPer1mCompletionTokensUsd: 0.60,
  },
  'claude-3-5-sonnet-latest': {
    modelId: 'claude-3-5-sonnet-latest',
    provider: 'anthropic',
    displayName: 'Anthropic Claude 3.5 Sonnet',
    contextWindow: 200_000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: true,
    supportsStructuredOutput: true,
    costPer1mPromptTokensUsd: 3.00,
    costPer1mCompletionTokensUsd: 15.00,
  },
  'llama-3.3-70b-versatile': {
    modelId: 'llama-3.3-70b-versatile',
    provider: 'groq',
    displayName: 'Groq Llama 3.3 70B Versatile',
    contextWindow: 131_072,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: false,
    supportsStructuredOutput: true,
    costPer1mPromptTokensUsd: 0.59,
    costPer1mCompletionTokensUsd: 0.79,
  },
  'kestrel-autonomous-v2': {
    modelId: 'kestrel-autonomous-v2',
    provider: 'kestrel-native',
    displayName: 'Kestrel Autonomous Native Engine',
    contextWindow: 32_768,
    maxOutputTokens: 4096,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsVision: false,
    supportsStructuredOutput: false,
    costPer1mPromptTokensUsd: 0.00,
    costPer1mCompletionTokensUsd: 0.00,
  },
};

export function getModelCapabilities(
  provider: ModelProviderId,
  modelId: string,
): ModelCapabilitySpec {
  if (MODEL_CAPABILITIES[modelId]) {
    return MODEL_CAPABILITIES[modelId];
  }
  return {
    modelId,
    provider,
    displayName: modelId,
    contextWindow: 32_768,
    maxOutputTokens: 4096,
    supportsStreaming: true,
    supportsToolCalling: false,
    supportsVision: false,
    supportsStructuredOutput: false,
    costPer1mPromptTokensUsd: 0.10,
    costPer1mCompletionTokensUsd: 0.40,
  };
}

export function computeEstimatedCostUsd(
  provider: string,
  modelId: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const caps = getModelCapabilities(provider as ModelProviderId, modelId);
  const promptCost = (promptTokens / 1_000_000) * caps.costPer1mPromptTokensUsd;
  const completionCost = (completionTokens / 1_000_000) * caps.costPer1mCompletionTokensUsd;
  return Number((promptCost + completionCost).toFixed(6));
}

export async function completeWithFallback(input: {
  preferredProvider?: ModelProviderId;
  preferredModelId?: string;
  systemInstruction: string;
  userText: string;
  ownerId?: string;
  taskType?: ModelTaskType;
}): Promise<ProviderCompletionResult> {
  const primaryRoute = selectOptimalModelRoute({
    text: input.userText,
    preferredProvider: input.preferredProvider,
    preferredModelId: input.preferredModelId,
  });

  const providersToTry: ModelProviderId[] = [primaryRoute.provider];
  if (primaryRoute.provider !== 'gemini' && hasGeminiApiKey()) {
    providersToTry.push('gemini');
  }
  if (!providersToTry.includes('kestrel-native')) {
    providersToTry.push('kestrel-native');
  }

  let lastError: unknown = null;
  for (const provider of providersToTry) {
    try {
      return await callProviderCompletion({
        provider,
        modelId: provider === primaryRoute.provider ? primaryRoute.modelId : undefined,
        systemInstruction: input.systemInstruction,
        userText: input.userText,
        ownerId: input.ownerId,
        taskType: input.taskType,
      });
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All model providers failed.');
}

