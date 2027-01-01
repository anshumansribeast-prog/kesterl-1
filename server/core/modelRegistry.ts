/**
 * Vesper Core — Centralized Model Registry (Phase 3)
 *
 * Single source of truth for model capabilities, limits, tiers, cooldown-aware
 * fallback ordering, and normalized error classification across providers.
 * References PRIMARY_MODEL / FAST_LITE_MODEL from src/utils/modelRouter.ts
 * so cooldown tracking and routing never drift.
 */

import {
  FAST_LITE_MODEL,
  PRIMARY_MODEL,
  isDailyQuotaError,
  isModelCoolingDown,
  isQuotaError,
  isTransientError,
} from '../../src/utils/modelRouter.ts';
import type { VesperCoreModule } from './contracts.ts';

export type RegistryProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'ollama'
  | 'kestrel-native';

export type NormalizedErrorCode =
  | 'quota_daily'
  | 'rate_limit'
  | 'timeout'
  | 'auth'
  | 'unavailable'
  | 'invalid_request'
  | 'network'
  | 'unknown';

export interface ModelCapabilities {
  streaming: boolean;
  jsonSchema: boolean;
  vision: boolean;
  tools: boolean;
  grounding: boolean;
  embeddings: boolean;
  reasoning: boolean;
  contextWindowTokens: number;
  maxOutputTokens: number;
}

export interface RegisteredModelDescriptor {
  id: string;
  provider: RegistryProviderId;
  displayName: string;
  tier: 'flagship' | 'fast' | 'local' | 'embedding';
  defaultTimeoutMs: number;
  maxRetries: number;
  capabilities: ModelCapabilities;
  limitations: string[];
}

export interface NormalizedProviderError {
  code: NormalizedErrorCode;
  retryable: boolean;
  shouldCooldown: boolean;
  suggestedCooldownMs: number;
  message: string;
}

