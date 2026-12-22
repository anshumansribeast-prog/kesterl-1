import { useState } from 'react';
import { Check, CreditCard, ShieldCheck, X } from 'lucide-react';
import type {
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  UserSubscription,
} from '../types/assistant';
import { KESTREL_SUBSCRIPTION_PLANS } from '../utils/subscriptionPlans';

interface PlansSectionProps {
  currentPlanId?: SubscriptionTierId;
  subscription?: UserSubscription;
  ledger?: SubscriptionLedgerEntry[];
  onSelectPlan: (planId: SubscriptionTierId) => Promise<void>;
  compact?: boolean;
}

export function PlansGrid({
  currentPlanId = 'free',
  onSelectPlan,
  compact = false,
}: PlansSectionProps) {
  const [confirmPlanId, setConfirmPlanId] = useState<SubscriptionTierId | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmSwitch = async () => {
    if (!confirmPlanId || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSelectPlan(confirmPlanId);
      setConfirmPlanId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update subscription.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pendingPlan = KESTREL_SUBSCRIPTION_PLANS.find(
    (p) => p.id === confirmPlanId,
  );

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-5 ${
          compact ? 'lg:grid-cols-3' : 'md:grid-cols-3'
        }`}
      >
        {KESTREL_SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          return (
            <article
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                plan.recommended
                  ? 'border-teal-600 bg-white dark:border-teal-500 dark:bg-zinc-900'
                  : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {plan.name}
                  </span>
                  <span>
                    {plan.recommended
                      ? 'Recommended'
                      : isCurrent
                        ? 'Current plan'
                        : `${plan.maxConcurrentAgents} agents max`}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
                    ${plan.priceMonthlyUsd}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    / month
                  </span>
                </div>

                <p className="mt-1.5 text-xs font-medium text-teal-700 dark:text-teal-400">
                  {plan.tagline}
                </p>

                <div className="mt-4 border-t border-zinc-200 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                  <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>Concurrent agents</span>
                    <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      Up to {plan.maxConcurrentAgents}
                    </span>
                  </div>
                  <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>Daily orchestrated tasks</span>
                    <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      {plan.maxDailyTasks}
                    </span>
                  </div>

                  <ul className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  disabled={isCurrent || submitting}
                  onClick={() => setConfirmPlanId(plan.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'border border-zinc-200 bg-zinc-100 text-zinc-500 cursor-default dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                      : plan.id === 'pro'
                        ? 'bg-teal-700 text-white hover:bg-teal-600'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>
                    {isCurrent
                      ? `Active (${plan.name})`
                      : plan.priceMonthlyUsd === 0
                        ? 'Switch to Free ($0)'
                        : `Choose ${plan.name} ($${plan.priceMonthlyUsd}/mo)`}
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {pendingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm ${pendingPlan.name} plan`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  Confirm Kestrel {pendingPlan.name} Plan
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Monthly billing rate: ${pendingPlan.priceMonthlyUsd}/month · Up to{' '}
                  {pendingPlan.maxConcurrentAgents} parallel agents
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPlanId(null)}
                aria-label="Cancel plan confirmation"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <div className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Plan Summary</span>
              </div>
              <p className="mt-1.5 leading-relaxed">
                Your workspace will immediately unlock {pendingPlan.name} capacity (
                {pendingPlan.maxConcurrentAgents} concurrent specialists,{' '}
                {pendingPlan.maxDailyTasks} daily tasks) and record this change in your billing
                ledger.
              </p>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPlanId(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSwitch}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-50"
              >
                {submitting
                  ? 'Activating...'
                  : `Confirm ${pendingPlan.name} ($${pendingPlan.priceMonthlyUsd}/mo)`}
              </button>
            </div>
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
  onSelectPlan: (planId: SubscriptionTierId) => Promise<void>;
}

export function PlansModal({
  isOpen,
  onClose,
  currentPlanId = 'free',
  subscription,
  ledger = [],
  onSelectPlan,
}: PlansModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kestrel Subscription Plans"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/65 p-4 py-6"
    >
      <div className="my-auto w-full max-w-5xl rounded-2xl border border-zinc-200 bg-stone-50 p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
              Kestrel Workspace Plans
            </h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Free ($0) personal Knowledge Center &amp; chat, Pro ($1/mo) cited synthesis &amp;
              Knowledge Graph, or Max ($4/mo) full research &amp; video studio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plans dialog"
            className="rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <PlansGrid
          currentPlanId={currentPlanId}
          subscription={subscription}
          onSelectPlan={onSelectPlan}
        />

        {ledger.length > 0 && (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Recent Subscription Activity
            </div>
            <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
              {ledger.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {entry.note}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                    ${entry.priceMonthlyUsd}/mo ·{' '}
                    {new Date(entry.createdAt).toLocaleString()}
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
