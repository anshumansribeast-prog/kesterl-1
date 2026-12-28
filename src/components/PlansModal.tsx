import { useEffect, useState } from 'react';
import {
  Check,
  CreditCard,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BillingCycle,
  PaymentMethodRecord,
  PaymentMethodType,
  StripeBillingStatus,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  UserSubscription,
} from '../types/assistant';
import {
  formatTokenCount,
  VESPER_SUBSCRIPTION_PLANS,
  VESPER_VISIBLE_PLANS,
} from '../utils/subscriptionPlans';

export interface NewPaymentMethodInput {
  type: PaymentMethodType;
  cardNumber?: string;
  expiryMonth?: number;
  expiryYear?: number;
  cvv?: string;
  holderName?: string;
  upiId?: string;
  walletProvider?: 'Apple Pay' | 'Google Pay';
  setAsDefault?: boolean;
}

export interface PlanCheckoutOptions {
  billingCycle: BillingCycle;
  paymentMethodId?: string;
  newPaymentMethod?: NewPaymentMethodInput;
}

interface PlansSectionProps {
  currentPlanId?: SubscriptionTierId;
  subscription?: UserSubscription;
  ledger?: SubscriptionLedgerEntry[];
  paymentMethods?: PaymentMethodRecord[];
  stripeStatus?: StripeBillingStatus | null;
  onSelectPlan: (
    planId: SubscriptionTierId,
    options?: PlanCheckoutOptions,
  ) => Promise<void>;
  onStartStripeCheckout?: (billingCycle: BillingCycle) => Promise<{ url: string }>;
  onOpenStripePortal?: () => Promise<{ url: string }>;
  onAddPaymentMethod?: (
    input: NewPaymentMethodInput,
  ) => Promise<PaymentMethodRecord | void>;
  onSetDefaultPaymentMethod?: (id: string) => Promise<void>;
  onDeletePaymentMethod?: (id: string) => Promise<void>;
  compact?: boolean;
}

function luhnValidClient(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let doubleNext = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (doubleNext) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleNext = !doubleNext;
  }
  return sum % 10 === 0;
}

function PaymentTypeIcon({ type }: { type: PaymentMethodType }) {
  if (type === 'upi') return <Smartphone className="h-4 w-4 text-[#8B5CF6]" />;
  if (type === 'wallet') return <Wallet className="h-4 w-4 text-[#8B5CF6]" />;
  return <CreditCard className="h-4 w-4 text-[#8B5CF6]" />;
}

