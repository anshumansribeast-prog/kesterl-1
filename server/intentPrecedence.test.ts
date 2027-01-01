import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveTurnRoutePrecedence } from './intentPrecedence.ts';
import {
  getLiveProviderHealthSnapshot,
  resetLiveProviderHealth,
} from './liveInternetPipeline.ts';
import type { ChatMessage } from '../src/types/assistant.ts';

describe('resolveTurnRoutePrecedence unified router', () => {
  const cases: Array<{
    prompt: string;
    expected: 'image_generation' | 'animated_video' | 'website_builder' | 'chat_or_live_web';
    forceRoute?: 'auto' | 'website_builder' | 'image';
  }> = [
    // Website Builder must win over video/image/live-data keywords
    { prompt: 'Create a video streaming website', expected: 'website_builder' },
    { prompt: 'Build a video editing app', expected: 'website_builder' },
    { prompt: 'Create a video gallery page', expected: 'website_builder' },
    { prompt: 'Make a reel downloader tool', expected: 'website_builder' },
    { prompt: 'Build a crypto price tracker dashboard', expected: 'website_builder' },
    { prompt: 'Build a weather app for mobile', expected: 'website_builder' },
    { prompt: 'Create a clothing store website with a short description', expected: 'website_builder' },
    { prompt: 'Make a SaaS homepage with promo intro section and animation', expected: 'website_builder' },
    { prompt: 'Build a podcast website with logo showcase', expected: 'website_builder' },
    { prompt: 'Clone https://example.com promo page', expected: 'website_builder' },
    { prompt: 'Make an animated video about Mars', expected: 'website_builder', forceRoute: 'website_builder' },
    // True standalone Animated Video requests still route to Video Studio
    { prompt: 'Make an animated video about black holes', expected: 'animated_video' },
    { prompt: 'Create a motion graphic explainer for CMMS', expected: 'animated_video' },
    { prompt: 'अंतरिक्ष पर एक एनिमेटेड वीडियो बनाओ', expected: 'animated_video' },
    // True standalone Image Studio requests still route to Vector Studio
    { prompt: '/imagine futuristic mountain observatory', expected: 'image_generation' },
    { prompt: 'Generate a minimal geometric logo', expected: 'image_generation' },
    { prompt: 'Make a coffee shop poster', expected: 'image_generation', forceRoute: 'image' },
    // Live Web & Normal Chat queries must NOT trigger Website/Video/Image
    { prompt: 'What is the weather in Tokyo right now?', expected: 'chat_or_live_web' },
    { prompt: '100 USD to INR', expected: 'chat_or_live_web' },
    { prompt: 'Bitcoin price today', expected: 'chat_or_live_web' },
    { prompt: 'SpaceX Starship latest news', expected: 'chat_or_live_web' },
    { prompt: 'Explain binary search in TypeScript', expected: 'chat_or_live_web' },
  ];

  for (const tc of cases) {
    it(`routes "${tc.prompt}" (${tc.forceRoute ?? 'auto'}) -> ${tc.expected}`, () => {
      const res = resolveTurnRoutePrecedence({
        trimmed: tc.prompt,
        history: [],
        forceRoute: tc.forceRoute,
      });
      assert.equal(res.route, tc.expected, `Expected ${tc.expected}, got ${res.route} (${res.reason})`);
    });
  }

  it('ignores previous animated video artifacts during follow-up website edits', () => {
    const videoHistory: ChatMessage[] = [
      {
        id: 'm1',
        role: 'assistant',
        content: 'Video player',
        createdAt: new Date().toISOString(),
        artifact: {
          id: 'video-123',
          title: 'Black Holes (Animated Video)',
          html: '<html data-kestrel-artifact="video"><body>player</body></html>',
          createdAt: new Date().toISOString(),
        },
      },
    ];
    const res = resolveTurnRoutePrecedence({
      trimmed: 'add a pricing section',
      history: videoHistory,
    });
    assert.equal(res.route, 'chat_or_live_web');
    assert.equal(res.isFollowUpWebsiteEdit, false);
  });

  it('treats follow-up edits on real webpage artifacts as website_builder', () => {
    const siteHistory: ChatMessage[] = [
      {
        id: 'm1',
        role: 'assistant',
        content: 'Site built',
        createdAt: new Date().toISOString(),
        artifact: {
          id: 'site-123',
          title: 'Ember Roast Cafe',
          html: '<!doctype html><html><body><header>Ember Roast</header><main></main></body></html>',
          createdAt: new Date().toISOString(),
        },
      },
    ];
    const res = resolveTurnRoutePrecedence({
      trimmed: 'add a pricing section',
      history: siteHistory,
    });
    assert.equal(res.route, 'website_builder');
    assert.equal(res.isFollowUpWebsiteEdit, true);
  });
});

describe('live provider health snapshot', () => {
  it('reports all primary and backup providers cleanly when healthy', () => {
    resetLiveProviderHealth();
    const snap = getLiveProviderHealthSnapshot();
    const ids = snap.map((s) => s.provider);
    assert.ok(ids.includes('bing_web'));
    assert.ok(ids.includes('bing_news'));
    assert.ok(ids.includes('coinbase_crypto'));
    assert.ok(ids.includes('frankfurter_fx'));
    assert.ok(ids.includes('bbc_rss'));
    assert.ok(ids.includes('npr_rss'));
    assert.ok(snap.every((s) => s.circuitOpen === false));
  });
});
