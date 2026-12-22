import assert from 'node:assert/strict';
import test from 'node:test';
import dotenv from 'dotenv';
import {
  getVoiceProviderCatalog,
  synthesizeWithVoiceProvider,
  testVoiceProvider,
} from './voiceProviderService.ts';
import { DEFAULT_KESTREL_SYSTEM_PROMPT } from '../src/utils/promptBuilder.ts';

dotenv.config();

test('voice provider catalog exposes comparison metadata and reflects real env config', async () => {
  const catalog = await getVoiceProviderCatalog();
  const ids = catalog.map((c) => c.id);
  for (const required of ['gemini', 'elevenlabs', 'azure', 'openai', 'google-cloud', 'browser']) {
    assert.ok(ids.includes(required as typeof ids[number]), `Missing provider ${required}`);
  }
  const browser = catalog.find((c) => c.id === 'browser');
  assert.equal(browser?.configured, true);

  const gemini = catalog.find((c) => c.id === 'gemini');
  assert.ok(gemini && gemini.voices.length >= 4);
  assert.equal(gemini.configured, Boolean(process.env.GEMINI_API_KEY?.trim()));
});

test('unconfigured neural providers fail honestly with clear env guidance', async () => {
  const checks: Array<{ provider: 'elevenlabs' | 'openai' | 'azure' | 'google-cloud'; envHint: string }> = [
    { provider: 'elevenlabs', envHint: 'ELEVENLABS_API_KEY' },
    { provider: 'openai', envHint: 'OPENAI_API_KEY' },
    { provider: 'azure', envHint: 'AZURE_SPEECH_KEY' },
    { provider: 'google-cloud', envHint: 'GOOGLE_CLOUD_TTS_API_KEY' },
  ];

  for (const check of checks) {
    if (check.provider === 'elevenlabs' && process.env.ELEVENLABS_API_KEY) continue;
    if (check.provider === 'openai' && process.env.OPENAI_API_KEY) continue;
    if (check.provider === 'azure' && process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) continue;
    if (check.provider === 'google-cloud' && process.env.GOOGLE_CLOUD_TTS_API_KEY) continue;

    const res = await synthesizeWithVoiceProvider({
      text: 'Hello Kestrel test',
      provider: check.provider,
      language: 'en',
    });
    assert.equal(res.ok, false, `${check.provider} should fail honestly when unconfigured`);
    assert.ok(res.error?.includes(check.envHint), `${check.provider} error should mention ${check.envHint}, got: ${res.error}`);
    assert.equal(res.audioBase64, undefined);
  }
});

test('empty or whitespace-only text returns honest error', async () => {
  const res = await synthesizeWithVoiceProvider({
    text: '   \n\t  ',
    provider: 'gemini',
  });
  assert.equal(res.ok, false);
  assert.match(res.error || '', /No speakable text/i);
});

test('system prompt includes dual-mode intelligence, Hinglish continuity, and anti-lazy-refusal', () => {
  assert.match(DEFAULT_KESTREL_SYSTEM_PROMPT, /MODE A/i);
  assert.match(DEFAULT_KESTREL_SYSTEM_PROMPT, /MODE B/i);
  assert.match(DEFAULT_KESTREL_SYSTEM_PROMPT, /Hinglish/i);
  assert.match(DEFAULT_KESTREL_SYSTEM_PROMPT, /NEVER GIVE UP TOO EARLY/i);
});

test('live Gemini TTS synthesizes Hindi and English cleanly and caches repeat requests', async (t) => {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    t.skip('GEMINI_API_KEY is not set');
    return;
  }

  const hiRes = await testVoiceProvider({
    provider: 'gemini',
    voiceId: 'Zephyr',
    language: 'hi',
  });
  console.log('[voice-test:hi]', {
    ok: hiRes.ok,
    voiceId: hiRes.voiceId,
    locale: hiRes.locale,
    mimeType: hiRes.mimeType,
    latencyMs: hiRes.latencyMs,
    bytes: hiRes.audioBase64 ? Buffer.from(hiRes.audioBase64, 'base64').byteLength : 0,
    error: hiRes.error,
  });
  assert.equal(hiRes.ok, true, `Hindi TTS failed: ${hiRes.error}`);
  assert.equal(hiRes.locale, 'hi-IN');
  assert.ok((hiRes.audioBase64?.length ?? 0) > 500, 'Expected real Hindi audio payload');

  // Repeat Hindi call should hit in-memory SHA-256 cache instantly
  const hiCached = await testVoiceProvider({
    provider: 'gemini',
    voiceId: 'Zephyr',
    language: 'hi',
  });
  assert.equal(hiCached.ok, true);
  assert.equal(hiCached.cached, true);
  assert.ok(hiCached.latencyMs <= 15);

  const enRes = await testVoiceProvider({
    provider: 'gemini',
    voiceId: 'Zephyr',
    language: 'en',
  });
  console.log('[voice-test:en]', {
    ok: enRes.ok,
    voiceId: enRes.voiceId,
    locale: enRes.locale,
    mimeType: enRes.mimeType,
    latencyMs: enRes.latencyMs,
    bytes: enRes.audioBase64 ? Buffer.from(enRes.audioBase64, 'base64').byteLength : 0,
    error: enRes.error,
  });
  assert.equal(enRes.ok, true, `English TTS failed: ${enRes.error}`);
  assert.equal(enRes.locale, 'en-IN');
  assert.ok((enRes.audioBase64?.length ?? 0) > 500, 'Expected real English audio payload');
});