export function PlansGrid({
  currentPlanId = 'free',
  subscription,
  paymentMethods = [],
  stripeStatus,
  onSelectPlan,
  onStartStripeCheckout,
  onOpenStripePortal,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
  compact = false,
}: PlansSectionProps) {
  const [stripeCheckoutUrl, setStripeCheckoutUrl] = useState<string | null>(null);
  const [stripePortalUrl, setStripePortalUrl] = useState<string | null>(null);
  const [stripeBusy, setStripeBusy] = useState(false);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    subscription?.billingCycle === 'annual' ? 'annual' : 'monthly',
  );
  const [confirmPlanId, setConfirmPlanId] = useState<SubscriptionTierId | null>(
    null,
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [useNewMethodInCheckout, setUseNewMethodInCheckout] = useState(false);

  // Payment method add state (wallet manager or inline checkout)
  const [walletFormOpen, setWalletFormOpen] = useState(false);
  const [pmType, setPmType] = useState<PaymentMethodType>('card');
  const [holderName, setHolderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiryValue, setExpiryValue] = useState('');
  const [cvv, setCvv] = useState('');
  const [upiId, setUpiId] = useState('');
  const [walletProvider, setWalletProvider] = useState<'Apple Pay' | 'Google Pay'>(
    'Apple Pay',
  );

  const [submitting, setSubmitting] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  useEffect(() => {
    const def = paymentMethods.find((m) => m.isDefault) ?? paymentMethods[0];
    if (def) {
      setSelectedMethodId((prev) =>
        paymentMethods.some((m) => m.id === prev) ? prev : def.id,
      );
      setUseNewMethodInCheckout(false);
    } else {
      setSelectedMethodId('');
      setUseNewMethodInCheckout(true);
    }
  }, [paymentMethods]);

  const resetMethodForm = () => {
    setHolderName('');
    setCardNumber('');
    setExpiryValue('');
    setCvv('');
    setUpiId('');
    setWalletProvider('Apple Pay');
  };

  const buildNewMethodPayload = (): NewPaymentMethodInput => {
    if (pmType === 'card') {
      const cleanDigits = cardNumber.replace(/\D/g, '');
      if (!luhnValidClient(cleanDigits)) {
        throw new Error('Please enter a valid 13–19 digit card number.');
      }
      const match = expiryValue.trim().match(/^(\d{1,2})\s*\/\s*(\d{2,4})$/);
      if (!match) {
        throw new Error('Enter expiry date in MM/YY format.');
      }
      const expiryMonth = Number(match[1]);
      const rawYear = Number(match[2]);
      const expiryYear = rawYear < 100 ? 2000 + rawYear : rawYear;
      if (expiryMonth < 1 || expiryMonth > 12) {
        throw new Error('Expiry month must be between 01 and 12.');
      }
      const now = new Date();
      const currentYear = now.getUTCFullYear();
      const currentMonth = now.getUTCMonth() + 1;
      if (expiryYear < currentYear || (expiryYear === currentYear && expiryMonth < currentMonth)) {
        throw new Error('This card has expired.');
      }
      if (!/^\d{3,4}$/.test(cvv.trim())) {
        throw new Error('Enter a valid 3 or 4 digit security code (CVV).');
      }
      return {
        type: 'card',
        cardNumber: cleanDigits,
        expiryMonth,
        expiryYear,
        cvv: cvv.trim(),
        holderName: holderName.trim() || undefined,
        setAsDefault: true,
      };
    }

    if (pmType === 'upi') {
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upiId.trim())) {
        throw new Error('Enter a valid UPI ID (example: name@okicici).');
      }
      return {
        type: 'upi',
        upiId: upiId.trim().toLowerCase(),
        holderName: holderName.trim() || undefined,
        setAsDefault: true,
      };
    }

    return {
      type: 'wallet',
      walletProvider,
      holderName: holderName.trim() || undefined,
      setAsDefault: true,
    };
  };

  const handleSaveWalletMethod = async () => {
    if (!onAddPaymentMethod || walletBusy) return;
    setError(null);
    setWalletNotice(null);
    try {
      const payload = buildNewMethodPayload();
      setWalletBusy(true);
      const created = await onAddPaymentMethod(payload);
      if (created && typeof created === 'object' && 'id' in created) {
        setSelectedMethodId(created.id);
      }
      resetMethodForm();
      setWalletFormOpen(false);
      setWalletNotice('Payment method tokenized & saved cleanly.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save payment method.',
      );
    } finally {
      setWalletBusy(false);
    }
  };

  const handleConfirmSwitch = async () => {
    if (!confirmPlanId || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const pendingPlan = VESPER_SUBSCRIPTION_PLANS.find(
        (p) => p.id === confirmPlanId,
      );
      const isPaid = (pendingPlan?.priceMonthlyUsd ?? 0) > 0;

      if (!isPaid) {
        await onSelectPlan(confirmPlanId, { billingCycle });
      } else if (useNewMethodInCheckout || paymentMethods.length === 0) {
        const newPaymentMethod = buildNewMethodPayload();
        await onSelectPlan(confirmPlanId, {
          billingCycle,
          newPaymentMethod,
        });
        resetMethodForm();
      } else {
        await onSelectPlan(confirmPlanId, {
          billingCycle,
          paymentMethodId: selectedMethodId || paymentMethods[0]?.id,
        });
      }
      setConfirmPlanId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update subscription.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isSafeStripeUrl = (raw?: string | null): boolean => {
    if (!raw) return false;
    try {
      const parsed = new URL(raw);
      return (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'checkout.stripe.com' ||
          parsed.hostname === 'billing.stripe.com')
      );
    } catch {
      return false;
    }
  };

  const handleLaunchStripeCheckout = async () => {
    if (!onStartStripeCheckout || stripeBusy) return;
    setError(null);
    setStripeCheckoutUrl(null);
    setStripeBusy(true);
    try {
      const { url } = await onStartStripeCheckout(billingCycle);
      if (!isSafeStripeUrl(url)) {
        throw new Error('Unexpected checkout redirect URL received from server.');
      }
      setStripeCheckoutUrl(url);
      // Outside an iframe, proceed smoothly to Stripe's hosted page; inside an iframe, let the user click the _top link.
      if (typeof window !== 'undefined' && window.self === window.top) {
        window.location.assign(url);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start Stripe Checkout.',
      );
    } finally {
      setStripeBusy(false);
    }
  };

  const handleLaunchStripePortal = async () => {
    if (!onOpenStripePortal || stripeBusy) return;
    setError(null);
    setStripePortalUrl(null);
    setStripeBusy(true);
    try {
      const { url } = await onOpenStripePortal();
      if (!isSafeStripeUrl(url)) {
        throw new Error('Unexpected billing portal URL received from server.');
      }
      setStripePortalUrl(url);
      if (typeof window !== 'undefined' && window.self === window.top) {
        window.location.assign(url);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open Stripe billing portal.',
      );
    } finally {
      setStripeBusy(false);
    }
  };

  const pendingPlan = VESPER_SUBSCRIPTION_PLANS.find(
    (p) => p.id === confirmPlanId,
  );
  const pendingAmount = pendingPlan
    ? billingCycle === 'annual'
      ? pendingPlan.priceAnnualUsd
      : pendingPlan.priceMonthlyUsd
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex items-center rounded-xl border border-[#D8E0EE] bg-[#EEF2F9] p-1 dark:border-[#252D40] dark:bg-[#111522]"
        >
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              billingCycle === 'monthly'
                ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
            }`}
          >
            Monthly billing
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              billingCycle === 'annual'
                ? 'bg-[#FFFFFF] text-[#0F172A] shadow-2xs dark:bg-[#101525] dark:text-[#F5F7FF]'
                : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
            }`}
          >
            Annual · Save 20%
          </button>
        </div>

        <span className="text-xs text-[#526079] dark:text-[#929AAF]">
          {stripeStatus?.configured
            ? `Stripe Checkout active (${stripeStatus.mode === 'live' ? 'Live' : 'Test mode'})${stripeStatus.webhookConfigured ? '' : ' · Sync verify active'}`
            : stripeStatus?.configurationIssue
              ? 'Stripe key configuration needs attention'
              : 'Stripe ready — add server keys to accept live card payments'}
        </span>
      </div>

      {stripeStatus?.configured && stripeStatus.hasStripeSubscription && onOpenStripePortal && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] px-4 py-3 text-xs dark:border-[#252D40] dark:bg-[#101525]">
          <span className="text-[#0F172A] dark:text-[#F5F7FF]">
            Your Pro subscription is billed securely through Stripe.
          </span>
          <div className="flex items-center gap-2">
            {stripePortalUrl ? (
              <a
                href={stripePortalUrl}
                target="_top"
                rel="noopener noreferrer"
                className="rounded-lg bg-[#8B5CF6] px-3 py-1.5 font-semibold text-white hover:bg-[#7C3AED]"
              >
                Open Stripe Portal →
              </a>
            ) : (
              <button
                type="button"
                disabled={stripeBusy}
                onClick={() => void handleLaunchStripePortal()}
                className="rounded-lg border border-[#D8E0EE] px-3 py-1.5 font-medium text-[#0F172A] hover:border-[#8B5CF6]/60 hover:text-[#8B5CF6] dark:border-[#252D40] dark:text-[#F5F7FF]"
              >
                {stripeBusy ? 'Loading...' : 'Manage billing in Stripe'}
              </button>
            )}
          </div>
        </div>
      )}

      {!stripeStatus?.configured && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            stripeStatus?.configurationIssue
              ? 'border-amber-400/60 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
              : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#526079] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#929AAF]'
          }`}
        >
          {stripeStatus?.configurationIssue ? (
            <>
              <span className="font-semibold">Stripe key error:</span>{' '}
              {stripeStatus.configurationIssue}
            </>
          ) : (
            <>
              <span className="font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Connect Stripe to charge real cards:
              </span>{' '}
              Add <code className="font-mono text-[11px]">STRIPE_SECRET_KEY</code> and{' '}
              <code className="font-mono text-[11px]">STRIPE_WEBHOOK_SECRET</code> to your
              server environment. Until then, switching plans uses local tokenized sandbox
              activation (no real money is charged).
            </>
          )}
        </div>
      )}

      {stripeCheckoutUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#8B5CF6] bg-[#FFFFFF] px-4 py-3 text-xs dark:bg-[#101525]">
          <span className="text-[#0F172A] dark:text-[#F5F7FF]">
            Your secure Stripe Checkout session is ready.
          </span>
          <a
            href={stripeCheckoutUrl}
            target="_top"
            rel="noopener noreferrer"
            className="rounded-lg bg-[#8B5CF6] px-3.5 py-1.5 font-semibold text-white hover:bg-[#7C3AED]"
          >
            Continue to Stripe Checkout →
          </a>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {walletNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{walletNotice}</span>
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-5 ${
          compact ? 'lg:grid-cols-2' : 'md:grid-cols-2'
        }`}
      >
        {VESPER_VISIBLE_PLANS.map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          const displayPrice =
            billingCycle === 'annual'
              ? plan.priceAnnualUsd
              : plan.priceMonthlyUsd;
          const cadenceLabel =
            displayPrice === 0
              ? 'forever'
              : billingCycle === 'annual'
                ? '/ year'
                : '/ month';

          return (
            <article
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                plan.recommended
                  ? 'border-[#8B5CF6] bg-[#FFFFFF] shadow-sm dark:border-[#8B5CF6] dark:bg-[#101525]'
                  : 'border-[#D8E0EE] bg-[#FFFFFF] dark:border-[#252D40] dark:bg-[#101525]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#526079] dark:text-[#929AAF]">
                  <span className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    {plan.name}
                  </span>
                  <span className="font-medium text-[#8B5CF6]">
                    {plan.recommended
                      ? 'Recommended'
                      : isCurrent
                        ? 'Current plan'
                        : plan.id === 'max'
                          ? 'Full access'
                          : 'Daily cap'}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                    ${displayPrice}
                  </span>
                  <span className="text-xs text-[#526079] dark:text-[#929AAF]">
                    {cadenceLabel}
                  </span>
                  {billingCycle === 'annual' && plan.priceMonthlyUsd > 0 && (
                    <span className="ml-auto font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                      ${(plan.priceAnnualUsd / 12).toFixed(2)}/mo eq.
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-xs font-medium text-[#8B5CF6]">
                  {plan.tagline}
                </p>

                <div className="mt-4 space-y-1.5 border-t border-[#D8E0EE] pt-4 text-xs text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span>AI messages (5h)</span>
                    <span className="tabular-nums font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {plan.maxDailyMessages === null
                        ? 'Unlimited'
                        : `${plan.maxDailyMessages} / 5h`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span>Token allowance (5h)</span>
                    <span className="tabular-nums font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {plan.maxDailyTokens == null
                        ? 'Unlimited'
                        : `${formatTokenCount(plan.maxDailyTokens)} / 5h`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span>Image Studio quota</span>
                    <span className="tabular-nums font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {plan.maxDailyImages === null
                        ? 'Unlimited'
                        : `${plan.maxDailyImages} / 5h`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span>Deep Think &amp; context</span>
                    <span className="tabular-nums font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      {plan.allowDeepReasoning
                        ? `${plan.maxContextTurns} turns`
                        : `Standard (${plan.maxContextTurns} turns)`}
                    </span>
                  </div>

                  <ul className="space-y-2 border-t border-[#D8E0EE] pt-3 text-[#0F172A] dark:border-[#252D40] dark:text-[#F5F7FF]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  disabled={isCurrent || submitting || stripeBusy}
                  onClick={() => {
                    setError(null);
                    setStripeCheckoutUrl(null);
                    if (plan.id === 'pro' && stripeStatus?.configured && onStartStripeCheckout) {
                      void handleLaunchStripeCheckout();
                      return;
                    }
                    setConfirmPlanId(plan.id);
                  }}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'border border-[#D8E0EE] bg-[#EEF2F9] text-[#526079] cursor-default dark:border-[#252D40] dark:bg-[#111522] dark:text-[#929AAF]'
                      : plan.id === 'pro'
                        ? 'bg-[#8B5CF6] text-white hover:bg-[#7C3AED]'
                        : 'bg-[#0F172A] text-[#F6F8FC] hover:bg-[#1A2136] dark:bg-[#F5F7FF] dark:text-[#090B12] dark:hover:bg-[#E2E8F4]'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>
                    {isCurrent
                      ? `Active (${plan.name})`
                      : displayPrice === 0
                        ? 'Switch to Free ($0)'
                        : plan.id === 'pro' && stripeStatus?.configured
                          ? stripeBusy
                            ? 'Connecting to Stripe...'
                            : `Pay $${displayPrice}${billingCycle === 'annual' ? '/yr' : '/mo'} with Stripe`
                          : `Activate ${plan.name} ($${displayPrice}${
                              billingCycle === 'annual' ? '/yr' : '/mo'
                            })`}
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Saved Payment Methods Wallet */}
      {onAddPaymentMethod && (
        <div className="rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-5 dark:border-[#252D40] dark:bg-[#101525]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Payment Methods
              </h3>
              <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                Cards, UPI IDs, and wallets are validated &amp; tokenized — raw numbers and CVVs are never stored.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setWalletFormOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/60 hover:text-[#8B5CF6] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{walletFormOpen ? 'Close Form' : 'Add Payment Method'}</span>
            </button>
          </div>

          {paymentMethods.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                    pm.isDefault
                      ? 'border-[#8B5CF6]/70 bg-[#F6F8FC] dark:border-[#8B5CF6]/60 dark:bg-[#111522]'
                      : 'border-[#D8E0EE] bg-[#F6F8FC]/60 dark:border-[#252D40] dark:bg-[#111522]/60'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PaymentTypeIcon type={pm.type} />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                        {pm.label}
                      </div>
                      <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                        {pm.isDefault ? 'Default payment method' : 'Saved method'}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!pm.isDefault && onSetDefaultPaymentMethod && (
                      <button
                        type="button"
                        onClick={() => void onSetDefaultPaymentMethod(pm.id)}
                        className="rounded-md border border-[#D8E0EE] px-2 py-1 text-[11px] text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
                      >
                        Set default
                      </button>
                    )}
                    {onDeletePaymentMethod && (
                      <button
                        type="button"
                        onClick={() => void onDeletePaymentMethod(pm.id)}
                        aria-label={`Remove ${pm.label}`}
                        className="rounded-md p-1 text-[#526079] hover:text-red-600 dark:text-[#929AAF] dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#526079] dark:text-[#929AAF]">
              No payment methods saved yet. Add a card, UPI ID, or wallet here or right inside checkout.
            </p>
          )}

          {walletFormOpen && (
            <div className="mt-4 space-y-3 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-4 dark:border-[#252D40] dark:bg-[#111522]">
              <PaymentMethodFields
                pmType={pmType}
                onChangeType={setPmType}
                holderName={holderName}
                onChangeHolderName={setHolderName}
                cardNumber={cardNumber}
                onChangeCardNumber={setCardNumber}
                expiryValue={expiryValue}
                onChangeExpiryValue={setExpiryValue}
                cvv={cvv}
                onChangeCvv={setCvv}
                upiId={upiId}
                onChangeUpiId={setUpiId}
                walletProvider={walletProvider}
                onChangeWalletProvider={setWalletProvider}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWalletFormOpen(false)}
                  className="rounded-lg border border-[#D8E0EE] px-3 py-1.5 text-xs text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:text-[#929AAF]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={walletBusy}
                  onClick={() => void handleSaveWalletMethod()}
                  className="rounded-lg bg-[#8B5CF6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7C3AED] disabled:opacity-50"
                >
                  {walletBusy ? 'Saving...' : 'Save Payment Method'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Plan Checkout & Payment Dialog */}
      {pendingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm ${pendingPlan.name} plan`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Confirm Vesper {pendingPlan.name} Plan
                </h3>
                <p className="mt-1 text-xs text-[#526079] dark:text-[#929AAF]">
                  {pendingAmount === 0
                    ? 'Switch back to Free ($0/mo)'
                    : `${
                        billingCycle === 'annual' ? 'Annual' : 'Monthly'
                      } charge: $${pendingAmount}${
                        billingCycle === 'annual' ? '/year' : '/month'
                      }`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPlanId(null)}
                aria-label="Cancel plan confirmation"
                className="rounded-lg p-1.5 text-[#526079] hover:bg-[#EEF2F9] dark:text-[#929AAF] dark:hover:bg-[#252D40]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div className="mt-4 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 text-xs text-[#0F172A] dark:border-[#252D40] dark:bg-[#111522] dark:text-[#F5F7FF]">
              <div className="flex items-center gap-2 font-medium">
                <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
                <span>What unlocks immediately</span>
              </div>
              <p className="mt-1.5 leading-relaxed text-[#526079] dark:text-[#929AAF]">
                {pendingPlan.maxDailyMessages === null
                  ? 'Unlimited messages'
                  : `${pendingPlan.maxDailyMessages} daily messages`}{' '}
                ·{' '}
                {pendingPlan.maxDailyImages === null
                  ? 'Unlimited Image Studio'
                  : `${pendingPlan.maxDailyImages} daily images`}{' '}
                ·{' '}
                {pendingPlan.allowDeepReasoning
                  ? `Deep Think (${pendingPlan.maxContextTurns}-turn context) + 2K HD export`
                  : 'Standard chat (1:1 images)'}
              </p>
            </div>

            {pendingAmount > 0 && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    Payment Method
                  </span>
                  {paymentMethods.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUseNewMethodInCheckout((v) => !v)}
                      className="text-xs font-medium text-[#8B5CF6] hover:underline"
                    >
                      {useNewMethodInCheckout
                        ? 'Use saved payment method'
                        : '+ Use another card / UPI / wallet'}
                    </button>
                  )}
                </div>

                {!useNewMethodInCheckout && paymentMethods.length > 0 ? (
                  <div className="space-y-2">
                    {paymentMethods.map((pm) => {
                      const active = selectedMethodId === pm.id;
                      return (
                        <label
                          key={pm.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                            active
                              ? 'border-[#8B5CF6] bg-[#F6F8FC] dark:bg-[#111522]'
                              : 'border-[#D8E0EE] dark:border-[#252D40]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="checkout-pm"
                              checked={active}
                              onChange={() => setSelectedMethodId(pm.id)}
                              className="accent-[#8B5CF6]"
                            />
                            <PaymentTypeIcon type={pm.type} />
                            <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                              {pm.label}
                            </span>
                          </span>
                          {pm.isDefault && (
                            <span className="font-mono text-[10px] text-[#8B5CF6]">
                              Default
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#111522]">
                    <PaymentMethodFields
                      pmType={pmType}
                      onChangeType={setPmType}
                      holderName={holderName}
                      onChangeHolderName={setHolderName}
                      cardNumber={cardNumber}
                      onChangeCardNumber={setCardNumber}
                      expiryValue={expiryValue}
                      onChangeExpiryValue={setExpiryValue}
                      cvv={cvv}
                      onChangeCvv={setCvv}
                      upiId={upiId}
                      onChangeUpiId={setUpiId}
                      walletProvider={walletProvider}
                      onChangeWalletProvider={setWalletProvider}
                    />
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  <span>
                    Validated in memory — only tokenized brand &amp; last 4 digits are saved to billing.
                  </span>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPlanId(null)}
                className="rounded-xl border border-[#D8E0EE] px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#EEF2F9] dark:border-[#252D40] dark:text-[#F5F7FF] dark:hover:bg-[#252D40]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSwitch()}
                className="rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED] disabled:opacity-50"
              >
                {submitting
                  ? 'Processing...'
                  : pendingAmount === 0
                    ? 'Confirm Free Plan ($0)'
                    : `Pay $${pendingAmount} & Activate ${pendingPlan.name}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PaymentMethodFields({
  pmType,
  onChangeType,
  holderName,
  onChangeHolderName,
  cardNumber,
  onChangeCardNumber,
  expiryValue,
  onChangeExpiryValue,
  cvv,
  onChangeCvv,
  upiId,
  onChangeUpiId,
  walletProvider,
  onChangeWalletProvider,
}: {
  pmType: PaymentMethodType;
  onChangeType: (t: PaymentMethodType) => void;
  holderName: string;
  onChangeHolderName: (v: string) => void;
  cardNumber: string;
  onChangeCardNumber: (v: string) => void;
  expiryValue: string;
  onChangeExpiryValue: (v: string) => void;
  cvv: string;
  onChangeCvv: (v: string) => void;
  upiId: string;
  onChangeUpiId: (v: string) => void;
  walletProvider: 'Apple Pay' | 'Google Pay';
  onChangeWalletProvider: (v: 'Apple Pay' | 'Google Pay') => void;
}) {
  return (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] p-1 dark:border-[#252D40] dark:bg-[#101525]">
        {(
          [
            { id: 'card', label: 'Card' },
            { id: 'upi', label: 'UPI ID' },
            { id: 'wallet', label: 'Wallet' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeType(tab.id)}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
              pmType === tab.id
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[#526079] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
          {pmType === 'card' ? 'Cardholder name' : 'Account holder name (optional)'}
        </label>
        <input
          type="text"
          value={holderName}
          required={pmType === 'card'}
          onChange={(e) => onChangeHolderName(e.target.value)}
          placeholder="Anshuman Verma"
          className="w-full rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-3 py-2 text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
        />
      </div>

      {pmType === 'card' && (
        <>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
              Card number
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={cardNumber}
              onChange={(e) => onChangeCardNumber(e.target.value)}
              placeholder="4242 4242 4242 4242"
              className="w-full rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
                Expiry (MM/YY)
              </label>
              <input
                type="text"
                value={expiryValue}
                onChange={(e) => onChangeExpiryValue(e.target.value)}
                placeholder="12/28"
                className="w-full rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
                CVV
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={cvv}
                onChange={(e) => onChangeCvv(e.target.value)}
                placeholder="123"
                className="w-full rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              />
            </div>
          </div>
        </>
      )}

      {pmType === 'upi' && (
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
            UPI ID
          </label>
          <input
            type="text"
            value={upiId}
            onChange={(e) => onChangeUpiId(e.target.value)}
            placeholder="anshuman@okicici"
            className="w-full rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
          />
        </div>
      )}

      {pmType === 'wallet' && (
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#526079] dark:text-[#929AAF]">
            Wallet provider
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['Apple Pay', 'Google Pay'] as const).map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => onChangeWalletProvider(provider)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  walletProvider === provider
                    ? 'border-[#8B5CF6] bg-[#FFFFFF] text-[#8B5CF6] dark:bg-[#101525]'
                    : 'border-[#D8E0EE] text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]'
                }`}
              >
                {provider}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface PlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPlanId?: SubscriptionTierId;
  subscription?: UserSubscription;
  ledger?: SubscriptionLedgerEntry[];
  paymentMethods?: PaymentMethodRecord[];
  stripeStatus?: StripeBillingStatus | null;
  onSelectPlan: (
    planId: SubscriptionTierId,
    options?: PlanCheckoutOptions,
  ) => Promise<void>;
  onStartStripeCheckout?: (billingCycle: BillingCycle) => Promise<{ url: string }>;
  onOpenStripePortal?: () => Promise<{ url: string }>;
  onAddPaymentMethod?: (
    input: NewPaymentMethodInput,
  ) => Promise<PaymentMethodRecord | void>;
  onSetDefaultPaymentMethod?: (id: string) => Promise<void>;
  onDeletePaymentMethod?: (id: string) => Promise<void>;
}

export function PlansModal({
  isOpen,
  onClose,
  currentPlanId = 'free',
  subscription,
  ledger = [],
  paymentMethods = [],
  stripeStatus,
  onSelectPlan,
  onStartStripeCheckout,
  onOpenStripePortal,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
}: PlansModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vesper Subscription Plans"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 py-6"
    >
      <div className="my-auto w-full max-w-5xl rounded-2xl border border-[#D8E0EE] bg-[#F6F8FC] p-6 shadow-2xl dark:border-[#252D40] dark:bg-[#090B12]">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#D8E0EE] pb-4 dark:border-[#252D40]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Vesper Workspace Plans &amp; Billing
            </h2>
            <p className="mt-1 text-xs text-[#526079] dark:text-[#929AAF]">
              Free ($0 · 15 msgs &amp; 2 images / 5h) or Pro ($9/mo · 250 msgs, 40 images, Deep Think, HD exports &amp; Internet Lookup).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plans dialog"
            className="rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] p-2 text-[#526079] hover:text-[#0F172A] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#929AAF] dark:hover:text-[#F5F7FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <PlansGrid
          currentPlanId={currentPlanId}
          subscription={subscription}
          paymentMethods={paymentMethods}
          stripeStatus={stripeStatus}
          onSelectPlan={onSelectPlan}
          onStartStripeCheckout={onStartStripeCheckout}
          onOpenStripePortal={onOpenStripePortal}
          onAddPaymentMethod={onAddPaymentMethod}
          onSetDefaultPaymentMethod={onSetDefaultPaymentMethod}
          onDeletePaymentMethod={onDeletePaymentMethod}
        />

        {ledger.length > 0 && (
          <div className="mt-6 rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] p-4 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="mb-2 text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Recent Billing Receipts
            </div>
            <div className="divide-y divide-[#D8E0EE] text-xs dark:divide-[#252D40]">
              {ledger.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="text-[#0F172A] dark:text-[#F5F7FF]">
                    <span>{entry.note}</span>
                    {entry.paymentMethodLabel && (
                      <span className="ml-2 text-[#526079] dark:text-[#929AAF]">
                        · {entry.paymentMethodLabel}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                    {typeof entry.amountChargedUsd === 'number' && entry.amountChargedUsd > 0
                      ? `$${entry.amountChargedUsd} ${entry.billingCycle === 'annual' ? 'annual' : 'charged'}`
                      : `$${entry.priceMonthlyUsd}/mo`}{' '}
                    · {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
