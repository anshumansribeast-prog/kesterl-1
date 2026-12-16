import type {
  ModelProviderStatus,
  ModelTaskType,
  ModelUsageLog,
} from '../src/types/assistant.ts';
import {
  listModelUsageLogs,
  recordModelUsage,
} from './sqliteDb.ts';

export interface ModelRoutingSelection {
  provider: 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter' | 'ollama' | 'kestrel-native';
  modelId: string;
  taskType: ModelTaskType;
  reason: string;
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
        ? Math.round(
            matching.reduce((sum, l) => sum + l.latencyMs, 0) / totalCalls,
          )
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
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      healthy: Boolean(process.env.GEMINI_API_KEY?.trim()),
      defaultModel: 'gemini-4-hydrogen',
      models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      notes: process.env.GEMINI_API_KEY?.trim()
        ? 'Server-side GEMINI_API_KEY active with Google Search grounding & embeddings.'
        : 'Set GEMINI_API_KEY in environment secrets to enable live Gemini routing.',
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
        : 'Optional: set OPENAI_API_KEY on server for multi-provider fallback.',
    },
    {
      id: 'anthropic',
      name: 'Anthropic-Compatible Provider',
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      healthy: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      defaultModel: 'claude-sonnet-4',
      models: ['claude-sonnet-4'],
      notes: process.env.ANTHROPIC_API_KEY?.trim()
        ? 'Configured via server ANTHROPIC_API_KEY.'
        : 'Optional: set ANTHROPIC_API_KEY on server for reasoning delegation.',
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
        : 'Optional: set GROQ_API_KEY on server for ultra-fast routing.',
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
        : 'Optional: set OPENROUTER_API_KEY on server.',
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
        : 'Optional: set OLLAMA_BASE_URL for local model inference.',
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

  if (
    input.preferredProvider &&
    input.preferredProvider !== 'auto'
  ) {
    const found = providers.find(
      (p) => p.id === input.preferredProvider && p.configured,
    );
    if (found) {
      return {
        provider: found.id as ModelRoutingSelection['provider'],
        modelId: input.preferredModelId || found.defaultModel,
        taskType,
        reason: `Honored user model preference (${found.name}).`,
      };
    }
  }

  const geminiConfigured = providers.find((p) => p.id === 'gemini')?.configured;
  if (geminiConfigured) {
    const modelId =
      taskType === 'simple_chat'
        ? 'gemini-3.5-flash-lite'
        : 'gemini-4-hydrogen';
    return {
      provider: 'gemini',
      modelId,
      taskType,
      reason: `Selected ${modelId} for ${taskType.replace('_', ' ')} reasoning.`,
    };
  }

  const openaiConfigured = providers.find((p) => p.id === 'openai')?.configured;
  if (openaiConfigured) {
    return {
      provider: 'openai',
      modelId: 'gpt-4o-mini',
      taskType,
      reason: 'Selected OpenAI server provider.',
    };
  }

  const groqConfigured = providers.find((p) => p.id === 'groq')?.configured;
  if (groqConfigured) {
    return {
      provider: 'groq',
      modelId: 'llama-3.3-70b-versatile',
      taskType,
      reason: 'Selected Groq server provider.',
    };
  }

  const ollamaConfigured = providers.find((p) => p.id === 'ollama')?.configured;
  if (ollamaConfigured) {
    const ollama = providers.find((p) => p.id === 'ollama')!;
    return {
      provider: 'ollama',
      modelId: ollama.defaultModel,
      taskType,
      reason: 'Selected local Ollama model endpoint.',
    };
  }

  return {
    provider: 'kestrel-native',
    modelId: 'kestrel-autonomous-v2',
    taskType,
    reason: 'Routed to Kestrel Autonomous Native Engine (local SQLite & corpus).',
  };
}

export async function callOptionalExternalProvider(input: {
  provider: ModelRoutingSelection['provider'];
  modelId: string;
  systemInstruction: string;
  userText: string;
}): Promise<string | null> {
  if (input.provider === 'openai' && process.env.OPENAI_API_KEY?.trim()) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        model: input.modelId || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: input.systemInstruction },
          { role: 'user', content: input.userText },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`OpenAI provider error (${res.status})`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  }

  if (input.provider === 'groq' && process.env.GROQ_API_KEY?.trim()) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        model: input.modelId || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: input.systemInstruction },
          { role: 'user', content: input.userText },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Groq provider error (${res.status})`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  }

  if (input.provider === 'ollama' && process.env.OLLAMA_BASE_URL?.trim()) {
    const baseUrl = process.env.OLLAMA_BASE_URL.trim().replace(/\/+$/, '');
    const parsed = new URL(`${baseUrl}/api/generate`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Invalid OLLAMA_BASE_URL scheme.');
    }
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: input.modelId,
        prompt: `${input.systemInstruction}\n\nUser: ${input.userText}`,
        stream: false,
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`Ollama error (${res.status})`);
    const data = (await res.json()) as { response?: string };
    return data.response?.trim() || null;
  }

  return null;
}

export function logModelRouterExecution(input: {
  provider: string;
  modelId: string;
  taskType: ModelTaskType;
  latencyMs: number;
  success: boolean;
  textLength: number;
  errorText?: string;
}): ModelUsageLog {
  return recordModelUsage({
    provider: input.provider,
    modelId: input.modelId,
    taskType: input.taskType,
    latencyMs: input.latencyMs,
    success: input.success,
    estimatedTokens: Math.max(12, Math.ceil(input.textLength / 4)),
    errorText: input.errorText,
  });
}