const REGISTRY_MODELS: readonly RegisteredModelDescriptor[] = [
  {
    id: PRIMARY_MODEL,
    provider: 'gemini',
    displayName: 'Gemini Primary Reasoning',
    tier: 'flagship',
    defaultTimeoutMs: 25_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: true,
      vision: true,
      tools: true,
      grounding: true,
      embeddings: false,
      reasoning: true,
      contextWindowTokens: 1_000_000,
      maxOutputTokens: 8_192,
    },
    limitations: ['Subject to upstream API rate limits and daily quota'],
  },
  {
    id: FAST_LITE_MODEL,
    provider: 'gemini',
    displayName: 'Gemini Fast Lite',
    tier: 'fast',
    defaultTimeoutMs: 15_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: true,
      vision: true,
      tools: true,
      grounding: true,
      embeddings: false,
      reasoning: false,
      contextWindowTokens: 1_000_000,
      maxOutputTokens: 8_192,
    },
    limitations: ['Does not expose deep thinkingConfig controls'],
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    displayName: 'OpenAI GPT-4o Mini',
    tier: 'fast',
    defaultTimeoutMs: 20_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: true,
      vision: true,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: false,
      contextWindowTokens: 128_000,
      maxOutputTokens: 16_384,
    },
    limitations: ['Requires OPENAI_API_KEY', 'No built-in Google Search grounding'],
  },
  {
    id: 'gpt-4.1',
    provider: 'openai',
    displayName: 'OpenAI GPT-4.1',
    tier: 'flagship',
    defaultTimeoutMs: 30_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: true,
      vision: true,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: true,
      contextWindowTokens: 1_000_000,
      maxOutputTokens: 32_768,
    },
    limitations: ['Requires OPENAI_API_KEY', 'No built-in Google Search grounding'],
  },
  {
    id: 'claude-3-5-sonnet-latest',
    provider: 'anthropic',
    displayName: 'Anthropic Claude 3.5 Sonnet',
    tier: 'flagship',
    defaultTimeoutMs: 30_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: false,
      vision: true,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: true,
      contextWindowTokens: 200_000,
      maxOutputTokens: 8_192,
    },
    limitations: ['Requires ANTHROPIC_API_KEY', 'No native embeddings or search grounding'],
  },
  {
    id: 'claude-sonnet-4-20250514',
    provider: 'anthropic',
    displayName: 'Anthropic Claude Sonnet 4',
    tier: 'flagship',
    defaultTimeoutMs: 30_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: false,
      vision: true,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: true,
      contextWindowTokens: 200_000,
      maxOutputTokens: 16_384,
    },
    limitations: ['Requires ANTHROPIC_API_KEY', 'No native embeddings or search grounding'],
  },
  {
    id: 'llama-3.3-70b-versatile',
    provider: 'groq',
    displayName: 'Groq Llama 3.3 70B',
    tier: 'fast',
    defaultTimeoutMs: 12_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: true,
      vision: false,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: false,
      contextWindowTokens: 131_072,
      maxOutputTokens: 8_192,
    },
    limitations: ['Text-only', 'Requires GROQ_API_KEY'],
  },
  {
    id: 'openrouter/auto',
    provider: 'openrouter',
    displayName: 'OpenRouter Auto Gateway',
    tier: 'fast',
    defaultTimeoutMs: 25_000,
    maxRetries: 2,
    capabilities: {
      streaming: true,
      jsonSchema: false,
      vision: false,
      tools: false,
      grounding: false,
      embeddings: false,
      reasoning: false,
      contextWindowTokens: 128_000,
      maxOutputTokens: 4_096,
    },
    limitations: ['Capabilities vary by upstream routed model', 'Requires OPENROUTER_API_KEY'],
  },
  {
    id: 'qwen2.5-coder',
    provider: 'ollama',
    displayName: 'Ollama Qwen 2.5 Coder (Local)',
    tier: 'local',
    defaultTimeoutMs: 45_000,
    maxRetries: 1,
    capabilities: {
      streaming: true,
      jsonSchema: false,
      vision: false,
      tools: false,
      grounding: false,
      embeddings: false,
      reasoning: true,
      contextWindowTokens: 32_768,
      maxOutputTokens: 4_096,
    },
    limitations: ['Requires local OLLAMA_BASE_URL', 'Latency depends on host hardware'],
  },
  {
    id: 'kestrel-autonomous-v2',
    provider: 'kestrel-native',
    displayName: 'Vesper Local Corpus Engine',
    tier: 'local',
    defaultTimeoutMs: 5_000,
    maxRetries: 0,
    capabilities: {
      streaming: false,
      jsonSchema: false,
      vision: false,
      tools: true,
      grounding: false,
      embeddings: false,
      reasoning: false,
      contextWindowTokens: 16_000,
      maxOutputTokens: 4_096,
    },
    limitations: ['Deterministic corpus/tool synthesis only — not a neural LLM'],
  },
];

const MODEL_MAP = new Map<string, RegisteredModelDescriptor>(
  REGISTRY_MODELS.map((m) => [m.id, m]),
);

export function listRegisteredModels(provider?: RegistryProviderId): RegisteredModelDescriptor[] {
  if (!provider) return [...REGISTRY_MODELS];
  return REGISTRY_MODELS.filter((m) => m.provider === provider);
}

export function getModelDescriptor(modelId: string): RegisteredModelDescriptor | undefined {
  return MODEL_MAP.get(modelId);
}

export function getModelCapabilities(modelId: string): ModelCapabilities | undefined {
  return MODEL_MAP.get(modelId)?.capabilities;
}

export function getDefaultModelForProvider(provider: RegistryProviderId): string {
  switch (provider) {
    case 'gemini':
      return PRIMARY_MODEL;
    case 'openai':
      return 'gpt-4o-mini';
    case 'anthropic':
      return 'claude-3-5-sonnet-latest';
    case 'groq':
      return 'llama-3.3-70b-versatile';
    case 'openrouter':
      return 'openrouter/auto';
    case 'ollama':
      return process.env.OLLAMA_MODEL?.trim() || 'qwen2.5-coder';
    default:
      return 'kestrel-autonomous-v2';
  }
}

