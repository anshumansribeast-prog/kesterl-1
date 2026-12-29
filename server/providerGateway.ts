import { PRIMARY_MODEL } from '../../src/utils/modelRouter.ts';

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter' | 'ollama';
export type ChatRole = 'system' | 'user' | 'assistant';

export interface ProviderChatMessage {
  role: ChatRole;
  content: string;
}

export interface ConfiguredProviderModel {
  id: string;
  provider: ProviderId;
  displayName: string;
}

export interface ProviderCompletion {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  provider: ProviderId;
  choices: Array<{ index: number; message: { role: 'assistant'; content: string }; finish_reason: string }>;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number; estimated: boolean };
  latencyMs: number;
  fallbackFrom?: ProviderId;
}

export interface ProviderChatInput {
  messages: ProviderChatMessage[];
  provider?: ProviderId;
  model?: string;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

interface ProviderConfig extends ConfiguredProviderModel {
  apiKey?: string;
  baseUrl: string;
}

class ProviderRequestError extends Error {
  constructor(
    message: string,
    readonly provider: ProviderId,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ProviderRequestError';
  }
}

const cooldownUntil = new Map<ProviderId, number>();

function modelName(provider: ProviderId): string | null {
  switch (provider) {
    case 'gemini': return process.env.GEMINI_CHAT_MODEL?.trim() || PRIMARY_MODEL;
    case 'openai': return process.env.OPENAI_CHAT_MODEL?.trim() || null;
    case 'anthropic': return process.env.ANTHROPIC_CHAT_MODEL?.trim() || null;
    case 'groq': return process.env.GROQ_CHAT_MODEL?.trim() || null;
    case 'openrouter': return process.env.OPENROUTER_CHAT_MODEL?.trim() || null;
    case 'ollama': return process.env.OLLAMA_MODEL?.trim() || null;
  }
}

function providerConfig(provider: ProviderId): ProviderConfig | null {
  const model = modelName(provider);
  if (!model) return null;
  switch (provider) {
    case 'gemini': {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      return apiKey ? { id: model, provider, displayName: 'Google Gemini', apiKey, baseUrl: 'https://generativelanguage.googleapis.com/v1beta' } : null;
    }
    case 'openai': {
      const apiKey = process.env.OPENAI_API_KEY?.trim();
      return apiKey ? { id: model, provider, displayName: 'OpenAI', apiKey, baseUrl: 'https://api.openai.com/v1' } : null;
    }
    case 'anthropic': {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
      return apiKey ? { id: model, provider, displayName: 'Anthropic Claude', apiKey, baseUrl: 'https://api.anthropic.com/v1' } : null;
    }
    case 'groq': {
      const apiKey = process.env.GROQ_API_KEY?.trim();
      return apiKey ? { id: model, provider, displayName: 'Groq', apiKey, baseUrl: 'https://api.groq.com/openai/v1' } : null;
    }
    case 'openrouter': {
      const apiKey = process.env.OPENROUTER_API_KEY?.trim();
      return apiKey ? { id: model, provider, displayName: 'OpenRouter', apiKey, baseUrl: 'https://openrouter.ai/api/v1' } : null;
    }
    case 'ollama': {
      const rawBase = process.env.OLLAMA_BASE_URL?.trim();
      if (!rawBase) return null;
      try {
        const url = new URL(rawBase);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
        return { id: model, provider, displayName: 'Ollama (local)', baseUrl: url.toString().replace(/\/$/, '') };
      } catch {
        return null;
      }
    }
  }
}

const PROVIDER_ORDER: ProviderId[] = ['gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'ollama'];

function configuredProviders(): ProviderConfig[] {
  const preferred = (process.env.VESPER_PROVIDER_ORDER || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry): entry is ProviderId => PROVIDER_ORDER.includes(entry as ProviderId));
  const order = [...new Set([...preferred, ...PROVIDER_ORDER])];
  return order.map((id) => providerConfig(id)).filter((item): item is ProviderConfig => Boolean(item));
}

export function getConfiguredProviderModels(): ConfiguredProviderModel[] {
  return configuredProviders().map(({ id, provider, displayName }) => ({ id, provider, displayName }));
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function getRequestedProviders(input: ProviderChatInput): ProviderConfig[] {
  const configs = configuredProviders();
  if (input.provider) {
    const requested = configs.find((item) => item.provider === input.provider);
    if (!requested) throw new ProviderRequestError(`Provider "${input.provider}" is not configured on this Vesper server.`, input.provider);
    if (input.model && input.model !== requested.id) {
      throw new ProviderRequestError('The requested model does not match the configured model for this provider.', input.provider, 400);
    }
    return [requested];
  }
  if (input.model) {
    const requested = configs.find((item) => item.id === input.model);
    if (!requested) throw new ProviderRequestError('The requested model is not configured or available.', 'gemini', 400);
    return [requested, ...configs.filter((item) => item.provider !== requested.provider)];
  }
  const now = Date.now();
  const healthy = configs.filter((item) => (cooldownUntil.get(item.provider) || 0) <= now);
  return healthy.length ? healthy : configs;
}

function normalizedMessages(messages: ProviderChatMessage[]): ProviderChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 50) {
    throw new Error('Provide between 1 and 50 chat messages.');
  }
  let total = 0;
  const out = messages.map((message) => {
    if (!message || !['system', 'user', 'assistant'].includes(message.role) || typeof message.content !== 'string') {
      throw new Error('Each message requires a valid role and string content.');
    }
    const content = message.content.trim();
    total += content.length;
    if (!content) throw new Error('Chat message content cannot be empty.');
    return { role: message.role, content };
  });
  if (total > 100_000) throw new Error('Combined message content exceeds the 100,000-character API limit.');
  return out;
}

