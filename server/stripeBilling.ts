import Stripe from 'stripe';
import type { BillingCycle, StripeBillingStatus } from '../src/types/assistant.ts';
import { getSubscriptionPlanById } from '../src/utils/subscriptionPlans.ts';

export interface StripeRuntimeConfig {
  secretKey: string;
  webhookSecret: string;
  monthlyPriceId: string;
  annualPriceId: string;
  configured: boolean;
  webhookConfigured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  configurationIssue?: string;
}

export function isStripeMissingCustomerError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; param?: unknown; message?: unknown };
  const msg = typeof e.message === 'string' ? e.message : '';
  if (e.code === 'resource_missing' && (e.param === 'customer' || /no such customer/i.test(msg))) {
    return true;
  }
  return /no such customer/i.test(msg);
}

export function getStripeConfig(
  env: NodeJS.ProcessEnv = process.env,
): StripeRuntimeConfig {
  const secretKey = (env.STRIPE_SECRET_KEY || '').trim();
  const webhookSecret = (env.STRIPE_WEBHOOK_SECRET || '').trim();
  const monthlyPriceId = (env.STRIPE_PRO_MONTHLY_PRICE_ID || '').trim();
  const annualPriceId = (env.STRIPE_PRO_ANNUAL_PRICE_ID || '').trim();

  let mode: StripeRuntimeConfig['mode'] = 'unconfigured';
  let configurationIssue: string | undefined;

  if (secretKey.startsWith('pk_live_') || secretKey.startsWith('pk_test_')) {
    configurationIssue =
      'STRIPE_SECRET_KEY contains a publishable key (pk_...). Use your Stripe secret key (sk_test_... or sk_live_...) instead.';
  } else if (secretKey.startsWith('sk_live_') || secretKey.startsWith('rk_live_')) {
    mode = 'live';
  } else if (secretKey.startsWith('sk_test_') || secretKey.startsWith('rk_test_')) {
    mode = 'test';
  } else if (secretKey.length > 0) {
    mode = 'test';
    configurationIssue =
      'STRIPE_SECRET_KEY does not match standard Stripe secret key format (sk_test_... or sk_live_...).';
  }

  return {
    secretKey,
    webhookSecret,
    monthlyPriceId,
    annualPriceId,
    configured: secretKey.length > 0 && !secretKey.startsWith('pk_'),
    webhookConfigured: webhookSecret.length > 0,
    mode,
    ...(configurationIssue ? { configurationIssue } : {}),
  };
}

export function getPublicStripeStatus(
  hasStripeSubscription: boolean,
  env: NodeJS.ProcessEnv = process.env,
): StripeBillingStatus {
  const cfg = getStripeConfig(env);
  return {
    configured: cfg.configured,
    mode: cfg.mode,
    webhookConfigured: cfg.webhookConfigured,
    hasStripeSubscription,
    ...(cfg.configurationIssue ? { configurationIssue: cfg.configurationIssue } : {}),
  };
}

let cachedClientKey = '';
let cachedStripeClient: Stripe | null = null;

export function getStripeClient(env: NodeJS.ProcessEnv = process.env): Stripe {
  const cfg = getStripeConfig(env);
  if (!cfg.configured) {
    throw new Error(cfg.configurationIssue || 'Stripe is not configured on the server.');
  }
  if (!cachedStripeClient || cachedClientKey !== cfg.secretKey) {
    cachedClientKey = cfg.secretKey;
    cachedStripeClient = new Stripe(cfg.secretKey);
  }
  return cachedStripeClient;
}

/**
 * Safely resolve the app origin for Stripe return URLs to avoid open redirects.
 * Prefers configured APP_URL; otherwise validates the request Origin/Host against http/https.
 */
