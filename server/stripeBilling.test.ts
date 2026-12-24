import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  extractStripeEventAction,
  getPublicStripeStatus,
  getStripeConfig,
  resolveAppOrigin,
} from './stripeBilling.ts';
import {
  resetSqliteDbForTests,
  findUserIdByStripeRefs,
  getStripeIdsForUser,
  getUserSubscription,
  hasProcessedStripeEvent,
  initSqliteDb,
  markStripeEventProcessed,
  setStripeIdsForUser,
  setUserSubscriptionPlan,
} from './sqliteDb.ts';

test('getStripeConfig classifies unconfigured, test, and live keys without leaking secrets', () => {
  const empty = getStripeConfig({});
  assert.equal(empty.configured, false);
  assert.equal(empty.mode, 'unconfigured');
  assert.equal(empty.webhookConfigured, false);

  const testCfg = getStripeConfig({
    STRIPE_SECRET_KEY: 'sk_test_example_placeholder',
    STRIPE_WEBHOOK_SECRET: 'whsec_example_placeholder',
  });
  assert.equal(testCfg.configured, true);
  assert.equal(testCfg.mode, 'test');
  assert.equal(testCfg.webhookConfigured, true);

  const livePub = getPublicStripeStatus(true, {
    STRIPE_SECRET_KEY: 'sk_live_example_placeholder',
    STRIPE_WEBHOOK_SECRET: 'whsec_example_placeholder',
  });
  assert.deepEqual(livePub, {
    configured: true,
    mode: 'live',
    webhookConfigured: true,
    hasStripeSubscription: true,
  });
  assert.equal('secretKey' in livePub, false);
  assert.equal('webhookSecret' in livePub, false);
});

test('resolveAppOrigin enforces http/https and prevents unsafe redirects', () => {
  assert.equal(
    resolveAppOrigin({ appUrl: 'https://vesper.example.com/path' }),
    'https://vesper.example.com',
  );
  assert.equal(
    resolveAppOrigin({ appUrl: 'javascript:alert(1)', hostHeader: 'localhost:3000', protocol: 'http' }),
    'http://localhost:3000',
  );
  assert.equal(
    resolveAppOrigin({
      appUrl: 'https://vesper.example.com',
      originHeader: 'https://staging.vesper.example.com',
      allowedOrigins: new Set(['https://staging.vesper.example.com']),
    }),
    'https://staging.vesper.example.com',
  );
  assert.equal(
    resolveAppOrigin({ hostHeader: 'evil.com/path', protocol: 'https' }),
    'http://localhost:3000',
  );
});

test('extractStripeEventAction maps checkout, invoice, and cancellation events accurately', () => {
  const checkout = extractStripeEventAction({
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_123456',
        mode: 'subscription',
        payment_status: 'paid',
        amount_total: 900,
        customer: 'cus_abc',
        subscription: 'sub_xyz',
        client_reference_id: 'user-42',
        metadata: { userId: 'user-42', billingCycle: 'monthly' },
      },
    },
  });
  assert.equal(checkout.type, 'activate_pro');
  if (checkout.type === 'activate_pro') {
    assert.equal(checkout.userId, 'user-42');
    assert.equal(checkout.amountChargedUsd, 9);
    assert.equal(checkout.billingCycle, 'monthly');
    assert.equal(checkout.stripeCustomerId, 'cus_abc');
    assert.equal(checkout.stripeSubscriptionId, 'sub_xyz');
  }

  const unpaid = extractStripeEventAction({
    id: 'evt_unpaid',
    type: 'checkout.session.completed',
    data: {
      object: {
        mode: 'subscription',
        payment_status: 'unpaid',
      },
    },
  });
  assert.equal(unpaid.type, 'ignore');

  const annualInvoice = extractStripeEventAction({
    id: 'evt_inv',
    type: 'invoice.paid',
    data: {
      object: {
        amount_paid: 8600,
        customer: 'cus_abc',
        subscription: 'sub_xyz',
        metadata: { userId: 'user-42', billingCycle: 'annual' },
      },
    },
  });
  assert.equal(annualInvoice.type, 'activate_pro');
  if (annualInvoice.type === 'activate_pro') {
    assert.equal(annualInvoice.amountChargedUsd, 86);
    assert.equal(annualInvoice.billingCycle, 'annual');
  }

  const cancelled = extractStripeEventAction({
    id: 'evt_del',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_xyz',
        customer: 'cus_abc',
        metadata: { userId: 'user-42' },
      },
    },
  });
  assert.equal(cancelled.type, 'downgrade_free');
  if (cancelled.type === 'downgrade_free') {
    assert.equal(cancelled.userId, 'user-42');
    assert.equal(cancelled.stripeSubscriptionId, 'sub_xyz');
  }

  assert.equal(
    extractStripeEventAction({ id: 'evt_x', type: 'payment_intent.created', data: { object: {} } }).type,
    'ignore',
  );
});

test('SQLite migration v5 persists Stripe IDs, lookups, and webhook idempotency cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vesper-stripe-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  try {
    initSqliteDb(dbPath);
    const sub0 = getUserSubscription('user-stripe-1');
    assert.equal(sub0.planId, 'free');
    assert.equal(Boolean(sub0.hasStripeSubscription), false);

    setStripeIdsForUser('user-stripe-1', {
      stripeCustomerId: 'cus_test_1',
      stripeSubscriptionId: 'sub_test_1',
    });
    const ids = getStripeIdsForUser('user-stripe-1');
    assert.equal(ids.stripeCustomerId, 'cus_test_1');
    assert.equal(ids.stripeSubscriptionId, 'sub_test_1');

    assert.equal(findUserIdByStripeRefs({ stripeCustomerId: 'cus_test_1' }), 'user-stripe-1');
    assert.equal(findUserIdByStripeRefs({ stripeSubscriptionId: 'sub_test_1' }), 'user-stripe-1');
    assert.equal(findUserIdByStripeRefs({ stripeCustomerId: 'cus_missing' }), null);

    setUserSubscriptionPlan('user-stripe-1', 'pro', {
      billingCycle: 'monthly',
      amountChargedUsd: 9,
      paymentMethodLabel: 'Stripe Checkout',
    });
    const sub1 = getUserSubscription('user-stripe-1');
    assert.equal(sub1.planId, 'pro');
    assert.equal(sub1.hasStripeSubscription, true);

    assert.equal(hasProcessedStripeEvent('evt_dup_1'), false);
    markStripeEventProcessed('evt_dup_1', 'checkout.session.completed');
    assert.equal(hasProcessedStripeEvent('evt_dup_1'), true);
    // Duplicate mark should stay safe & idempotent
    markStripeEventProcessed('evt_dup_1', 'checkout.session.completed');
    assert.equal(hasProcessedStripeEvent('evt_dup_1'), true);
  } finally {
    resetSqliteDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