function requestBody(config: ProviderConfig, input: ProviderChatInput, stream: boolean): {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
} {
  const messages = normalizedMessages(input.messages);
  const maxTokens = Math.max(1, Math.min(8192, Math.floor(input.maxTokens ?? 2048)));
  const temperature = Math.max(0, Math.min(2, Number.isFinite(input.temperature) ? Number(input.temperature) : 0.7));

  if (config.provider === 'gemini') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    return {
      url: `${config.baseUrl}/models/${encodeURIComponent(config.id)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}${stream ? '&' : '?'}key=${encodeURIComponent(config.apiKey!)}`,
      headers: { 'Content-Type': 'application/json' },
      body: {
        contents,
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      },
    };
  }

  if (config.provider === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    return {
      url: `${config.baseUrl}/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey!,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: config.id,
        max_tokens: maxTokens,
        temperature,
        stream,
        ...(system ? { system } : {}),
        messages: messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content })),
      },
    };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  if (config.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL?.trim() || 'https://vesper.invalid';
    headers['X-Title'] = 'Vesper';
  }
  return {
    url: `${config.baseUrl}/chat/completions`,
    headers,
    body: {
      model: config.id,
      messages,
      max_tokens: maxTokens,
      temperature,
      stream,
    },
  };
}

function extractResponseText(config: ProviderConfig, data: Record<string, any>): string {
  if (config.provider === 'anthropic') {
    return Array.isArray(data.content)
      ? data.content.filter((part: any) => part?.type === 'text' && typeof part.text === 'string').map((part: any) => part.text).join('')
      : '';
  }
  if (config.provider === 'gemini') {
    const parts = data.candidates?.[0]?.content?.parts;
    return Array.isArray(parts) ? parts.filter((part: any) => typeof part?.text === 'string').map((part: any) => part.text).join('') : '';
  }
  const value = data.choices?.[0]?.message?.content;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((part: any) => typeof part?.text === 'string').map((part: any) => part.text).join('');
  return '';
}

function extractUsage(config: ProviderConfig, data: Record<string, any>, prompt: string, answer: string) {
  const promptTokens = Number(config.provider === 'anthropic'
    ? data.usage?.input_tokens
    : config.provider === 'gemini'
      ? data.usageMetadata?.promptTokenCount
      : data.usage?.prompt_tokens);
  const completionTokens = Number(config.provider === 'anthropic'
    ? data.usage?.output_tokens
    : config.provider === 'gemini'
      ? data.usageMetadata?.candidatesTokenCount
      : data.usage?.completion_tokens);
  const actual = Number.isFinite(promptTokens) && promptTokens > 0 && Number.isFinite(completionTokens) && completionTokens >= 0;
  const p = actual ? promptTokens : estimateTokens(prompt);
  const c = actual ? completionTokens : estimateTokens(answer);
  return { prompt_tokens: p, completion_tokens: c, total_tokens: p + c, estimated: !actual };
}

async function callProvider(config: ProviderConfig, input: ProviderChatInput, stream: boolean): Promise<Response> {
  const request = requestBody(config, input, stream);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1000, Math.min(90_000, Number(process.env.VESPER_PROVIDER_TIMEOUT_MS || 35_000))));
  const abort = () => controller.abort();
  input.signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const status = response.status;
      if (status === 429 || status >= 500) cooldownUntil.set(config.provider, Date.now() + (status === 429 ? 45_000 : 20_000));
      throw new ProviderRequestError(`Upstream provider returned HTTP ${status}.`, config.provider, status);
    }
    return response;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ProviderRequestError('Provider request timed out or was cancelled.', config.provider, 408);
    }
    if (error instanceof ProviderRequestError) throw error;
    throw new ProviderRequestError('Network error while contacting the AI provider.', config.provider);
  } finally {
    clearTimeout(timeout);
    input.signal?.removeEventListener('abort', abort);
  }
}

export async function generateChatCompletion(input: ProviderChatInput): Promise<ProviderCompletion> {
  const messages = normalizedMessages(input.messages);
  const prompt = messages.map((m) => m.content).join('\n');
  const providers = getRequestedProviders(input);
  if (providers.length === 0) throw new Error('No AI provider is configured. Add at least one server-side provider credential and model.');

  let lastError: unknown;
  const started = Date.now();
  for (const config of providers) {
    try {
      const response = await callProvider(config, { ...input, messages }, false);
      const data = await response.json() as Record<string, any>;
      const content = extractResponseText(config, data);
      if (!content.trim()) throw new ProviderRequestError('The provider returned an empty response.', config.provider);
      cooldownUntil.delete(config.provider);
      const usage = extractUsage(config, data, prompt, content);
      const completion: ProviderCompletion = {
        id: `vresp-${cryptoId()}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: config.id,
        provider: config.provider,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
        usage,
        latencyMs: Date.now() - started,
        ...(config.provider !== providers[0].provider ? { fallbackFrom: providers[0].provider } : {}),
      };
      return completion;
    } catch (error) {
      lastError = error;
      const status = error instanceof ProviderRequestError ? error.status : undefined;
      if (status === 400 || status === 401 || status === 403) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All configured AI providers failed.');
}

