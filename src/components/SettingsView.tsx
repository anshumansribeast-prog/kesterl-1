import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Database,
  Globe,
  Mic,
  Moon,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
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
  DEFAULT_VOICE_SETTINGS,
  isSpeechRecognitionSupported,
  type VesperVoiceSettings,
} from '../utils/voiceSettings';
import {
  DEFAULT_VESPER_ACCENTS,
  type VesperAccentPalette,
} from '../utils/themeAccents';
import {
  type NewPaymentMethodInput,
  type PlanCheckoutOptions,
  PlansGrid,
} from './PlansModal';
import { DeploymentModal } from './DeploymentModal';
import { ProTokenUsageChart } from './ProTokenUsageChart';
import { ThemeCustomizerModal } from './ThemeCustomizerModal';
import { KnowledgeHealthPanel } from './KnowledgeHealthPanel';

type SettingsSection =
  | 'all'
  | 'general'
  | 'appearance'
  | 'voice'
  | 'safety'
  | 'model';

interface SettingsViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  isAdmin?: boolean;
  usage?: UsageQuotaStatus;
  paymentMethods?: PaymentMethodRecord[];
  stripeStatus?: StripeBillingStatus | null;
  darkMode?: boolean;
  onToggleDarkMode?: (next?: boolean) => void;
  accentPalette?: VesperAccentPalette;
  onAccentPaletteChange?: (next: VesperAccentPalette) => void;
  voiceSettings?: VesperVoiceSettings;
  onVoiceSettingsChange?: (next: VesperVoiceSettings) => void;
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
  isAdmin = false,
  usage: externalUsage,
  paymentMethods: externalPaymentMethods,
  stripeStatus,
  darkMode = true,
  onToggleDarkMode,
  accentPalette = DEFAULT_VESPER_ACCENTS,
  onAccentPaletteChange,
  voiceSettings = DEFAULT_VOICE_SETTINGS,
  onVoiceSettingsChange,
  onSelectPlan,
  onStartStripeCheckout,
  onOpenStripePortal,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
  onPreferencesUpdated,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection>('all');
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
  const [showThemeModal, setShowThemeModal] = useState(false);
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

  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const ttsSupported = useMemo(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
    [],
  );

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

      if (isAdmin) {
        const archRes = await authFetch('/api/admin/architecture');
        if (archRes.ok) {
          const archData = await safeParseJsonResponse<typeof archSnapshot>(archRes);
          if (archData?.coreVersion) {
            setArchSnapshot(archData);
          }
        } else {
          setArchSnapshot(null);
        }
      } else {
        setArchSnapshot(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.');
    }
  }, [authFetch, isAdmin]);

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
      setNotice('Preferences saved.');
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
    setNotice('Subscription plan updated.');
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

  const sectionTabs: { id: SettingsSection; label: string }[] = [
    { id: 'all', label: 'All Settings' },
    { id: 'general', label: 'Account & Billing' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'voice', label: 'Language & Voice' },
    { id: 'safety', label: 'Memory & Safety' },
    { id: 'model', label: 'Model & Evaluation' },
  ];

  const show = (section: Exclude<SettingsSection, 'all'>) =>
    activeSection === 'all' || activeSection === section;

  return (
    <div className="vesper-chat-canvas h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="border-b border-[#D8E0EE] pb-5 dark:border-[#252D40]">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F5F7FF]">
            Settings
          </h2>
          <p className="mt-1 text-sm text-[#526079] dark:text-[#929AAF]">
            Configure appearance, language and voice controls, memory safety gates, model evaluation, billing, and offline backups.
          </p>

          <div
            role="tablist"
            aria-label="Settings sections"
            className="mt-4 flex flex-wrap gap-1.5"
          >
            {sectionTabs.map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSection(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#8B5CF6]/18 text-[#6D28D9] dark:bg-[#8B5CF6]/22 dark:text-[#F5F7FF]'
                      : 'text-[#526079] hover:bg-[#EEF2F9] hover:text-[#0F172A] dark:text-[#929AAF] dark:hover:bg-[#141A2E] dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {notice && (
          <div className="animate-vesper-in flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="animate-vesper-in rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Appearance */}
        {show('appearance') && onToggleDarkMode && (
          <section className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
              <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Appearance
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onToggleDarkMode(true)}
                aria-pressed={darkMode}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                  darkMode
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/12'
                    : 'border-[#D8E0EE] bg-[#F6F8FC] hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#090B12] text-[#B9A2FF]">
                    <Moon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      Obsidian Dark
                    </div>
                    <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                      Deep Obsidian · Violet · Cyan
                    </div>
                  </div>
                </div>
                {darkMode && <Check className="h-4 w-4 text-[#B9A2FF]" />}
              </button>

              <button
                type="button"
                onClick={() => onToggleDarkMode(false)}
                aria-pressed={!darkMode}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                  !darkMode
                    ? 'border-[#7C3AED] bg-[#7C3AED]/10'
                    : 'border-[#D8E0EE] bg-[#F6F8FC] hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8E0EE] bg-white text-[#7C3AED]">
                    <Sun className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      Clean Daylight
                    </div>
                    <div className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                      Crisp light canvas with high contrast
                    </div>
                  </div>
                </div>
                {!darkMode && <Check className="h-4 w-4 text-[#7C3AED]" />}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E0EE] pt-4 dark:border-[#252D40]">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center -space-x-1.5" aria-hidden="true">
                  <span
                    className="h-6 w-6 rounded-full ring-2 ring-white dark:ring-[#101525]"
                    style={{ backgroundColor: accentPalette.primary }}
                  />
                  <span
                    className="h-6 w-6 rounded-full ring-2 ring-white dark:ring-[#101525]"
                    style={{ backgroundColor: accentPalette.secondary }}
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    Accent Hex Codes
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                    {accentPalette.primary} · {accentPalette.secondary}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowThemeModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#8B5CF6]/60 hover:text-[#7C3AED] dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF] dark:hover:text-[#B9A2FF]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Customize Accents</span>
              </button>
            </div>
          </section>
        )}

        {/* Account, Plans & Usage */}
        {show('general') && (
          <>
            <section ref={plansSectionRef} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    Vesper Subscription Plan ($0 Free · $9/mo Pro)
                  </h3>
                  <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                    Current active tier:{' '}
                    <span className="font-semibold text-[#7C3AED] dark:text-[#B9A2FF]">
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

            <section className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#22D3EE]" />
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                      Usage Window &amp; {USAGE_WINDOW_HOURS}-Hour Reset Timer
                    </h3>
                    <p className="text-[11px] text-[#526079] dark:text-[#929AAF]">
                      Quotas automatically reset every {USAGE_WINDOW_HOURS} hours.
                    </p>
                  </div>
                </div>
                {activeUsage?.unlimited ? (
                  <span className="font-mono text-xs font-semibold text-[#0891B2] dark:text-[#22D3EE]">
                    Unlimited
                  </span>
                ) : activeUsage?.windowResetAt ? (
                  <div className="text-right">
                    <div className="font-mono text-lg font-bold tracking-tight text-[#7C3AED] tabular-nums dark:text-[#B9A2FF]">
                      {formatRemainingCountdown(activeUsage.windowResetAt, nowMs)}
                    </div>
                    <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">
                      {formatHumanRemainingWindow(activeUsage.windowResetAt, nowMs)}
                    </div>
                  </div>
                ) : null}
              </div>

              {activeUsage && (
                <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#090B12]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                        Chat Messages ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                      </span>
                      <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                        {activeUsage.messagesUsed} / {activeUsage.messagesLimit ?? '∞'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                      <div
                        className="h-full rounded-full bg-[#8B5CF6] transition-all"
                        style={{ width: `${activeUsage.unlimited ? 0 : msgPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
                      {activeUsage.unlimited
                        ? 'Unlimited plan capacity'
                        : `${activeUsage.remainingMessages ?? 0} remaining before reset`}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#090B12]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                        Token Usage ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                      </span>
                      <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                        {formatTokenCount(tokensUsed)} / {tokensLimit ? formatTokenCount(tokensLimit) : '∞'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                      <div
                        className="h-full rounded-full bg-[#22D3EE] transition-all"
                        style={{ width: `${activeUsage.unlimited ? Math.min(100, tokensUsed > 0 ? 12 : 0) : tokenPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#526079] dark:text-[#929AAF]">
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

                  <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#090B12]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                        Generated Images ({activeUsage.windowDurationHours ?? USAGE_WINDOW_HOURS}h)
                      </span>
                      <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                        {activeUsage.imagesUsed} / {activeUsage.imagesLimit ?? '∞'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                      <div
                        className="h-full rounded-full bg-[#B9A2FF] transition-all"
                        style={{ width: `${activeUsage.unlimited ? 0 : imgPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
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
          </>
        )}

        {/* Language & Voice */}
        {show('voice') && (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {prefs && (
              <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
                  <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    Language Preferences
                  </h3>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                    Preferred Response Language
                  </label>
                  <select
                    disabled={saving}
                    value={prefs.preferredLanguage}
                    onChange={(e) =>
                      updatePref({ preferredLanguage: e.target.value as LanguageCode })
                    }
                    className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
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
                  <span className="text-[#0F172A] dark:text-[#F5F7FF]">
                    Automatic Language &amp; Hinglish Detection
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.autoDetectLanguage}
                    onChange={(e) =>
                      updatePref({ autoDetectLanguage: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#8B5CF6]"
                  />
                </label>
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mic className="h-4 w-4 text-[#0891B2] dark:text-[#22D3EE]" />
                  <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                    Voice Input &amp; Read-Aloud
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                  {speechSupported ? 'Web Speech ready' : 'Mic unavailable'}
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                  Dictation &amp; Speech Language
                </label>
                <select
                  value={voiceSettings.recognitionLang}
                  onChange={(e) =>
                    onVoiceSettingsChange?.({
                      ...voiceSettings,
                      recognitionLang: e.target.value as VesperVoiceSettings['recognitionLang'],
                    })
                  }
                  className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  <option value="en-IN">English (India) — Best for Hinglish</option>
                  <option value="hi-IN">Hindi (India) — हिन्दी</option>
                  <option value="en-US">English (US)</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#0F172A] dark:text-[#F5F7FF]">
                  Auto-send message when dictation stops
                </span>
                <input
                  type="checkbox"
                  disabled={!speechSupported}
                  checked={voiceSettings.autoSendOnStop}
                  onChange={(e) =>
                    onVoiceSettingsChange?.({
                      ...voiceSettings,
                      autoSendOnStop: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#8B5CF6] disabled:opacity-40"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#0F172A] dark:text-[#F5F7FF]">
                  Automatically read assistant replies aloud
                </span>
                <input
                  type="checkbox"
                  disabled={!ttsSupported}
                  checked={voiceSettings.speakReplies}
                  onChange={(e) =>
                    onVoiceSettingsChange?.({
                      ...voiceSettings,
                      speakReplies: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#8B5CF6] disabled:opacity-40"
                />
              </label>
            </div>
          </section>
        )}

        {/* Memory & Safety */}
        {show('safety') && (
          <>
          <section className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
              <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Memory Safety Gate &amp; Database Diagnostics
              </h3>
            </div>

            {prefs && (
              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#0F172A] dark:text-[#F5F7FF]">
                  Require human approval for sensitive DB / production mutations
                </span>
                <input
                  type="checkbox"
                  checked={prefs.requireApprovalForSensitiveTools}
                  onChange={(e) =>
                    updatePref({
                      requireApprovalForSensitiveTools: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#8B5CF6]"
                />
              </label>
            )}

            {isAdmin && dbInfo && (
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 text-xs dark:border-[#252D40] dark:bg-[#090B12]">
                <div className="flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                  <Database className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>
                    {dbInfo.engine} · Migration v{dbInfo.migrationVersion}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF] sm:grid-cols-3">
                  {Object.entries(dbInfo.tables).map(([table, count]) => (
                    <div key={table} className="flex justify-between gap-2">
                      <span className="truncate">{table}</span>
                      <span className="text-[#0F172A] dark:text-[#F5F7FF]">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
          <KnowledgeHealthPanel authFetch={authFetch} isAdmin={isAdmin} />
          </>
        )}

        {/* Model Configuration & Evaluation */}
        {show('model') && (
          <section className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Model Retrieval &amp; Self-Evaluation
                </h3>
              </div>
              <button
                type="button"
                onClick={handleRunEval}
                className="vesper-gradient-btn rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-all"
              >
                Run Benchmark Audit
              </button>
            </div>

            {prefs && (
              <label className="flex items-start justify-between gap-3 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 text-xs dark:border-[#252D40] dark:bg-[#090B12]">
                <div>
                  <div className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                    Live Internet Lookup Pipeline
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
                    Automatically checks live web sources (Search, Wikipedia, MDN, news) for out-of-database queries and replies with citations.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.internetLookupEnabled !== false}
                  onChange={(e) =>
                    updatePref({ internetLookupEnabled: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#8B5CF6]"
                />
              </label>
            )}

            {evaluation && (
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                  <div className="text-[#526079] dark:text-[#929AAF]">Evaluated Runs</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                    {evaluation.totalRuns}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                  <div className="text-[#526079] dark:text-[#929AAF]">Success Rate</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {evaluation.successRate}%
                  </div>
                </div>
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                  <div className="text-[#526079] dark:text-[#929AAF]">Helpful Ratings</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                    {evaluation.positiveFeedbackCount}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                  <div className="text-[#526079] dark:text-[#929AAF]">Needs Review</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                    {evaluation.negativeFeedbackCount}
                  </div>
                </div>
              </div>
            )}

            {proposals.length > 0 && (
              <div className="divide-y divide-[#D8E0EE] border-t border-[#D8E0EE] pt-2 text-xs dark:divide-[#252D40] dark:border-[#252D40]">
                {proposals.slice(0, 6).map((prop) => (
                  <div
                    key={prop.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <span className="font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                        {prop.category}:
                      </span>{' '}
                      <span className="text-[#526079] dark:text-[#929AAF]">
                        {prop.recommendation}
                      </span>
                    </div>
                    {prop.status === 'pending_review' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReviewProposal(prop.id, 'accepted')}
                          className="rounded-lg bg-[#8B5CF6] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#7C3AED]"
                        >
                          Approve Change
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewProposal(prop.id, 'dismissed')}
                          className="rounded-lg border border-[#D8E0EE] px-2.5 py-1 text-[11px] text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]"
                        >
                          Dismiss
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                        {prop.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Offline Backup & Hosting */}
        {show('general') && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section className="space-y-3.5 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#0891B2] dark:text-[#22D3EE]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Offline Knowledge &amp; Memory Backup
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                Download verified facts, training logs, memory notes, and project profiles as a structured JSON or Markdown bundle.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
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
                  className="vesper-gradient-btn rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-all"
                >
                  Export JSON Bundle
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
                  className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#8B5CF6]/50 dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
                >
                  Export Markdown
                </button>
              </div>
            </section>

            <section className="space-y-3.5 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#8B5CF6] dark:text-[#B9A2FF]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Deployment &amp; Hosting Center
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#526079] dark:text-[#929AAF]">
                Generate Vercel or Netlify configurations (`vercel.json`, `netlify.toml`) and environment secret guidance.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeployModal(true)}
                  className="rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3.5 py-2 text-xs font-semibold text-[#6D28D9] transition-colors hover:bg-[#8B5CF6]/25 dark:text-[#B9A2FF]"
                >
                  Open Deployment Guide
                </button>
              </div>
            </section>
          </div>
        )}

        {/* Admin-Only Architecture & Observability */}
        {show('model') && archSnapshot && (
          <section className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-white p-5 dark:border-[#252D40] dark:bg-[#101525]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#22D3EE]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  Architecture &amp; Observability
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#526079] dark:text-[#929AAF]">
                Core v{archSnapshot.coreVersion} · {archSnapshot.modelRegistry.length} models
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                <div className="text-[#526079] dark:text-[#929AAF]">API p50 / p95 / p99</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {archSnapshot.observability.latencyMs.p50} / {archSnapshot.observability.latencyMs.p95} / {archSnapshot.observability.latencyMs.p99} ms
                </div>
              </div>
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                <div className="text-[#526079] dark:text-[#929AAF]">API / Model Errors</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {archSnapshot.observability.apiErrorsTotal} / {archSnapshot.observability.modelFailuresTotal}
                </div>
              </div>
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                <div className="text-[#526079] dark:text-[#929AAF]">Tool / DB Errors</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {archSnapshot.observability.toolFailuresTotal} / {archSnapshot.observability.dbErrorsTotal}
                </div>
              </div>
              <div className="rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3 dark:border-[#252D40] dark:bg-[#090B12]">
                <div className="text-[#526079] dark:text-[#929AAF]">Database</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] dark:text-[#F5F7FF]">
                  {archSnapshot.database.activeEngine} v{archSnapshot.database.schemaVersion}
                </div>
                <div className="mt-0.5 text-[10px] text-[#526079] dark:text-[#929AAF]">
                  PG: {archSnapshot.database.postgresConfigured ? (archSnapshot.database.postgresReachable ? 'reachable' : 'offline') : 'unconfigured'}
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#D8E0EE] border-t border-[#D8E0EE] pt-1 text-xs dark:divide-[#252D40] dark:border-[#252D40]">
              {archSnapshot.modules.map((mod) => (
                <div key={mod.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-semibold text-[#0F172A] dark:text-[#F5F7FF]">{mod.name}</span>
                    <span className="ml-2 font-mono text-[10px] text-[#526079] dark:text-[#929AAF]">v{mod.version}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[#526079] dark:text-[#929AAF]">{mod.health.detail}</span>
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

      <ThemeCustomizerModal
        isOpen={showThemeModal}
        darkMode={darkMode}
        palette={accentPalette}
        onClose={() => setShowThemeModal(false)}
        onSave={(next) => {
          onAccentPaletteChange?.(next);
          setNotice(`Theme accents updated (${next.primary} · ${next.secondary}).`);
        }}
      />
    </div>
  );
}