export function normalizeProviderError(err: unknown): NormalizedProviderError {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown provider error');
  const lower = raw.toLowerCase();

  if (isDailyQuotaError(err)) {
    return {
      code: 'quota_daily',
      retryable: false,
      shouldCooldown: true,
      suggestedCooldownMs: 60 * 60 * 1000,
      message: 'Provider daily quota exhausted; switching to fallback model.',
    };
  }
  if (isQuotaError(err) || lower.includes('http 429')) {
    return {
      code: 'rate_limit',
      retryable: true,
      shouldCooldown: true,
      suggestedCooldownMs: 45_000,
      message: 'Provider rate limit hit; retrying or falling back.',
    };
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('api key') || lower.includes('unauthorized')) {
    return {
      code: 'auth',
      retryable: false,
      shouldCooldown: false,
      suggestedCooldownMs: 0,
      message: 'Provider authentication failed or key is missing.',
    };
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborterror')) {
    return {
      code: 'timeout',
      retryable: true,
      shouldCooldown: true,
      suggestedCooldownMs: 20_000,
      message: 'Provider request timed out.',
    };
  }
  if (lower.includes('400') || lower.includes('invalid') || lower.includes('malformed')) {
    return {
      code: 'invalid_request',
      retryable: false,
      shouldCooldown: false,
      suggestedCooldownMs: 0,
      message: raw.slice(0, 200),
    };
  }
  if (lower.includes('econnrefused') || lower.includes('enotfound') || lower.includes('fetch failed') || lower.includes('network')) {
    return {
      code: 'network',
      retryable: true,
      shouldCooldown: true,
      suggestedCooldownMs: 30_000,
      message: 'Network failure reaching upstream provider.',
    };
  }
  if (isTransientError(err) || lower.includes('503') || lower.includes('502')) {
    return {
      code: 'unavailable',
      retryable: true,
      shouldCooldown: true,
      suggestedCooldownMs: 30_000,
      message: 'Provider temporarily unavailable.',
    };
  }
  return {
    code: 'unknown',
    retryable: false,
    shouldCooldown: false,
    suggestedCooldownMs: 0,
    message: raw.slice(0, 200),
  };
}

export function resolveFallbackChain(options: {
  configuredProviders: ReadonlyArray<RegistryProviderId>;
  cooldownMap?: ReadonlyMap<string, number>;
  requiredCapabilities?: ReadonlyArray<keyof Pick<ModelCapabilities, 'streaming' | 'jsonSchema' | 'vision' | 'tools' | 'grounding' | 'reasoning'>>;
  nowMs?: number;
}): RegisteredModelDescriptor[] {
  const nowMs = options.nowMs ?? Date.now();
  const allowedProviders = new Set(options.configuredProviders);
  const reqCaps = options.requiredCapabilities ?? [];

  const candidates = REGISTRY_MODELS.filter((m) => {
    if (!allowedProviders.has(m.provider)) return false;
    return reqCaps.every((cap) => Boolean(m.capabilities[cap]));
  });

  const healthy = candidates.filter((m) =>
    options.cooldownMap ? !isModelCoolingDown(options.cooldownMap, m.id, nowMs) : true,
  );
  const cooling = candidates.filter((m) =>
    options.cooldownMap ? isModelCoolingDown(options.cooldownMap, m.id, nowMs) : false,
  );

  // Order healthy models: gemini flagship/fast -> external flagship/fast -> local
  const rank = (m: RegisteredModelDescriptor): number => {
    if (m.provider === 'gemini' && m.id === PRIMARY_MODEL) return 1;
    if (m.provider === 'gemini' && m.id === FAST_LITE_MODEL) return 2;
    if (m.provider === 'openai') return m.tier === 'flagship' ? 3 : 4;
    if (m.provider === 'anthropic') return 5;
    if (m.provider === 'groq') return 6;
    if (m.provider === 'openrouter') return 7;
    if (m.provider === 'ollama') return 8;
    return 9;
  };

  return [
    ...healthy.sort((a, b) => rank(a) - rank(b)),
    ...cooling.sort((a, b) => rank(a) - rank(b)),
  ];
}

export const modelRegistryModule: VesperCoreModule = {
  id: 'vesper-model-registry',
  name: 'Vesper Centralized Model Registry',
  version: '2.0.0',
  category: 'model_registry',
  capabilities: [
    'capability_detection',
    'error_normalization',
    'cooldown_aware_fallback',
    'single_source_model_ids',
  ],
  getHealth: () => ({
    ok: true,
    status: 'healthy',
    detail: `${REGISTRY_MODELS.length} optional provider entries cataloged; core chat runs independently with zero LLM API keys.`,
    checkedAt: new Date().toISOString(),
  }),
};
