import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { VerifiedFact } from '../types/assistant.ts';
import {
  cosineSimilarity,
  detectConversationalIntent,
  detectNewsOrTimeSensitiveIntent,
  detectWebsiteIntent,
  extractHtmlArtifact,
  extractUrlsFromText,
  findMatchingVerifiedFacts,
  needsLiveWebEvidenceQuery,
} from './knowledgeEngine.ts';

const SAMPLE_FACTS: VerifiedFact[] = [
  {
    id: 'fact-1',
    topic: 'Node.js 22 LTS Active Release Status',
    summary:
      'Node.js 22 entered Long Term Support (LTS) codenamed Jod with V8 12.4 and require(esm) support.',
    category: 'Technology',
    sourceUrls: ['https://nodejs.org/en/about/previous-releases'],
    sourceTitles: ['Node.js Previous Releases'],
    embedding: [0.1, 0.9, 0.2],
    confidence: 0.95,
    verifiedAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 'fact-unverified',
    topic: 'Unverified Rumor Without Links',
    summary: 'Should be ignored because sourceUrls is empty.',
    category: 'News',
    sourceUrls: [],
    sourceTitles: [],
    confidence: 0.2,
    verifiedAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  },
];

describe('knowledgeEngine', () => {
  it('computes bounded cosine similarity safely', () => {
    assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
    assert.equal(cosineSimilarity([], []), 0);
    assert.equal(cosineSimilarity([1, 0], [1, 0, 1]), 0);
  });

  it('detects casual greetings as conversational', () => {
    assert.equal(detectConversationalIntent('hey how are you?'), true);
    assert.equal(detectConversationalIntent('Hello Kestrel!'), true);
    assert.equal(detectConversationalIntent('What is the capital of France?'), false);
  });

  it('detects news and time-sensitive confirmation queries', () => {
    assert.equal(
      detectNewsOrTimeSensitiveIntent('Give me the latest confirmed news on AI policy today'),
      true,
    );
    assert.equal(detectNewsOrTimeSensitiveIntent('How do JS promises work?'), false);
  });

  it('extracts valid HTTP/HTTPS URLs safely for verification', () => {
    const urls = extractUrlsFromText(
      'Please verify https://www.reuters.com/world/ and ignore javascript:alert(1) or ftp://example.com.',
    );
    assert.deepEqual(urls, ['https://www.reuters.com/world/']);
  });

  it('matches only verified facts that include confirmed sourceUrls', () => {
    const matches = findMatchingVerifiedFacts(
      'What is the Node.js 22 LTS release status?',
      SAMPLE_FACTS,
      [0.1, 0.92, 0.18],
      0.3,
    );
    assert.equal(matches.length, 1);
    assert.equal(matches[0].fact.id, 'fact-1');
  });

  it('detects website creation intent without hijacking project audit prompts', () => {
    assert.equal(
      detectWebsiteIntent('Create a portfolio website for my studio'),
      true,
    );
    assert.equal(
      detectWebsiteIntent('Audit my website cosmso.punah.pro'),
      false,
    );
  });

  it('extracts self-contained HTML artifacts and decodes HTML entities cleanly', () => {
    const sample =
      'Here is your site:\n```html\n<!doctype html><html><head><title>Atlas &amp; Co Studio</title></head><body><h1>Hello</h1></body></html>\n```';
    const artifact = extractHtmlArtifact(sample);
    assert.ok(artifact);
    assert.equal(artifact.title, 'Atlas & Co Studio');
    assert.match(artifact.html, /<h1>Hello<\/h1>/);
  });

  it('skips live web evidence scraping on coding/creative/conversational turns unless factual lookup is needed', () => {
    assert.equal(needsLiveWebEvidenceQuery('Write a clean TypeScript debounce function', 0.1), false);
    assert.equal(needsLiveWebEvidenceQuery('Write a poem about autumn rain', 0.1), false);
    assert.equal(needsLiveWebEvidenceQuery('Hey Kestrel how are you?', 0.1), false);
    assert.equal(needsLiveWebEvidenceQuery('Explain Raft consensus leader election', 0.8), false);
    assert.equal(needsLiveWebEvidenceQuery('Explain Raft consensus leader election', 0.1), true);
    assert.equal(
      needsLiveWebEvidenceQuery('Latest TypeScript 5.8 news today', 0.9, { shouldSearchLiveWeb: true }),
      true,
    );
    assert.equal(needsLiveWebEvidenceQuery('microorganism', 0.1), true);
    assert.equal(needsLiveWebEvidenceQuery('define osmosis', 0.1), true);
    assert.equal(needsLiveWebEvidenceQuery('what does my organs do', 0.48), true);
    assert.equal(needsLiveWebEvidenceQuery('what is microorganism', 0.1), true);
  });

  it('matches plural queries against singular scientific verified facts via stemming', () => {
    const bioFacts: VerifiedFact[] = [
      {
        id: 'fact-organ',
        topic: 'Human Organ Systems & Anatomy',
        summary: 'An organ is a collection of tissues performing vital physiological work such as pumping blood (heart) or filtering waste (kidneys).',
        category: 'Biology',
        sourceUrls: ['https://en.wikipedia.org/wiki/Organ_(biology)'],
        sourceTitles: ['Wikipedia — Organ'],
        confidence: 0.99,
        verifiedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const matches = findMatchingVerifiedFacts('what do human organs do', bioFacts, undefined, 0.3);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].fact.id, 'fact-organ');
  });
});
