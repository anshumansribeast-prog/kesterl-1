import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractStripeEventAction,
  getStripeConfig,
  isStripeMissingCustomerError,
} from './stripeBilling.ts';
import {
  formatTokenCount,
  getSubscriptionPlanById,
  parseStripeReturnParams,
} from '../src/utils/subscriptionPlans.ts';
import {
  consumeDailyQuota,
  getDailyUsage,
  initSqliteDb,
  recordTokenUsage,
  resetSqliteDbForTests,
} from './sqliteDb.ts';
import {
  expandQueryTokens,
  scoreVerifiedFactMatch,
} from '../src/utils/knowledgeEngine.ts';
import { buildReasoningPlan } from './core/reasoningEngine.ts';
import type { VerifiedFact } from '../src/types/assistant.ts';

test('getStripeConfig rejects publishable key pasted as STRIPE_SECRET_KEY', () => {
  const cfg = getStripeConfig({ STRIPE_SECRET_KEY: 'pk_test_12345' });
  assert.equal(cfg.configured, false);
  assert.match(cfg.configurationIssue || '', /publishable key/i);

  const valid = getStripeConfig({ STRIPE_SECRET_KEY: 'sk_test_12345' });
  assert.equal(valid.configured, true);
  assert.equal(valid.mode, 'test');
  assert.equal(valid.configurationIssue, undefined);
});

test('isStripeMissingCustomerError detects resource_missing customer errors', () => {
  assert.equal(
    isStripeMissingCustomerError({
      code: 'resource_missing',
      param: 'customer',
      message: 'No such customer: cus_abc',
    }),
    true,
  );
  assert.equal(
    isStripeMissingCustomerError({
      code: 'card_declined',
      message: 'Your card was declined.',
    }),
    false,
  );
});

test('extractStripeEventAction handles customer.subscription.updated downgrades', () => {
  const canceled = extractStripeEventAction({
    id: 'evt_1',
    type: 'customer.subscription.updated',
    data: {
      object: {
        id: 'sub_123',
        customer: 'cus_123',
        status: 'canceled',
        metadata: { userId: 'usr_1' },
      },
    },
  });
  assert.equal(canceled.type, 'downgrade_free');

  const active = extractStripeEventAction({
    id: 'evt_2',
    type: 'customer.subscription.updated',
    data: {
      object: {
        id: 'sub_123',
        customer: 'cus_123',
        status: 'active',
        metadata: { userId: 'usr_1' },
      },
    },
  });
  assert.equal(active.type, 'ignore');
});

test('parseStripeReturnParams reads hash params even when search has unrelated proxy params', () => {
  const parsed = parseStripeReturnParams(
    '?preview=1&foo=bar',
    '#/chat?stripe=success&session_id=cs_test_1234567890',
  );
  assert.equal(parsed.stripeResult, 'success');
  assert.equal(parsed.sessionId, 'cs_test_1234567890');

  const invalid = parseStripeReturnParams('', '#/chat?stripe=success&session_id=bad');
  assert.equal(invalid.stripeResult, 'success');
  assert.equal(invalid.sessionId, null);
});

test('subscription plans expose token limits and clean formatTokenCount', () => {
  assert.equal(getSubscriptionPlanById('free').maxDailyTokens, 50_000);
  assert.equal(getSubscriptionPlanById('pro').maxDailyTokens, 1_500_000);
  assert.equal(getSubscriptionPlanById('max').maxDailyTokens, null);

  assert.equal(formatTokenCount(0), '0');
  assert.equal(formatTokenCount(12_400), '12.4K');
  assert.equal(formatTokenCount(1_500_000), '1.5M');
  assert.equal(formatTokenCount(null), 'Unlimited');
});

test('sqlite token usage accumulates prompt/completion/total tokens inside 5h window', () => {
  resetSqliteDbForTests();
  initSqliteDb(':memory:');

  const userId = 'usr_token_test';
  consumeDailyQuota(userId, 'pro', false, 'message');
  recordTokenUsage(userId, { promptTokens: 420, completionTokens: 880, totalTokens: 1300 });
  recordTokenUsage(userId, { promptTokens: 100, completionTokens: 200 });

  const usage = getDailyUsage(userId, 'pro', false);
  assert.equal(usage.messagesUsed, 1);
  assert.equal(usage.promptTokens, 520);
  assert.equal(usage.completionTokens, 1080);
  assert.equal(usage.tokensUsed, 1600);
  assert.equal(usage.tokensLimit, 1_500_000);
  assert.equal(usage.remainingTokens, 1_498_400);

  resetSqliteDbForTests();
});

test('knowledge retrieval synonym expansion and bigram boost improve matching', () => {
  const expanded = expandQueryTokens(['postgres', 'auth']);
  assert.ok(expanded.expanded.includes('postgresql'));
  assert.ok(expanded.expanded.includes('oauth'));

  const nowIso = new Date().toISOString();
  const fact: VerifiedFact = {
    id: 'f1',
    topic: 'PostgreSQL Connection Pooling',
    category: 'Databases',
    summary: 'PostgreSQL uses connection pooling and OAuth authentication flows in modern apps.',
    sourceUrls: ['https://www.postgresql.org/docs/'],
    sourceTitles: ['PostgreSQL Docs'],
    confidence: 0.95,
    verifiedAt: nowIso,
    updatedAt: nowIso,
  };
  const unrelated: VerifiedFact = {
    id: 'f2',
    topic: 'Solar System Planets',
    category: 'Astronomy',
    summary: 'Jupiter is the largest gas giant orbiting the Sun.',
    sourceUrls: ['https://science.nasa.gov/'],
    sourceTitles: ['NASA'],
    confidence: 0.95,
    verifiedAt: nowIso,
    updatedAt: nowIso,
  };

  const goodScore = scoreVerifiedFactMatch('postgres connection pooling', fact);
  const badScore = scoreVerifiedFactMatch('postgres connection pooling', unrelated);
  assert.ok(goodScore > 0.7, `Expected strong match, got ${goodScore}`);
  assert.equal(badScore, 0);
});

test('reasoning plan includes multi-part sub-questions and cloud comparison criteria', () => {
  const plan = buildReasoningPlan(
    'Compare AWS vs Vercel for hosting; and also explain Docker scaling trade-offs',
  );
  assert.equal(plan.taskKind, 'comparative');
  assert.ok(plan.subQuestions.length >= 2);
  assert.ok(plan.comparisonDimensions.includes('Scaling model'));
  assert.match(plan.directiveBlock, /Sub-questions to address:/);
});
