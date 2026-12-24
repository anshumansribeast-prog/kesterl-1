import { useCallback, useEffect, useState } from 'react';
import { Check, Database, Globe, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import type {
  EvaluationMetricSummary,
  ImprovementProposal,
  IndianVoicePersonaId,
  IndianVoiceProfileId,
  LanguageCode,
  LanguageDefinition,
  PaymentMethodRecord,
  StripeBillingStatus,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  UserKestrelPreferences,
  UserSubscription,
} from '../types/assistant';
import {
  DEFAULT_VOICE_PERSONA_ID,
  DEFAULT_VOICE_PROFILE_ID,
  getSpeechProfile,
  INDIAN_VOICE_PERSONA_LIST,
  INDIAN_VOICE_PROFILE_LIST,
  speakWithIndianVoicePipeline,
} from '../utils/indianSpeechEngine';
import { safeParseJsonResponse } from '../utils/kestrelApi';
import {
  type NewPaymentMethodInput,
  type PlanCheckoutOptions,
  PlansGrid,
} from './PlansModal';
import { VoiceSettingsPanel } from './VoiceSettingsPanel';

interface SettingsViewProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.');
    }
  }, [authFetch]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const paymentMethods = externalPaymentMethods ?? localPaymentMethods;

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
            Settings, Billing &amp; Voice
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#A39F95]">
            Manage your Free ($0) or Pro ($9/mo) plan, saved payment methods, 20-language intelligence, voice output, and workspace diagnostics.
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
        <section className="space-y-4">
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
            stripeStatus={stripeStatus}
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

        {/* Next-Gen Modular Voice Provider & Audio Settings */}
        <VoiceSettingsPanel authFetch={authFetch} />

        {/* Multilingual, Voice & Safety Settings */}
        {prefs && (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] p-5 dark:border-[#3A3832] dark:bg-[#292824]">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#D97757]" />
                <h3 className="font-display text-sm font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                  Multilingual Intelligence (20 Languages)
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

              <label className="flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-[#1A1918] dark:text-[#F0EEE6]">
                  <Volume2 className="h-3.5 w-3.5 text-[#6E6B63] dark:text-[#A39F95]" />
                  <span>Auto-Speak Assistant Replies (Indian Bilingual)</span>
                </span>
                <input
                  type="checkbox"
                  checked={prefs.voiceOutputEnabled}
                  onChange={(e) =>
                    updatePref({ voiceOutputEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#D97757]"
                />
              </label>

              <div className="space-y-3 border-t border-[#E6E3DA] pt-3 dark:border-[#3A3832]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                    Indian Accent &amp; Cadence Tuning
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const activeProf =
                        prefs.voiceProfile ?? DEFAULT_VOICE_PROFILE_ID;
                      const profDef = getSpeechProfile(activeProf);
                      void speakWithIndianVoicePipeline({
                        text: 'नमस्ते! मैं वेस्पर हूँ — I speak fluent Hindi and natural Indian English with warm Indian cadence.',
                        authFetch,
                        preferNeuralTts: true,
                        options: {
                          profileId: activeProf,
                          personaId:
                            prefs.voicePersona ?? DEFAULT_VOICE_PERSONA_ID,
                          preferredLanguage: prefs.preferredLanguage,
                          rateOverride: prefs.voiceRate ?? profDef.baseRate,
                          pitchOverride: prefs.voicePitch ?? profDef.basePitch,
                          lexiconEnabled: true,
                          bilingualSegmentSwitch: true,
                        },
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D97757]/40 bg-[#D97757]/10 px-2.5 py-1 text-[11px] font-medium text-[#D97757] hover:bg-[#D97757]/20"
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>Test Indian Voice</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-voice-profile"
                      className="mb-1 block text-[11px] font-medium text-[#6E6B63] dark:text-[#A39F95]"
                    >
                      Accent &amp; Cadence Profile
                    </label>
                    <select
                      id="settings-voice-profile"
                      disabled={saving}
                      value={prefs.voiceProfile ?? DEFAULT_VOICE_PROFILE_ID}
                      onChange={(e) => {
                        const nextId = e.target.value as IndianVoiceProfileId;
                        const profDef = getSpeechProfile(nextId);
                        void updatePref({
                          voiceProfile: nextId,
                          voiceRate: profDef.baseRate,
                          voicePitch: profDef.basePitch,
                        });
                      }}
                      className="w-full rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#1A1918] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#F0EEE6]"
                    >
                      {INDIAN_VOICE_PROFILE_LIST.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-voice-persona"
                      className="mb-1 block text-[11px] font-medium text-[#6E6B63] dark:text-[#A39F95]"
                    >
                      Voice Persona
                    </label>
                    <select
                      id="settings-voice-persona"
                      disabled={saving}
                      value={prefs.voicePersona ?? DEFAULT_VOICE_PERSONA_ID}
                      onChange={(e) =>
                        updatePref({
                          voicePersona: e.target.value as IndianVoicePersonaId,
                        })
                      }
                      className="w-full rounded-xl border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#1A1918] dark:border-[#3A3832] dark:bg-[#21201D] dark:text-[#F0EEE6]"
                    >
                      {INDIAN_VOICE_PERSONA_LIST.map((persona) => (
                        <option key={persona.id} value={persona.id}>
                          {persona.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                      <label htmlFor="settings-voice-rate">Cadence Pace</label>
                      <span className="font-mono tabular-nums">
                        {(prefs.voiceRate ?? 0.96).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      id="settings-voice-rate"
                      type="range"
                      min={0.78}
                      max={1.2}
                      step={0.02}
                      value={prefs.voiceRate ?? 0.96}
                      onChange={(e) =>
                        updatePref({ voiceRate: Number(e.target.value) })
                      }
                      className="w-full accent-[#D97757]"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-[#6E6B63] dark:text-[#A39F95]">
                      <label htmlFor="settings-voice-pitch">Pitch Modulation</label>
                      <span className="font-mono tabular-nums">
                        {(prefs.voicePitch ?? 1.02).toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="settings-voice-pitch"
                      type="range"
                      min={0.85}
                      max={1.2}
                      step={0.01}
                      value={prefs.voicePitch ?? 1.02}
                      onChange={(e) =>
                        updatePref({ voicePitch: Number(e.target.value) })
                      }
                      className="w-full accent-[#D97757]"
                    />
                  </div>
                </div>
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
      </div>
    </div>
  );
}
