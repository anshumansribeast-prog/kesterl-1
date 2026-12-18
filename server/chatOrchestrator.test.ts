import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthUser, VerifiedFact } from '../src/types/assistant.ts';
import { executeKestrelChatTurn } from './chatOrchestrator.ts';

const TEST_USER: AuthUser = {
  id: 'guest-test-user',
  name: 'Guest Explorer',
  email: 'guest@kestrel.local',
  role: 'user',
  isGuest: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const DB_FACTS: VerifiedFact[] = [
  {
    id: 'fact-kestrel-engine-test',
    topic: 'Quantum Telemetry Protocol Spec',
    summary:
      'Kestrel Quantum Telemetry verifies every packet checksum at 60Hz before persisting to the local verified database.',
    category: 'Systems',
    sourceUrls: ['https://example.com/telemetry-spec'],
    sourceTitles: ['Telemetry Spec v2'],
    confidence: 0.97,
    verifiedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const HIGH_DEMAND_ERR = () =>
  Promise.reject(
    new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}',
    ),
  );

test('chatOrchestrator falls back cleanly to Kestrel verified database on Gemini 503 high demand', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-db-${Date.now()}`,
    userText: 'Explain the Quantum Telemetry Protocol Spec.',
    extraVerifiedFacts: DB_FACTS,
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.doesNotMatch(res.assistantMessage.content, /high demand|try again later/i);
  assert.match(res.assistantMessage.content, /60Hz/);
});

test('chatOrchestrator generates real multi-line code autonomously when Gemini hits 503', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-code-${Date.now()}`,
    userText: 'Write quicksort in Python',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.match(res.assistantMessage.content, /```python/);
  assert.match(res.assistantMessage.content, /def quicksort/);
  assert.doesNotMatch(res.assistantMessage.content, /high demand|try again/i);
});

test('chatOrchestrator builds prompt-tailored multi-line website artifact on Gemini 503', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-site-${Date.now()}`,
    userText: 'Build a coffee shop website called Ember Roast',
    forceRoute: 'website_builder',
    deps: {
      hasGeminiKey: () => true,
      generateWebsiteHtml: HIGH_DEMAND_ERR,
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'website_artifact');
  assert.ok(res.assistantMessage.artifact);
  assert.match(res.assistantMessage.artifact!.title, /Ember Roast/i);
  assert.match(res.assistantMessage.artifact!.html, /<!DOCTYPE html>/i);
  assert.ok(res.assistantMessage.artifact!.html.split('\n').length > 40);
  assert.match(res.assistantMessage.artifact!.html, /#d97706/i);
});

test('chatOrchestrator falls back to Wikipedia/News evidence when topic is not in local DB and Gemini spikes', async () => {
  const res = await executeKestrelChatTurn({
    authUser: TEST_USER,
    conversationId: `conv-test-wiki-${Date.now()}`,
    userText: 'Tell me about the Atacama Cosmology Telescope survey',
    deps: {
      hasGeminiKey: () => true,
      embed: async () => undefined,
      generateReply: HIGH_DEMAND_ERR,
      fetchEvidence: async () => ({
        contextText:
          'Wikipedia (Atacama Cosmology Telescope): Located on Cerro Toco in Chile, ACT measured cosmic microwave background polarization.',
        sources: [
          {
            title: 'Wikipedia — Atacama Cosmology Telescope',
            uri: 'https://en.wikipedia.org/wiki/Atacama_Cosmology_Telescope',
          },
        ],
      }),
    },
  });

  assert.equal(res.assistantMessage.providerUsed, 'kestrel-native');
  assert.equal(res.assistantMessage.verificationStatus, 'verified_web');
  assert.match(res.assistantMessage.content, /Atacama Cosmology Telescope|Cerro Toco/i);
  assert.equal(res.assistantMessage.sources?.length, 1);
});
