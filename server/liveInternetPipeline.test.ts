import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clearLiveInternetCache,
  extractRealDestinationUrl,
  isTimeSensitiveLiveQuery,
  runLiveInternetSearchPipeline,
  type LiveDirectAnswer,
} from './liveInternetPipeline.ts';
import {
  extractTopicFocusTokens,
  fetchWikipediaAndGoogleEvidence,
  isEvidenceRelevantToQuery,
} from './newsSync.ts';
import { runIndependentAdaptiveTurn } from './independentEngine.ts';
import { analyzeLearningRequest, buildReasoningPlan, classifyVesperIntent } from './core/index.ts';

describe('liveInternetPipeline helpers', () => {
  it('unwraps Bing apiclick.aspx redirect URLs to real publisher destinations', () => {
    const wrapped =
      'https://www.bing.com/news/apiclick.aspx?ref=FexRss&aid=&tid=123&url=https%3A%2F%2Fwww.space.com%2Fspacex-starship-update&c=1';
    assert.equal(
      extractRealDestinationUrl(wrapped),
      'https://www.space.com/spacex-starship-update',
    );
  });

  it('rejects unsafe or malformed URLs', () => {
    assert.equal(extractRealDestinationUrl('javascript:alert(1)'), null);
    assert.equal(extractRealDestinationUrl('data:text/html,hi'), null);
    assert.equal(extractRealDestinationUrl('not a valid url'), null);
    assert.equal(
      extractRealDestinationUrl(
        'https://www.bing.com/news/apiclick.aspx?url=javascript%3Aalert(1)',
      ),
      'https://www.bing.com/news/apiclick.aspx?url=javascript%3Aalert(1)',
    );
  });

  it('detects time-sensitive real-time queries accurately', () => {
    assert.equal(isTimeSensitiveLiveQuery('What is the weather in Tokyo right now?'), true);
    assert.equal(isTimeSensitiveLiveQuery('Bitcoin price today'), true);
    assert.equal(isTimeSensitiveLiveQuery('100 USD to INR exchange rate'), true);
    assert.equal(isTimeSensitiveLiveQuery('SpaceX Starship latest news'), true);
    assert.equal(isTimeSensitiveLiveQuery('Explain binary search trees'), false);
    assert.equal(isTimeSensitiveLiveQuery('What is photosynthesis?'), false);
  });
});

describe('isEvidenceRelevantToQuery multi-token precision', () => {
  it('rejects single-generic-word Wikipedia false positives for multi-token queries', () => {
    const focusTokens = extractTopicFocusTokens('What is HTTPS and TLS encryption?');
    assert.equal(
      isEvidenceRelevantToQuery({
        title: 'Email encryption',
        bodyText: 'Email encryption encrypts email messages using PGP or S/MIME.',
        focusTokens,
      }),
      false,
    );
    assert.equal(
      isEvidenceRelevantToQuery({
        title: 'HTTPS',
        bodyText: 'HTTPS uses Transport Layer Security (TLS) encryption over HTTP.',
        focusTokens,
      }),
      true,
    );
  });
});

describe('runIndependentAdaptiveTurn live direct answer rendering', () => {
  it('renders live weather direct answer at the top with source link and UTC timestamp', async () => {
    const fetchedAt = '2026-12-31T05:35:00.000Z';
    const mockDirect: LiveDirectAnswer = {
      kind: 'weather',
      headline: 'Live Weather — Tokyo, Japan',
      summary: 'Currently **11.2°C (52°F)** with **clear sky** in Tokyo, Japan.',
      details: ['**Condition:** Clear sky', '**Humidity:** 45%', '**Wind:** 8 km/h'],
      sourceTitle: 'Open-Meteo Live Weather — Tokyo',
      sourceUri: 'https://open-meteo.com/',
      fetchedAt,
    };

    const userText = 'What is the weather in Tokyo right now?';
    const result = await runIndependentAdaptiveTurn({
      authUser: {
        id: 'guest-test',
        email: 'guest@local',
        name: 'Guest',
        role: 'user',
        createdAt: fetchedAt,
      },
      userText,
      history: [],
      reasoningMode: 'balanced',
      detectedLanguage: {
        code: 'en',
        name: 'English',
        isCodeSwitched: false,
        confidence: 0.99,
        bcp47: 'en-US',
      },
      verifiedFacts: [
        {
          id: 'stale-1',
          topic: 'Tokyo weather overview',
          summary: 'Tokyo has a humid subtropical climate.',
          category: 'geography',
          sourceUrls: ['https://vesper.local/stale'],
          sourceTitles: ['Stale Local Note'],
          confidence: 0.9,
          verifiedAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
      ],
      authorizedDocChunks: [],
      activeProjects: [],
      greetingQuotes: [],
      memoryNotes: [],
      memoryNotesUsed: [],
      internetLookupEnabled: true,
      vesperIntent: classifyVesperIntent(userText, { hasExistingWebsiteArtifact: false }),
      reasoningPlan: buildReasoningPlan(userText),
      learningPlan: analyzeLearningRequest(userText),
      fetchEvidence: async () => ({
        contextText: `Live Direct Answer (${mockDirect.headline}): ${mockDirect.summary}`,
        sources: [{ title: mockDirect.sourceTitle, uri: mockDirect.sourceUri, fetchedAt }],
        fetchedAt,
        directAnswer: mockDirect,
        liveProviders: ['open_meteo_weather'],
        isTimeSensitive: true,
      }),
    });

    assert.equal(result.retrievedFromInternet, true);
    assert.equal(result.verificationStatus, 'verified_web');
    assert.ok(result.replyText.startsWith('### Live Weather — Tokyo, Japan'));
    assert.ok(result.replyText.includes('11.2°C (52°F)'));
    assert.ok(result.replyText.includes('Open-Meteo Live Weather — Tokyo'));
    assert.ok(result.replyText.includes('2026-12-31 05:35 UTC'));
    assert.ok(!result.replyText.includes('Verified Local Knowledge'));
    const liveStep = result.steps.find((s) => s.label === 'Always-On Live Internet Pipeline');
    assert.ok(liveStep?.detail.includes('open_meteo_weather'));
  });
});

describe('live internet search pipeline integration', () => {
  it('fetches live results with real URLs and bypasses cache for time-sensitive queries', async () => {
    clearLiveInternetCache();
    const res = await runLiveInternetSearchPipeline('SpaceX Starship latest news', {
      maxResults: 5,
    });
    assert.equal(res.isTimeSensitive, true);
    assert.equal(res.fromCache, false);
    if (res.providersSucceeded.length > 0) {
      assert.ok(res.results.length > 0, 'Expected live search results when providers succeeded');
      for (const r of res.results) {
        assert.match(r.uri, /^https?:\/\//);
        assert.ok(!r.uri.includes('apiclick.aspx'), 'Expected Bing redirect URLs to be unwrapped');
      }
    }
  });

  it('fetches live evidence end-to-end via fetchWikipediaAndGoogleEvidence', async () => {
    const ev = await fetchWikipediaAndGoogleEvidence('100 USD to INR');
    assert.equal(ev.isTimeSensitive, true);
    assert.ok(ev.fetchedAt);
    if (ev.directAnswer) {
      assert.equal(ev.directAnswer.kind, 'currency_fx');
      assert.ok(ev.directAnswer.summary.includes('USD'));
      assert.ok(ev.directAnswer.summary.includes('INR'));
    }
  });
});