function cryptoId(): string {
  return Math.random().toString(36).slice(2, 14);
}

function deltaFromSse(config: ProviderConfig, data: Record<string, any>): string {
  if (config.provider === 'anthropic') {
    return data.type === 'content_block_delta' && typeof data.delta?.text === 'string' ? data.delta.text : '';
  }
  if (config.provider === 'gemini') {
    const parts = data.candidates?.[0]?.content?.parts;
    return Array.isArray(parts) ? parts.filter((part: any) => typeof part?.text === 'string').map((part: any) => part.text).join('') : '';
  }
  const value = data.choices?.[0]?.delta?.content;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((part: any) => typeof part?.text === 'string').map((part: any) => part.text).join('');
  return '';
}

async function* providerStream(config: ProviderConfig, input: ProviderChatInput): AsyncGenerator<string> {
  const response = await callProvider(config, input, true);
  if (!response.body) throw new ProviderRequestError('Provider did not return a streaming response body.', config.provider);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload && payload !== '[DONE]') {
            try {
              const parsed = JSON.parse(payload) as Record<string, any>;
              const delta = deltaFromSse(config, parsed);
              if (delta) yield delta;
            } catch {
              // Ignore non-JSON keepalive or provider metadata frames.
            }
          }
        }
        newline = buffer.indexOf('\n');
      }
    }
  } finally {
    try { await reader.cancel(); } catch { /* stream already closed */ }
    reader.releaseLock();
  }
}

export async function streamChatCompletion(
  input: ProviderChatInput,
  onDelta: (delta: string) => void,
): Promise<{ provider: ProviderId; model: string; latencyMs: number; fallbackFrom?: ProviderId; estimatedTokens: number }> {
  const messages = normalizedMessages(input.messages);
  const providers = getRequestedProviders(input);
  if (providers.length === 0) throw new Error('No AI provider is configured. Add at least one server-side provider credential and model.');
  const started = Date.now();
  let lastError: unknown;

  for (const config of providers) {
    let emitted = false;
    let output = '';
    try {
      for await (const delta of providerStream(config, { ...input, messages })) {
        emitted = true;
        output += delta;
        onDelta(delta);
      }
      if (!emitted) throw new ProviderRequestError('Provider stream ended without any text.', config.provider);
      cooldownUntil.delete(config.provider);
      return {
        provider: config.provider,
        model: config.id,
        latencyMs: Date.now() - started,
        estimatedTokens: estimateTokens(output),
        ...(config.provider !== providers[0].provider ? { fallbackFrom: providers[0].provider } : {}),
      };
    } catch (error) {
      lastError = error;
      if (emitted) throw error;
      const status = error instanceof ProviderRequestError ? error.status : undefined;
      if (status === 400 || status === 401 || status === 403) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All configured AI providers failed.');
}

export function getProviderHealthSnapshot(): Record<string, { configured: boolean; coolingDown: boolean; cooldownUntil: number }> {
  const now = Date.now();
  const snapshot: Record<string, { configured: boolean; coolingDown: boolean; cooldownUntil: number }> = {};
  for (const provider of PROVIDER_ORDER) {
    const configured = Boolean(providerConfig(provider));
    const until = cooldownUntil.get(provider) || 0;
    snapshot[provider] = { configured, coolingDown: until > now, cooldownUntil: until > now ? until : 0 };
  }
  return snapshot;
}