export function resolveAppOrigin(input: {
  appUrl?: string;
  originHeader?: string;
  hostHeader?: string;
  protocol?: string;
  allowedOrigins?: ReadonlySet<string>;
}): string {
  const tryParseOrigin = (raw?: string): URL | null => {
    const clean = (raw || '').trim();
    if (!clean || clean === 'MY_APP_URL') return null;
    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const configuredOrigin = tryParseOrigin(input.appUrl)?.origin ?? null;
  const reqOriginUrl = tryParseOrigin(input.originHeader);
  const cleanHost = (input.hostHeader || '').split(',')[0].trim().toLowerCase();
  const isValidHost = /^[a-z0-9.-]+(?::\d{1,5})?$/.test(cleanHost);

  if (reqOriginUrl) {
    const origin = reqOriginUrl.origin;
    const isLocalOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    const matchesRequestHost = isValidHost && reqOriginUrl.host.toLowerCase() === cleanHost;
    if (input.allowedOrigins?.has(origin) || matchesRequestHost || isLocalOrigin) {
      return origin;
    }
  }
  if (configuredOrigin) {
    return configuredOrigin;
  }
  if (isValidHost) {
    const proto = input.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${cleanHost}`;
  }

  return 'http://localhost:3000';
}

export async function createProCheckoutSession(input: {
  userId: string;
  userEmail?: string;
  billingCycle: BillingCycle;
  returnOrigin: string;
  stripeCustomerId?: string | null;
  env?: NodeJS.ProcessEnv;
}): Promise<{ sessionId: string; url: string; clearedStaleCustomer?: boolean }> {
  const cfg = getStripeConfig(input.env);
  const stripe = getStripeClient(input.env);
  const proPlan = getSubscriptionPlanById('pro');

  const isAnnual = input.billingCycle === 'annual';
  const configuredPriceId = isAnnual ? cfg.annualPriceId : cfg.monthlyPriceId;
  const unitAmountCents = Math.round(
    (isAnnual ? proPlan.priceAnnualUsd : proPlan.priceMonthlyUsd) * 100,
  );

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
    ? { price: configuredPriceId, quantity: 1 }
    : {
        price_data: {
          currency: 'usd',
          unit_amount: unitAmountCents,
          recurring: {
            interval: isAnnual ? 'year' : 'month',
          },
          product_data: {
            name: `Vesper Pro (${isAnnual ? 'Annual' : 'Monthly'})`,
            description:
              '250 messages, 1.5M tokens & 40 images per 5-hour window, Deep Think reasoning, 2K HD export, and live web lookup.',
          },
        },
        quantity: 1,
      };

  const validEmail =
    input.userEmail &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.userEmail) &&
    !input.userEmail.endsWith('.local')
      ? input.userEmail
      : undefined;

  const buildParams = (
    customerId?: string | null,
  ): Stripe.Checkout.SessionCreateParams => ({
    mode: 'subscription',
    line_items: [lineItem],
    client_reference_id: input.userId,
    ...(customerId
      ? { customer: customerId }
      : validEmail
        ? { customer_email: validEmail }
        : {}),
    allow_promotion_codes: true,
    metadata: {
      userId: input.userId,
      planId: 'pro',
      billingCycle: input.billingCycle,
    },
    subscription_data: {
      metadata: {
        userId: input.userId,
        planId: 'pro',
        billingCycle: input.billingCycle,
      },
    },
    success_url: `${input.returnOrigin}/#/chat?stripe=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.returnOrigin}/#/chat?stripe=cancelled`,
  });

  let session: Stripe.Checkout.Session;
  let clearedStaleCustomer = false;
  try {
    session = await stripe.checkout.sessions.create(buildParams(input.stripeCustomerId));
  } catch (err) {
    if (input.stripeCustomerId && isStripeMissingCustomerError(err)) {
      clearedStaleCustomer = true;
      session = await stripe.checkout.sessions.create(buildParams(null));
    } else {
      throw err;
    }
  }

  if (!session.url) {
    throw new Error('Stripe did not return a Checkout URL.');
  }

  return {
    sessionId: session.id,
    url: session.url,
    ...(clearedStaleCustomer ? { clearedStaleCustomer: true } : {}),
  };
}

export async function createStripePortalSession(input: {
  stripeCustomerId: string;
  returnOrigin: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ url: string }> {
  const stripe = getStripeClient(input.env);
  const portal = await stripe.billingPortal.sessions.create({
    customer: input.stripeCustomerId,
    return_url: `${input.returnOrigin}/#/settings`,
  });
  return { url: portal.url };
}

export async function retrieveCheckoutSession(
  sessionId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient(env);
  return stripe.checkout.sessions.retrieve(sessionId);
}

export function verifyStripeWebhookEvent(
  rawBody: Buffer,
  signatureHeader: string,
  env: NodeJS.ProcessEnv = process.env,
): Stripe.Event {
  const cfg = getStripeConfig(env);
  if (!cfg.webhookConfigured) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured on the server.');
  }
  const stripe = getStripeClient(env);
  return stripe.webhooks.constructEvent(rawBody, signatureHeader, cfg.webhookSecret);
}

