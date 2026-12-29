import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  estimateTokens,
  generateChatCompletion,
  getConfiguredProviderModels,
  streamChatCompletion,
} from './providerGateway.ts';

const providerEnvKeys = [
  'GEMINI_API_KEY', 'GEMINI_CHAT_MODEL',
  'OPENAI_API_KEY', 'OPENAI_CHAT_MODEL',
  'ANTHROPIC_API_KEY', 'ANTHROPIC_CHAT_MODEL',
  'GROQ_API_KEY', 'GROQ_CHAT_MODEL',
  'OPENROUTER_API_KEY', 'OPENROUTER_CHAT_MODEL',
  'OLLAMA_BASE_URL', 'OLLAMA_MODEL',
  'VESPER_PROVIDER_ORDER', 'VESPER_PROVIDER_TIMEOUT_MS',
];

async function withProviderEnv<T>(
  changes: Record<string, string | undefined>,
  run: () => Promise<T> | T,
): Promise<T> {
  const previous = new Map<string, string | undefined>();
  for (const key of providerEnvKeys) previous.set(key, process.env[key]);
  for (const key of providerEnvKeys) delete process.env[key];
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('estimateTokens produces a conservative non-zero estimate', () => {
  assert.equal(estimateTokens(''), 1);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('abcde'), 2);
});

test('model discovery exposes configured model metadata without credentials', async () => {
  await withProviderEnv({
    OPENAI_API_KEY: 'test-openai-key',
    OPENAI_CHAT_MODEL: 'gpt-test-model',
    GROQ_API_KEY: 'test-groq-key',
    GROQ_CHAT_MODEL: 'llama-test-model',
    VESPER_PROVIDER_ORDER: 'groq,openai',
  }, () => {
    const models = getConfiguredProviderModels();
    assert.deepEqual(
      models.map(({ provider, id, displayName }) => ({ provider, id, displayName })),
      [
        { provider: 'groq', id: 'llama-test-model', displayName: 'Groq' },
        { provider: 'openai', id: 'gpt-test-model', displayName: 'OpenAI' },
      ],
    );
    assert.equal('apiKey' in models[0], false);
  });
});

test('automatic routing falls back to the next configured provider after an upstream failure', async () => {
  const originalFetch = globalThis.fetch;
  const called: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    called.push(url);
    if (url.startsWith('https://api.openai.com/')) {
      return new Response('temporarily unavailable', { status: 503 });
    }
    if (url.startsWith('https://api.groq.com/')) {
      return new Response(JSON.stringify({
        id: 'mock-groq-completion',
        choices: [{ message: { role: 'assistant', content: 'Fallback response' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 11, completion_tokens: 5, total_tokens: 16 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error('Unexpected mock provider URL.');
  }) as typeof fetch;

  try {
    await withProviderEnv({
      OPENAI_API_KEY: 'test-openai-key',
      OPENAI_CHAT_MODEL: 'gpt-test-model',
      GROQ_API_KEY: 'test-groq-key',
      GROQ_CHAT_MODEL: 'llama-test-model',
      VESPER_PROVIDER_ORDER: 'openai,groq',
      VESPER_PROVIDER_TIMEOUT_MS: '2000',
    }, async () => {
      const completion = await generateChatCompletion({
        messages: [{ role: 'user', content: 'Hello Vesper' }],
      });
      assert.equal(completion.provider, 'groq');
      assert.equal(completion.model, 'llama-test-model');
      assert.equal(completion.fallbackFrom, 'openai');
      assert.equal(completion.choices[0].message.content, 'Fallback response');
      assert.equal(completion.usage.total_tokens, 16);
      assert.equal(completion.usage.estimated, false);
      assert.equal(called.length, 2);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an explicitly requested model is not silently replaced after failure', async () => {
  const originalFetch = globalThis.fetch;
  const called: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    called.push(String(input));
    return new Response('provider unavailable', { status: 503 });
  }) as typeof fetch;

  try {
    await withProviderEnv({
      OPENAI_API_KEY: 'test-openai-key',
      OPENAI_CHAT_MODEL: 'gpt-test-model',
      GROQ_API_KEY: 'test-groq-key',
      GROQ_CHAT_MODEL: 'llama-test-model',
      VESPER_PROVIDER_ORDER: 'openai,groq',
      VESPER_PROVIDER_TIMEOUT_MS: '2000',
    }, async () => {
      await assert.rejects(
        generateChatCompletion({
          model: 'gpt-test-model',
          messages: [{ role: 'user', content: 'Use this exact model.' }],
        }),
        /HTTP 503/,
      );
      assert.equal(called.length, 1);
      assert.match(called[0], /api\.openai\.com/);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streaming parses OpenAI-compatible SSE deltas', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(
    [
      'data: {"choices":[{"delta":{"content":"Hello "}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"Vesper"}}]}',
      '',
      'data: [DONE]',
      '',
      '',
    ].join('\n'),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  )) as typeof fetch;

  try {
    await withProviderEnv({
      GROQ_API_KEY: 'test-groq-key',
      GROQ_CHAT_MODEL: 'llama-test-model',
      VESPER_PROVIDER_ORDER: 'groq',
      VESPER_PROVIDER_TIMEOUT_MS: '2000',
    }, async () => {
      let output = '';
      const result = await streamChatCompletion({
        messages: [{ role: 'user', content: 'Stream a greeting.' }],
      }, (delta) => { output += delta; });
      assert.equal(output, 'Hello Vesper');
      assert.equal(result.provider, 'groq');
      assert.equal(result.model, 'llama-test-model');
      assert.ok(result.estimatedTokens >= 1);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
