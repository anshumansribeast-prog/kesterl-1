import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Check, Clock, Database, Globe, ShieldCheck, Sparkles } from 'lucide-react';
import type {
  EvaluationMetricSummary,
  ImprovementProposal,
  LanguageCode,
  LanguageDefinition,
  PaymentMethodRecord,
  StripeBillingStatus,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  TokenUsageBreakdown,
  UsageQuotaStatus,
  UserKestrelPreferences,
  UserSubscription,
} from '../types/assistant';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import { formatTokenCount } from '../utils/subscriptionPlans';
import {
  formatHumanRemainingWindow,
  formatRemainingCountdown,
  USAGE_WINDOW_HOURS,
} from '../utils/usageWindow';
import {
  type NewPaymentMethodInput,
  type PlanCheckoutOptions,
  PlansGrid,
} from './PlansModal';
import { DeploymentModal } from './DeploymentModal';
import { ProTokenUsageChart } from './ProTokenUsageChart';

interface SettingsViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  usage?: UsageQuotaStatus;
  paymentMethods?: PaymentMethodRecord[];
  stripeStatus?: StripeBillingStatus | null;
  onSelectPlan: (
    planId: SubscriptionTierId,
    options?: PlanCheckoutOptions,
  ) => Promise<void>;
  onStartStripeCheckout?: (billingCycle: 'monthly' | 'annual') => Promise<{ url: string }>;
  onOpenStripePortal?: () => Promise<{ url: string }>;
  onAddPaymentMethod?: (
    input: NewPaymentMethodInput,
  ) => Promise<PaymentMethodRecord | void>;
  onSetDefaultPaymentMethod?: (id: string) => Promise<void>;
  onDeletePaymentMethod?: (id: string) => Promise<void>;
  onPreferencesUpdated?: (prefs: UserKestrelPreferences) => void;
}

