import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTokenUsageBreakdown,
  getQuotaHealthStatus,
  mapRouteToTokenCategory,
} from '../src/utils/tokenAnalytics.ts';
import {
  consumeDailyQuota,
  refundDailyQuota,
  getDailyUsage,
  initSqliteDb,
  listUserTokenEventsSince,
  recordTokenUsage,
  resetSqliteDbForTests,
} from './sqliteDb.ts';

test('mapRouteToTokenCategory maps Vesper routes to clear display buckets', () => {
  assert.equal(mapRouteToTokenCategory('conversational'), 'conversational');
  assert.equal(mapRouteToTokenCategory('website_builder'), 'website_builder');
  assert.equal(mapRouteToTokenCategory('google_search'), 'web_search');
  assert.equal(mapRouteToTokenCategory('verified_database'), 'knowledge_db');
  assert.equal(mapRouteToTokenCategory('coding'), 'coding');
  assert.equal(mapRouteToTokenCategory('image_studio'), 'media_studio');
  assert.equal(mapRouteToTokenCategory('unknown_custom'), 'other');
});

test('getQuotaHealthStatus reports healthy, warning, critical, and unlimited thresholds', () => {
  assert.deepEqual(getQuotaHealthStatus(200_000, 1_500_000, false), {
    pct: 13.3,
    status: 'healthy',
  });
  assert.equal(getQuotaHealthStatus(1_125_000, 1_500_000, false).status, 'warning');
  assert.equal(getQuotaHealthStatus(1_400_000, 1_500_000, false).status, 'critical');
  assert.deepEqual(getQuotaHealthStatus(500_000, null, true), {
    pct: 0,
    status: 'unlimited',
  });
});

test('buildTokenUsageBreakdown buckets hourly usage, averages, categories, and models', () => {
  const startMs = Date.parse('2026-12-25T10:00:00.000Z');
  const breakdown = buildTokenUsageBreakdown({
    windowStartedAt: '2026-12-25T10:00:00.000Z',
    nowMs: startMs + 3 * 3600_000 + 15 * 60_000,
    tokensUsed: 1500,
    promptTokens: 600,
    completionTokens: 900,
    tokensLimit: 1_500_000,
    unlimited: false,
    events: [
      {
        id: 'e1',
        category: 'conversational',
        modelUsed: 'gemini-2.5-flash',
        promptTokens: 200,
        completionTokens: 300,
        totalTokens: 500,
        createdAt: '2026-12-25T10:15:00.000Z',
      },
      {
        id: 'e2',
        category: 'website_builder',
        modelUsed: 'gemini-2.5-pro',
        promptTokens: 400,
        completionTokens: 600,
        totalTokens: 1000,
        createdAt: '2026-12-25T12:40:00.000Z',
      },
    ],
  });

  assert.equal(breakdown.hourlyBuckets.length, 5);
  assert.equal(breakdown.hourlyBuckets[0].totalTokens, 500);
  assert.equal(breakdown.hourlyBuckets[2].totalTokens, 1000);
  assert.equal(breakdown.turns, 2);
  assert.equal(breakdown.avgTokensPerTurn, 750);
  assert.equal(breakdown.estimatedTurnsRemaining, 1998);
  assert.equal(breakdown.byCategory[0].key, 'website_builder');
  assert.equal(breakdown.byCategory[0].sharePct, 66.7);
  assert.equal(breakdown.byModel[0].modelUsed, 'gemini-2.5-pro');
  assert.equal(breakdown.hasGranularEvents, true);
});

test('buildTokenUsageBreakdown gracefully displays aggregate-only pre-v8 balances', () => {
  const startMs = Date.parse('2026-12-25T10:00:00.000Z');
  const breakdown = buildTokenUsageBreakdown({
    windowStartedAt: '2026-12-25T10:00:00.000Z',
    nowMs: startMs + 30 * 60_000,
    tokensUsed: 400,
    promptTokens: 160,
    completionTokens: 240,
    tokensLimit: 1_500_000,
    unlimited: false,
    events: [],
  });

  assert.equal(breakdown.hasGranularEvents, false);
  assert.equal(breakdown.totalTokens, 400);
  assert.equal(breakdown.hourlyBuckets[0].totalTokens, 400);
  assert.equal(breakdown.byCategory.length, 1);
  assert.equal(breakdown.byModel.length, 0);
});

test('sqlite persists and retrieves user-scoped token breakdown events', () => {
  resetSqliteDbForTests();
  initSqliteDb(':memory:');

  const nowIso = new Date(Date.now() - 60_000).toISOString();
  consumeDailyQuota('u_pro', 'pro', false, 'message');
  recordTokenUsage('u_pro', {
    promptTokens: 320,
    completionTokens: 680,
    totalTokens: 1000,
    route: 'google_search',
    modelUsed: 'gemini-2.5-flash',
  });
  recordTokenUsage('u_other', {
    promptTokens: 100,
    completionTokens: 100,
    totalTokens: 200,
    route: 'conversational',
    modelUsed: 'gemini-2.5-flash',
  });

  const events = listUserTokenEventsSince('u_pro', nowIso, 50);
  assert.equal(events.length, 1);
  assert.equal(events[0].category, 'web_search');
  assert.equal(events[0].modelUsed, 'gemini-2.5-flash');
  assert.equal(events[0].totalTokens, 1000);

  const usage = getDailyUsage('u_pro', 'pro', false);
  assert.equal(usage.tokensUsed, 1000);

  resetSqliteDbForTests();
});

test('refundDailyQuota restores message and image quota without dropping below zero', () => {
  resetSqliteDbForTests();
  initSqliteDb(':memory:');

  consumeDailyQuota('u_free', 'free', false, 'message');
  consumeDailyQuota('u_free', 'free', false, 'image');
  assert.equal(getDailyUsage('u_free', 'free', false).messagesUsed, 1);
  assert.equal(getDailyUsage('u_free', 'free', false).imagesUsed, 1);

  refundDailyQuota('u_free', 'message');
  refundDailyQuota('u_free', 'message');
  refundDailyQuota('u_free', 'image');

  const after = getDailyUsage('u_free', 'free', false);
  assert.equal(after.messagesUsed, 0);
  assert.equal(after.imagesUsed, 0);

  resetSqliteDbForTests();
});