export type StripeEventAction =
  | {
      type: 'activate_pro';
      userId: string | null;
      billingCycle: BillingCycle;
      amountChargedUsd: number;
      stripeCustomerId: string | null;
      stripeSubscriptionId: string | null;
      note: string;
    }
  | {
      type: 'downgrade_free';
      userId: string | null;
      stripeCustomerId: string | null;
      stripeSubscriptionId: string | null;
      note: string;
    }
  | {
      type: 'ignore';
    };

function readStripeId(val: unknown): string | null {
  if (typeof val === 'string' && val.trim()) return val.trim();
  if (val && typeof val === 'object' && 'id' in val && typeof (val as { id?: unknown }).id === 'string') {
    return (val as { id: string }).id;
  }
  return null;
}

/**
 * Pure mapper converting a verified Stripe webhook event into a deterministic subscription update.
 */
export function extractStripeEventAction(event: {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}): StripeEventAction {
  const obj = event.data?.object ?? {};

  if (event.type === 'checkout.session.completed') {
    const paymentStatus = String(obj.payment_status || '');
    const mode = String(obj.mode || '');
    if (mode && mode !== 'subscription') {
      return { type: 'ignore' };
    }
    if (paymentStatus && paymentStatus !== 'paid' && paymentStatus !== 'no_payment_required') {
      return { type: 'ignore' };
    }
    const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {};
    const userId =
      (typeof metadata.userId === 'string' && metadata.userId.trim()) ||
      (typeof obj.client_reference_id === 'string' && obj.client_reference_id.trim()) ||
      null;
    const billingCycle: BillingCycle =
      metadata.billingCycle === 'annual' ? 'annual' : 'monthly';
    const proPlan = getSubscriptionPlanById('pro');
    const amountTotal =
      typeof obj.amount_total === 'number' && Number.isFinite(obj.amount_total)
        ? Math.round((obj.amount_total / 100) * 100) / 100
        : billingCycle === 'annual'
          ? proPlan.priceAnnualUsd
          : proPlan.priceMonthlyUsd;

    return {
      type: 'activate_pro',
      userId,
      billingCycle,
      amountChargedUsd: amountTotal,
      stripeCustomerId: readStripeId(obj.customer),
      stripeSubscriptionId: readStripeId(obj.subscription),
      note: `Activated Pro (${billingCycle === 'annual' ? 'Annual' : 'Monthly'}) via Stripe Checkout`,
    };
  }

  if (event.type === 'invoice.paid') {
    const amountPaid =
      typeof obj.amount_paid === 'number' && Number.isFinite(obj.amount_paid)
        ? Math.round((obj.amount_paid / 100) * 100) / 100
        : 0;
    const parentSub =
      (obj.parent as { subscription_details?: { subscription?: unknown; metadata?: Record<string, unknown> } } | undefined)
        ?.subscription_details;
    const subId = readStripeId(obj.subscription) || readStripeId(parentSub?.subscription);
    const meta =
      ((obj.metadata as Record<string, unknown> | undefined) ??
        parentSub?.metadata ??
        {}) as Record<string, unknown>;
    const userId = typeof meta.userId === 'string' && meta.userId.trim() ? meta.userId.trim() : null;
    const billingCycle: BillingCycle =
      meta.billingCycle === 'annual' || amountPaid >= 80 ? 'annual' : 'monthly';

    return {
      type: 'activate_pro',
      userId,
      billingCycle,
      amountChargedUsd: amountPaid,
      stripeCustomerId: readStripeId(obj.customer),
      stripeSubscriptionId: subId,
      note: `Stripe invoice paid ($${amountPaid}) — Pro active`,
    };
  }

  if (event.type === 'customer.subscription.deleted') {
    const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {};
    const userId =
      typeof metadata.userId === 'string' && metadata.userId.trim()
        ? metadata.userId.trim()
        : null;
    return {
      type: 'downgrade_free',
      userId,
      stripeCustomerId: readStripeId(obj.customer),
      stripeSubscriptionId: readStripeId(obj.id),
      note: 'Stripe subscription ended — switched back to Free ($0)',
    };
  }

  if (event.type === 'customer.subscription.updated') {
    const status = String(obj.status || '').toLowerCase();
    const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {};
    const userId =
      typeof metadata.userId === 'string' && metadata.userId.trim()
        ? metadata.userId.trim()
        : null;
    if (status === 'canceled' || status === 'unpaid' || status === 'incomplete_expired') {
      return {
        type: 'downgrade_free',
        userId,
        stripeCustomerId: readStripeId(obj.customer),
        stripeSubscriptionId: readStripeId(obj.id),
        note: `Stripe subscription ${status} — switched back to Free ($0)`,
      };
    }
    return { type: 'ignore' };
  }

  return { type: 'ignore' };
}