export function SettingsView({
  authFetch,
  usage: externalUsage,
  paymentMethods: externalPaymentMethods,
  stripeStatus,
  onSelectPlan,
  onStartStripeCheckout,
  onOpenStripePortal,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
  onPreferencesUpdated,
}: SettingsViewProps) {
  const [prefs, setPrefs] = useState<UserKestrelPreferences | null>(null);
  const [languages, setLanguages] = useState<LanguageDefinition[]>([]);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [localUsage, setLocalUsage] = useState<UsageQuotaStatus | null>(null);
  const [tokenBreakdown, setTokenBreakdown] = useState<TokenUsageBreakdown | null>(null);
  const [localStripeStatus, setLocalStripeStatus] = useState<StripeBillingStatus | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const plansSectionRef = useRef<HTMLElement | null>(null);
  const [ledger, setLedger] = useState<SubscriptionLedgerEntry[]>([]);
  const [localPaymentMethods, setLocalPaymentMethods] = useState<PaymentMethodRecord[]>([]);
  const [dbInfo, setDbInfo] = useState<{
    engine: string;
    migrationVersion: number;
    tables: Record<string, number>;
  } | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationMetricSummary | null>(null);
  const [proposals, setProposals] = useState<ImprovementProposal[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [archSnapshot, setArchSnapshot] = useState<{
    coreVersion: string;
    modules: Array<{
      id: string;
      name: string;
      version: string;
      category: string;
      health: { ok: boolean; status: string; detail: string };
    }>;
    modelRegistry: Array<{ id: string; provider: string; tier: string }>;
    database: {
      activeEngine: string;
      schemaVersion: number;
      postgresConfigured: boolean;
      postgresReachable: boolean;
      sqliteBytes: number;
    };
    observability: {
      apiRequestsTotal: number;
      apiErrorsTotal: number;
      modelCallsTotal: number;
      modelFailuresTotal: number;
      toolFailuresTotal: number;
      dbErrorsTotal: number;
      latencyMs: { p50: number; p95: number; p99: number };
    };
  } | null>(null);

  const loadSettings = useCallback(async () => {
    setError(null);
    try {
      const [res, pmRes] = await Promise.all([
        authFetch('/api/settings/kestrel'),
        authFetch('/api/billing/payment-methods'),
      ]);
      const data = await safeParseJsonResponse<{
        preferences?: UserKestrelPreferences;
        languages?: LanguageDefinition[];
        subscription?: UserSubscription;
        usage?: UsageQuotaStatus;
        tokenBreakdown?: TokenUsageBreakdown;
        stripeStatus?: StripeBillingStatus;
        ledger?: SubscriptionLedgerEntry[];
        database?: { engine: string; migrationVersion: number; tables: Record<string, number> };
        evaluation?: EvaluationMetricSummary;
        proposals?: ImprovementProposal[];
        error?: string;
      }>(res, 'Failed to load settings.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load settings.');
      }
      if (data.preferences) setPrefs(data.preferences);
      setLanguages(data.languages || []);
      if (data.subscription) setSubscription(data.subscription);
      if (data.usage) setLocalUsage(data.usage);
      if (data.tokenBreakdown) setTokenBreakdown(data.tokenBreakdown);
      if (data.stripeStatus) setLocalStripeStatus(data.stripeStatus);
      setLedger(data.ledger || []);
      if (data.database) setDbInfo(data.database);
      if (data.evaluation) setEvaluation(data.evaluation);
      setProposals(data.proposals || []);

      if (pmRes.ok) {
        const pmData = await safeParseJsonResponse<{
          paymentMethods?: PaymentMethodRecord[];
        }>(pmRes);
        if (Array.isArray(pmData.paymentMethods)) {
          setLocalPaymentMethods(pmData.paymentMethods);
        }
      }

      const archRes = await authFetch('/api/admin/architecture');
      if (archRes.ok) {
        const archData = await safeParseJsonResponse<typeof archSnapshot>(archRes);
        if (archData?.coreVersion) {
          setArchSnapshot(archData);
        }
      } else {
        setArchSnapshot(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.');
    }
  }, [authFetch]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleRefreshTokenBreakdown = useCallback(async () => {
    try {
      const res = await authFetch('/api/usage/tokens');
      if (!res.ok) return;
      const data = await safeParseJsonResponse<{
        usage?: UsageQuotaStatus;
        tokenBreakdown?: TokenUsageBreakdown;
      }>(res);
      if (data.usage) setLocalUsage(data.usage);
      if (data.tokenBreakdown) setTokenBreakdown(data.tokenBreakdown);
    } catch {
      // Keep existing snapshot on transient refresh failure
    }
  }, [authFetch]);

  const activeUsage = externalUsage ?? localUsage;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const activeStripeStatus = localStripeStatus ?? stripeStatus ?? null;
  const paymentMethods = externalPaymentMethods ?? localPaymentMethods;
  const msgPct =
    activeUsage && activeUsage.messagesLimit && activeUsage.messagesLimit > 0
      ? Math.min(100, Math.round((activeUsage.messagesUsed / activeUsage.messagesLimit) * 100))
      : 0;
  const imgPct =
    activeUsage && activeUsage.imagesLimit && activeUsage.imagesLimit > 0
      ? Math.min(100, Math.round((activeUsage.imagesUsed / activeUsage.imagesLimit) * 100))
      : 0;
  const tokensUsed = activeUsage?.tokensUsed ?? 0;
  const tokensLimit = activeUsage?.tokensLimit ?? null;
  const promptTokensUsed = activeUsage?.promptTokens ?? 0;
  const completionTokensUsed = activeUsage?.completionTokens ?? 0;
  const tokenPct =
    tokensLimit && tokensLimit > 0
      ? Math.min(100, Math.round((tokensUsed / tokensLimit) * 100))
      : 0;

  const updatePref = async (
    patch: Partial<Omit<UserKestrelPreferences, 'userId' | 'updatedAt'>>,
  ) => {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/settings/kestrel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await safeParseJsonResponse<{
        preferences?: UserKestrelPreferences;
        error?: string;
      }>(res, 'Failed to save preferences.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save preferences.');
      }
      if (data.preferences) {
        setPrefs(data.preferences);
        onPreferencesUpdated?.(data.preferences);
      }
      setNotice('Saved Vesper preferences to database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handlePlanChange = async (
    planId: SubscriptionTierId,
    options?: PlanCheckoutOptions,
  ) => {
    setError(null);
    await onSelectPlan(planId, options);
    await loadSettings();
    setNotice('Subscription plan updated cleanly.');
  };

  const handleRunEval = async () => {
    setError(null);
    try {
      const res = await authFetch('/api/evaluations/run', { method: 'POST' });
      const data = await safeParseJsonResponse<{
        evaluation?: EvaluationMetricSummary;
        proposals?: ImprovementProposal[];
        error?: string;
      }>(res, 'Failed to run benchmark audit.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to run benchmark audit.');
      }
      if (data.evaluation) setEvaluation(data.evaluation);
      setProposals(data.proposals || []);
      setNotice('Completed controlled self-evaluation audit.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation run failed.');
    }
  };

  const handleReviewProposal = async (
    id: string,
    decision: 'accepted' | 'dismissed',
  ) => {
    setError(null);
    try {
      const res = await authFetch(`/api/evaluations/proposals/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await safeParseJsonResponse<{
        proposals?: ImprovementProposal[];
        error?: string;
      }>(res, 'Failed to update proposal decision.');
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update proposal decision.');
      }
      setProposals(data.proposals || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update proposal.');
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#FAF9F5] px-4 py-6 dark:bg-[#1A1917] md:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="border-b border-[#E6E3DA] pb-5 dark:border-[#3A3832]">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#1A1918] dark:text-[#F0EEE6]">
            Settings &amp; Billing
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#A39F95]">
            Manage your Free ($0) or Pro ($9/mo) plan, 5-hour usage reset timer, saved payment methods, internet lookup pipeline, and 20-language intelligence.
          </p>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Subscription Plans & Payment Methods */}
        <section ref={plansSectionRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                Vesper Subscription Plan ($0 Free · $9/mo Pro)
              </h2>
              <p className="text-xs text-[#6E6B63] dark:text-[#A39F95]">
                Current active tier:{' '}
                <span className="font-semibold text-[#D97757]">
                  {subscription?.planName ?? 'Free'} (
                  {subscription?.priceMonthlyUsd
                    ? `$${subscription.priceMonthlyUsd}/mo`
                    : '$0'}
                  )
                </span>
              </p>
            </div>
          </div>

          <PlansGrid
            currentPlanId={subscription?.planId ?? 'free'}
            subscription={subscription ?? undefined}
            ledger={ledger}
            paymentMethods={paymentMethods}
            stripeStatus={activeStripeStatus}
            onSelectPlan={handlePlanChange}
            onStartStripeCheckout={onStartStripeCheckout}
            onOpenStripePortal={onOpenStripePortal}
            onAddPaymentMethod={async (input) => {
              const res = onAddPaymentMethod ? await onAddPaymentMethod(input) : undefined;
              await loadSettings();
              return res;
            }}
            onSetDefaultPaymentMethod={async (id) => {
              if (onSetDefaultPaymentMethod) await onSetDefaultPaymentMethod(id);
              await loadSettings();
            }}
            onDeletePaymentMethod={async (id) => {
              if (onDeletePaymentMethod) await onDeletePaymentMethod(id);
              await loadSettings();
            }}
          />
        </section>

        {/* Usage & 5-Hour Reset Timer (kept strictly inside Settings, hidden in Chat) */}
        <section className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#D97757]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Usage Window &amp; {USAGE_WINDOW_HOURS}-Hour Reset Timer
                </h2>
                <p className="text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                  Private to Settings — hidden from the chat interface. Quotas automatically reset every {USAGE_WINDOW_HOURS} hours.
                </p>
              </div>
            </div>
            {activeUsage?.unlimited ? (
              <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Unlimited
              </span>
            ) : activeUsage?.windowResetAt ? (
              <div className="text-right">
                <div className="font-mono text-lg font-bold tracking-tight text-[#D97757] tabular-nums">
                  {formatRemainingCountdown(activeUsage.windowResetAt, nowMs)}
                </div>
                <div className="text-[10px] text-[#6E6B63] dark:text-[#A39F95]">
                  {formatHumanRemainingWindow(activeUsage.windowResetAt, nowMs)}
                </div>
              </div>
            ) : null}
          </div>

          {activeUsage && (
            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3.5 dark:border-[#3A3832] dark:bg-[#21201D]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                    Chat Messages ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                  </span>
                  <span className="font-mono text-[11px] text-[#6E6B63] tabular-nums dark:text-[#A39F95]">
                    {activeUsage.messagesUsed} / {activeUsage.messagesLimit ?? '∞'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6E3DA] dark:bg-[#3A3832]">
                  <div
                    className="h-full rounded-full bg-[#D97757] transition-all"
                    style={{ width: `${activeUsage.unlimited ? 0 : msgPct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                  {activeUsage.unlimited
                    ? 'Unlimited plan capacity'
                    : `${activeUsage.remainingMessages ?? 0} remaining before reset`}
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3.5 dark:border-[#3A3832] dark:bg-[#21201D]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                    Token Usage ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                  </span>
                  <span className="font-mono text-[11px] text-[#6E6B63] tabular-nums dark:text-[#A39F95]">
                    {formatTokenCount(tokensUsed)} / {tokensLimit ? formatTokenCount(tokensLimit) : '∞'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6E3DA] dark:bg-[#3A3832]">
                  <div
                    className="h-full rounded-full bg-[#D97757] transition-all"
                    style={{ width: `${activeUsage.unlimited ? Math.min(100, tokensUsed > 0 ? 12 : 0) : tokenPct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                  <span className="tabular-nums">
                    In: {formatTokenCount(promptTokensUsed)} · Out: {formatTokenCount(completionTokensUsed)}
                  </span>
                  <span className="tabular-nums">
                    {activeUsage.unlimited
                      ? 'Unlimited'
                      : `${formatTokenCount(activeUsage.remainingTokens ?? Math.max(0, (tokensLimit ?? 0) - tokensUsed))} left`}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3.5 dark:border-[#3A3832] dark:bg-[#21201D]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                    Generated Images ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                  </span>
                  <span className="font-mono text-[11px] text-[#6E6B63] tabular-nums dark:text-[#A39F95]">
                    {activeUsage.imagesUsed} / {activeUsage.imagesLimit ?? '∞'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6E3DA] dark:bg-[#3A3832]">
                  <div
                    className="h-full rounded-full bg-[#D97757] transition-all"
                    style={{ width: `${activeUsage.unlimited ? 0 : imgPct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                  {activeUsage.unlimited
                    ? 'Unlimited plan capacity'
                    : `${activeUsage.remainingImages ?? 0} remaining before reset`}
                </div>
              </div>
            </div>
          )}

          <ProTokenUsageChart
            planId={subscription?.planId ?? activeUsage?.planId ?? 'free'}
            usage={activeUsage ?? null}
            breakdown={tokenBreakdown}
            isAdmin={Boolean(archSnapshot)}
            onRefresh={handleRefreshTokenBreakdown}
            onUpgradeClick={() => {
              plansSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        </section>

        {/* Multilingual, Internet Lookup & Safety Settings */}
        {prefs && (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#D97757]" />
                <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Language &amp; Internet Lookup Pipeline
                </h3>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                  Preferred Response Language
                </label>
                <select
                  disabled={saving}
                  value={prefs.preferredLanguage}
                  onChange={(e) =>
                    updatePref({ preferredLanguage: e.target.value as LanguageCode })
                  }
                  className="w-full rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#1A1918] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#F0EEE6]"
                >
                  <option value="auto">Auto-Detect (Supports Hinglish &amp; Code-Switching)</option>
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name} — {lang.nativeName}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#1A1918] dark:text-[#F0EEE6]">
                  Automatic Language &amp; Hinglish Detection
                </span>
                <input
                  type="checkbox"
                  checked={prefs.autoDetectLanguage}
                  onChange={(e) =>
                    updatePref({ autoDetectLanguage: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#D97757]"
                />
              </label>

              <div className="border-t border-[#E6E3DA] pt-3 dark:border-[#3A3832]">
                <label className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                      Internet Lookup Pipeline (Out-of-Database Queries)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                      When a question isn&apos;t covered in the local database, automatically check live web sources (Search, Wikipedia, MDN, news) and reply with citations.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.internetLookupEnabled !== false}
                    onChange={(e) =>
                      updatePref({ internetLookupEnabled: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#D97757]"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#D97757]" />
                <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Safety Gate &amp; Database Diagnostics
                </h3>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#1A1918] dark:text-[#F0EEE6]">
                  Require Human Approval for Sensitive DB / Production Mutations
                </span>
                <input
                  type="checkbox"
                  checked={prefs.requireApprovalForSensitiveTools}
                  onChange={(e) =>
                    updatePref({
                      requireApprovalForSensitiveTools: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#D97757]"
                />
              </label>

              {dbInfo && (
                <div className="rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] p-3 text-xs dark:border-[#3A3832] dark:bg-[#21201D]">
                  <div className="flex items-center gap-1.5 font-medium text-[#1A1918] dark:text-[#F0EEE6]">
                    <Database className="h-3.5 w-3.5 text-[#D97757]" />
                    <span>
                      {dbInfo.engine} · Migration v{dbInfo.migrationVersion}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-[#6E6B63] tabular-nums dark:text-[#A39F95]">
                    {Object.entries(dbInfo.tables).map(([table, count]) => (
                      <div key={table} className="flex justify-between">
                        <span>{table}</span>
                        <span className="text-[#1A1918] dark:text-[#F0EEE6]">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Self-Evaluation & Reviewable Improvements */}
        <section className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#D97757]" />
              <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                Self-Evaluation &amp; Reviewable Improvements
              </h3>
            </div>
            <button
              type="button"
              onClick={handleRunEval}
              className="rounded-xl bg-[#1A1918] px-3 py-1.5 text-xs font-medium text-[#FAF9F5] hover:bg-[#2D2B28] dark:bg-[#F0EEE6] dark:text-[#1A1917]"
            >
              Run Benchmark Audit
            </button>
          </div>

          {evaluation && (
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Evaluated Runs</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {evaluation.totalRuns}
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Success Rate</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                  {evaluation.successRate}%
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Helpful Ratings</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {evaluation.positiveFeedbackCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Needs Review</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {evaluation.negativeFeedbackCount}
                </div>
              </div>
            </div>
          )}

          {proposals.length > 0 && (
            <div className="divide-y divide-[#E6E3DA] border-t border-[#E6E3DA] pt-2 text-xs dark:divide-[#3A3832] dark:border-[#3A3832]">
              {proposals.slice(0, 6).map((prop) => (
                <div
                  key={prop.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                      {prop.category}:
                    </span>{' '}
                    <span className="text-[#6E6B63] dark:text-[#A39F95]">
                      {prop.recommendation}
                    </span>
                  </div>
                  {prop.status === 'pending_review' ? (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleReviewProposal(prop.id, 'accepted')}
                        className="rounded-lg bg-[#D97757] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Approve Change
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewProposal(prop.id, 'dismissed')}
                        className="rounded-lg border border-[#E6E3DA] px-2.5 py-1 text-[11px] text-[#6E6B63] dark:border-[#3A3832] dark:text-[#A39F95]"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                      {prop.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Offline Knowledge & Memory Backup */}
        <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#10B981]" />
              <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Offline Knowledge &amp; Memory Backup
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await authFetch('/api/export/bundle?format=json');
                    if (!res.ok) throw new Error('Export failed');
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'vesper-knowledge-backup.json';
                    a.click();
                    URL.revokeObjectURL(url);
                  } catch {
                    setError('Could not export JSON backup bundle.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#059669]"
              >
                <span>Export JSON Bundle</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await authFetch('/api/export/bundle?format=markdown');
                    if (!res.ok) throw new Error('Export failed');
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'vesper-knowledge-backup.md';
                    a.click();
                    URL.revokeObjectURL(url);
                  } catch {
                    setError('Could not export Markdown backup bundle.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs transition-colors hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
              >
                <span>Export Markdown</span>
              </button>
            </div>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
            Download a structured backup containing all verified facts, training activity, memory notes, and project profiles for offline archiving or migration.
          </p>
        </section>

        {/* Deployment & Hosting Center */}
        <section className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#D97757]" />
              <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                Deployment &amp; Hosting Center
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowDeployModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97757] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#C66242]"
            >
              <span>Open Deployment Guide</span>
            </button>
          </div>
          <p className="text-xs text-[#6E6B63] dark:text-[#A39F95] leading-relaxed">
            Publish Vesper to Vercel or Netlify with automated build configurations, config generator (`vercel.json`, `netlify.toml`), and environment secret guidance.
          </p>
        </section>

        {/* Admin-Only Architecture & Observability */}
        {archSnapshot && (
          <section className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#D97757]" />
                <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Architecture &amp; Observability
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                Core v{archSnapshot.coreVersion} · {archSnapshot.modelRegistry.length} models
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">API p50 / p95 / p99</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {archSnapshot.observability.latencyMs.p50} / {archSnapshot.observability.latencyMs.p95} / {archSnapshot.observability.latencyMs.p99} ms
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">API / Model Errors</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {archSnapshot.observability.apiErrorsTotal} / {archSnapshot.observability.modelFailuresTotal}
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Tool / DB Errors</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#1A1918] tabular-nums dark:text-[#F0EEE6]">
                  {archSnapshot.observability.toolFailuresTotal} / {archSnapshot.observability.dbErrorsTotal}
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] p-3 dark:bg-[#21201D]">
                <div className="text-[#6E6B63] dark:text-[#A39F95]">Database</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#1A1918] dark:text-[#F0EEE6]">
                  {archSnapshot.database.activeEngine} v{archSnapshot.database.schemaVersion}
                </div>
                <div className="mt-0.5 text-[10px] text-[#6E6B63] dark:text-[#A39F95]">
                  PG: {archSnapshot.database.postgresConfigured ? (archSnapshot.database.postgresReachable ? 'reachable' : 'offline') : 'unconfigured'}
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#E6E3DA] border-t border-[#E6E3DA] pt-1 text-xs dark:divide-[#3A3832] dark:border-[#3A3832]">
              {archSnapshot.modules.map((mod) => (
                <div key={mod.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-semibold text-[#1A1918] dark:text-[#F0EEE6]">{mod.name}</span>
                    <span className="ml-2 font-mono text-[10px] text-[#6E6B63] dark:text-[#A39F95]">v{mod.version}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[#6E6B63] dark:text-[#A39F95]">{mod.health.detail}</span>
                    <span
                      className={`font-mono font-semibold ${
                        mod.health.status === 'healthy'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {mod.health.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <DeploymentModal
        isOpen={showDeployModal}
        onClose={() => setShowDeployModal(false)}
      />
    </div>
  );
}
