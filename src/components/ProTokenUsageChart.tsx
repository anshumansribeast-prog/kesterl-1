import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  Gauge,
  Layers,
  Lock,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  SubscriptionTierId,
  TokenUsageBreakdown,
  UsageQuotaStatus,
} from '../types/assistant';
import { formatTokenCount } from '../utils/subscriptionPlans';
import { USAGE_WINDOW_HOURS } from '../utils/usageWindow';

interface ProTokenUsageChartProps {
  planId: SubscriptionTierId;
  usage: UsageQuotaStatus | null;
  breakdown: TokenUsageBreakdown | null;
  isAdmin?: boolean;
  onRefresh?: () => Promise<void> | void;
  onUpgradeClick?: () => void;
}

const INPUT_COLOR = '#8B5CF6'; // Vesper warm terracotta
const OUTPUT_COLOR = '#22D3EE'; // Muted editorial sage-teal

const CATEGORY_COLORS: Record<string, string> = {
  conversational: '#8B5CF6',
  coding: '#22D3EE',
  web_search: '#5B7FA6',
  knowledge_db: '#B88B4A',
  website_builder: '#8C6BB1',
  media_studio: '#C25975',
  other: '#526079',
};

function getHealthBadgeStyle(status: TokenUsageBreakdown['status']): {
  label: string;
  stroke: string;
  textClass: string;
  bgClass: string;
} {
  if (status === 'critical') {
    return {
      label: 'Near cap',
      stroke: '#DC2626',
      textClass: 'text-red-700 dark:text-red-300',
      bgClass: 'bg-red-500/10',
    };
  }
  if (status === 'warning') {
    return {
      label: 'Elevated usage',
      stroke: '#D97706',
      textClass: 'text-amber-700 dark:text-amber-300',
      bgClass: 'bg-amber-500/10',
    };
  }
  if (status === 'unlimited') {
    return {
      label: 'Unlimited',
      stroke: '#22D3EE',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      bgClass: 'bg-emerald-500/10',
    };
  }
  return {
    label: 'Healthy headroom',
    stroke: '#8B5CF6',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-500/10',
  };
}

function QuotaArcGauge({
  pct,
  strokeColor,
  primaryText,
  secondaryText,
}: {
  pct: number;
  strokeColor: string;
  primaryText: string;
  secondaryText: string;
}) {
  const radius = 58;
  const strokeWidth = 10;
  const circumference = Math.PI * radius; // semicircle
  const clamped = Math.max(0, Math.min(100, pct));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative mx-auto flex w-full max-w-[200px] flex-col items-center">
      <svg
        viewBox="0 0 140 84"
        className="w-full overflow-visible"
        role="img"
        aria-label={`Token quota meter: ${primaryText} ${secondaryText}`}
      >
        <path
          d="M 12 72 A 58 58 0 0 1 128 72"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className="text-[#D8E0EE] dark:text-[#252D40]"
        />
        {clamped > 0 && (
          <path
            d="M 12 72 A 58 58 0 0 1 128 72"
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 450ms ease' }}
          />
        )}
      </svg>
      <div className="-mt-10 text-center">
        <div className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
          {primaryText}
        </div>
        <div className="mt-0.5 text-[11px] text-[#526079] dark:text-[#929AAF]">
          {secondaryText}
        </div>
      </div>
    </div>
  );
}

export function ProTokenUsageChart({
  planId,
  usage,
  breakdown,
  isAdmin = false,
  onRefresh,
  onUpgradeClick,
}: ProTokenUsageChartProps) {
  const [activeBucketIdx, setActiveBucketIdx] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const hasProAccess =
    isAdmin || planId === 'pro' || planId === 'max' || Boolean(usage?.unlimited);

  const totalTokens = breakdown?.totalTokens ?? usage?.tokensUsed ?? 0;
  const promptTokens = breakdown?.promptTokens ?? usage?.promptTokens ?? 0;
  const completionTokens = breakdown?.completionTokens ?? usage?.completionTokens ?? 0;
  const tokensLimit =
    breakdown?.tokensLimit !== undefined
      ? breakdown.tokensLimit
      : (usage?.tokensLimit ?? null);
  const quotaPct = breakdown?.quotaPct ?? (
    tokensLimit && tokensLimit > 0
      ? Math.min(100, Math.round((totalTokens / tokensLimit) * 1000) / 10)
      : 0
  );
  const status = breakdown?.status ?? (usage?.unlimited ? 'unlimited' : quotaPct >= 90 ? 'critical' : quotaPct >= 70 ? 'warning' : 'healthy');
  const healthMeta = getHealthBadgeStyle(status);

  const promptSharePct =
    totalTokens > 0 ? Math.round((promptTokens / totalTokens) * 100) : 0;
  const completionSharePct =
    totalTokens > 0 ? Math.max(0, 100 - promptSharePct) : 0;

  const handleRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  if (!hasProAccess) {
    const freeLimit = tokensLimit ?? 50_000;
    const freePct = Math.min(100, Math.round((totalTokens / freeLimit) * 100));
    const freePctLabel = totalTokens > 0 && freePct === 0 ? '<1%' : `${freePct}%`;
    const freeBarWidth = totalTokens > 0 ? Math.max(2, freePct) : 0;
    return (
      <div className="rounded-2xl border border-[#D8E0EE] bg-[#F6F8FC] p-5 dark:border-[#252D40] dark:bg-[#111522]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] dark:border-[#252D40] dark:bg-[#101525]">
              <Lock className="h-4 w-4 text-[#8B5CF6]" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Detailed Token Breakdown &amp; Quota Meter (Pro)
              </h3>
              <p className="mt-0.5 text-xs text-[#526079] dark:text-[#929AAF]">
                Unlock 1.5M tokens per {USAGE_WINDOW_HOURS}-hour window, live arc quota gauge, hourly stacked usage chart, and per-feature/model breakdowns.
              </p>
            </div>
          </div>
          {onUpgradeClick && (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7C3AED]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Upgrade to Pro ($9/mo)</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between text-[11px] text-[#526079] dark:text-[#929AAF]">
          <span>Current Free allowance used ({freePctLabel})</span>
          <span className="font-mono font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
            {formatTokenCount(totalTokens)} / {formatTokenCount(freeLimit)}
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
          <div
            className="h-full rounded-full bg-[#8B5CF6] transition-all"
            style={{ width: `${freeBarWidth}%` }}
          />
        </div>
      </div>
    );
  }

  const buckets = breakdown?.hourlyBuckets ?? [];
  const maxBucketTotal = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.totalTokens, b.promptTokens + b.completionTokens)),
  );
  const categories = breakdown?.byCategory ?? [];
  const models = breakdown?.byModel ?? [];
  const hoveredBucket =
    activeBucketIdx !== null && buckets[activeBucketIdx] ? buckets[activeBucketIdx] : null;
  const remainingTokens =
    breakdown?.remainingTokens !== undefined
      ? breakdown.remainingTokens
      : tokensLimit !== null
        ? Math.max(0, tokensLimit - totalTokens)
        : null;

  return (
    <div className="space-y-4 rounded-2xl border border-[#D8E0EE] bg-[#F6F8FC] p-5 dark:border-[#252D40] dark:bg-[#111522]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#8B5CF6]" />
          <div>
            <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Pro Token Usage Breakdown &amp; Quota Meter
            </h3>
            <p className="text-[11px] text-[#526079] dark:text-[#929AAF]">
              Live {breakdown?.windowHours ?? USAGE_WINDOW_HOURS}-hour rolling window analytics across prompts, outputs, capabilities, and models.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ${healthMeta.bgClass} ${healthMeta.textClass}`}
          >
            {healthMeta.label}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              aria-label="Refresh token usage analytics"
              className="inline-flex items-center gap-1 rounded-lg border border-[#D8E0EE] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#8B5CF6]/60 hover:text-[#8B5CF6] disabled:opacity-50 dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Row: Quota Arc Meter + 5-Hour Stacked Activity Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Quota Meter Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] p-4 dark:border-[#252D40] dark:bg-[#101525] lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
              <Gauge className="h-3.5 w-3.5 text-[#8B5CF6]" />
              Token Quota Meter
            </span>
            <span className="font-mono text-[11px] text-[#526079] tabular-nums dark:text-[#929AAF]">
              {formatTokenCount(totalTokens)} / {tokensLimit ? formatTokenCount(tokensLimit) : '∞'}
            </span>
          </div>

          <div className="my-3">
            <QuotaArcGauge
              pct={
                status === 'unlimited'
                  ? totalTokens > 0
                    ? 18
                    : 0
                  : totalTokens > 0
                    ? Math.max(1.5, quotaPct)
                    : 0
              }
              strokeColor={healthMeta.stroke}
              primaryText={
                status === 'unlimited'
                  ? formatTokenCount(totalTokens)
                  : totalTokens > 0 && quotaPct === 0
                    ? '<1%'
                    : `${quotaPct}%`
              }
              secondaryText={
                status === 'unlimited'
                  ? 'tokens used (unlimited)'
                  : `${formatTokenCount(remainingTokens)} remaining`
              }
            />
          </div>

          {/* Prompt vs Completion Share Bar */}
          <div className="space-y-2 border-t border-[#D8E0EE] pt-3 dark:border-[#252D40]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#526079] dark:text-[#929AAF]">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: INPUT_COLOR }} />
                Input: <strong className="font-mono text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">{formatTokenCount(promptTokens)}</strong> ({promptSharePct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#526079] dark:text-[#929AAF]">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: OUTPUT_COLOR }} />
                Output: <strong className="font-mono text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">{formatTokenCount(completionTokens)}</strong> ({completionSharePct}%)
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
              {totalTokens > 0 && (
                <>
                  <div
                    style={{ width: `${promptSharePct}%`, backgroundColor: INPUT_COLOR }}
                    className="h-full transition-all"
                  />
                  <div
                    style={{ width: `${completionSharePct}%`, backgroundColor: OUTPUT_COLOR }}
                    className="h-full transition-all"
                  />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
              <div className="rounded-lg bg-[#F6F8FC] px-2.5 py-1.5 dark:bg-[#111522]">
                <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">Turns</div>
                <div className="font-mono font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {breakdown?.turns ?? 0}
                </div>
              </div>
              <div className="rounded-lg bg-[#F6F8FC] px-2.5 py-1.5 dark:bg-[#111522]">
                <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">Avg / turn</div>
                <div className="font-mono font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {formatTokenCount(breakdown?.avgTokensPerTurn ?? 0)}
                </div>
              </div>
              <div className="rounded-lg bg-[#F6F8FC] px-2.5 py-1.5 dark:bg-[#111522]">
                <div className="text-[10px] text-[#526079] dark:text-[#929AAF]">Est. left</div>
                <div className="font-mono font-semibold text-[#0F172A] tabular-nums dark:text-[#F5F7FF]">
                  {breakdown?.estimatedTurnsRemaining == null
                    ? status === 'unlimited'
                      ? '∞'
                      : '—'
                    : `~${formatTokenCount(breakdown.estimatedTurnsRemaining)}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5-Hour Stacked Activity Bar Chart */}
        <div className="flex flex-col justify-between rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] p-4 dark:border-[#252D40] dark:bg-[#101525] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
              <Activity className="h-3.5 w-3.5 text-[#8B5CF6]" />
              {breakdown?.windowHours ?? USAGE_WINDOW_HOURS}-Hour Token Activity (UTC)
            </span>
            <div className="flex items-center gap-3 text-[10px] text-[#526079] dark:text-[#929AAF]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: INPUT_COLOR }} />
                Input
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: OUTPUT_COLOR }} />
                Output
              </span>
            </div>
          </div>

          <div className="mt-4 flex h-[172px] flex-col justify-end">
            {totalTokens === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#D8E0EE] text-xs text-[#526079] dark:border-[#252D40] dark:text-[#929AAF]">
                No token activity recorded in this window yet — send a chat message to populate live telemetry.
              </div>
            ) : (
              <div className="relative flex h-full items-end gap-3 border-b border-[#D8E0EE] px-2 pb-1 dark:border-[#252D40]">
                {/* Horizontal guide lines */}
                <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-[#D8E0EE]/70 dark:border-[#252D40]/70" />
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#D8E0EE]/70 dark:border-[#252D40]/70" />

                {buckets.map((bucket, idx) => {
                  const total = Math.max(bucket.totalTokens, bucket.promptTokens + bucket.completionTokens);
                  const barHeightPct = total > 0 ? Math.max(8, Math.round((total / maxBucketTotal) * 100)) : 0;
                  const outPctOfBar = total > 0 ? Math.round((bucket.completionTokens / total) * 100) : 0;
                  const inPctOfBar = Math.max(0, 100 - outPctOfBar);
                  const isActive = activeBucketIdx === idx;
                  return (
                    <button
                      key={bucket.startIso}
                      type="button"
                      onMouseEnter={() => setActiveBucketIdx(idx)}
                      onMouseLeave={() => setActiveBucketIdx(null)}
                      onFocus={() => setActiveBucketIdx(idx)}
                      onBlur={() => setActiveBucketIdx(null)}
                      aria-label={`${bucket.label}: ${formatTokenCount(total)} tokens (${formatTokenCount(bucket.promptTokens)} input, ${formatTokenCount(bucket.completionTokens)} output)`}
                      className={`group relative flex h-full flex-1 flex-col items-center justify-end rounded-t-lg transition-colors ${
                        isActive ? 'bg-[#F6F8FC] dark:bg-[#111522]' : ''
                      }`}
                    >
                      <span className="mb-1 font-mono text-[10px] text-[#526079] tabular-nums dark:text-[#929AAF]">
                        {total > 0 ? formatTokenCount(total) : ''}
                      </span>
                      {total > 0 ? (
                        <div
                          className="flex w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-t-md transition-all"
                          style={{ height: `${barHeightPct}%` }}
                        >
                          <div
                            style={{ height: `${outPctOfBar}%`, backgroundColor: OUTPUT_COLOR }}
                            className="w-full"
                          />
                          <div
                            style={{ height: `${inPctOfBar}%`, backgroundColor: INPUT_COLOR }}
                            className="w-full"
                          />
                        </div>
                      ) : (
                        <div className="h-[2px] w-full max-w-[44px] rounded-full bg-[#D8E0EE] dark:bg-[#252D40]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* X-axis labels */}
          {totalTokens > 0 && (
            <div className="mt-1.5 flex items-center gap-3 px-2">
              {buckets.map((bucket) => (
                <div
                  key={`label-${bucket.startIso}`}
                  className="flex-1 text-center font-mono text-[10px] text-[#526079] tabular-nums dark:text-[#929AAF]"
                >
                  {bucket.label}
                </div>
              ))}
            </div>
          )}

          {/* Hover Detail Strip */}
          <div className="mt-3 flex min-h-[28px] flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6F8FC] px-3 py-1.5 text-[11px] text-[#526079] dark:bg-[#111522] dark:text-[#929AAF]">
            {hoveredBucket ? (
              <>
                <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                  {hoveredBucket.label} UTC
                </span>
                <span className="font-mono tabular-nums">
                  In {formatTokenCount(hoveredBucket.promptTokens)} · Out {formatTokenCount(hoveredBucket.completionTokens)} · Total{' '}
                  <strong className="text-[#0F172A] dark:text-[#F5F7FF]">
                    {formatTokenCount(hoveredBucket.totalTokens)}
                  </strong>{' '}
                  ({hoveredBucket.turns} {hoveredBucket.turns === 1 ? 'turn' : 'turns'})
                </span>
              </>
            ) : (
              <span>Hover or focus any hourly bar to inspect exact prompt vs completion tokens.</span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Capability Breakdown + Model Breakdown */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] p-4 dark:border-[#252D40] dark:bg-[#101525]">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
            <Layers className="h-3.5 w-3.5 text-[#8B5CF6]" />
            <span>Breakdown by Capability</span>
          </div>
          {categories.length === 0 ? (
            <p className="text-xs text-[#526079] dark:text-[#929AAF]">
              Capability shares will appear after your next conversation turn.
            </p>
          ) : (
            <div className="space-y-2.5">
              {categories.map((cat) => (
                <div key={cat.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-[#0F172A] dark:text-[#F5F7FF]">
                      {cat.label}
                      {cat.turns > 0 && (
                        <span className="ml-1.5 font-normal text-[#526079] dark:text-[#929AAF]">
                          ({cat.turns} {cat.turns === 1 ? 'turn' : 'turns'})
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[#526079] tabular-nums dark:text-[#929AAF]">
                      {formatTokenCount(cat.totalTokens)} · {cat.sharePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, cat.sharePct)}%`,
                        backgroundColor: CATEGORY_COLORS[cat.key] || '#8B5CF6',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] p-4 dark:border-[#252D40] dark:bg-[#101525]">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F5F7FF]">
            <Cpu className="h-3.5 w-3.5 text-[#8B5CF6]" />
            <span>Breakdown by Model</span>
          </div>
          {models.length === 0 ? (
            <p className="text-xs text-[#526079] dark:text-[#929AAF]">
              Model distribution will populate automatically as Vesper routes requests.
            </p>
          ) : (
            <div className="space-y-2.5">
              {models.map((mod) => (
                <div key={mod.modelUsed} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-[#0F172A] dark:text-[#F5F7FF]">
                      {mod.modelUsed}
                    </span>
                    <span className="shrink-0 font-mono text-[#526079] tabular-nums dark:text-[#929AAF]">
                      {formatTokenCount(mod.totalTokens)} · {mod.turns}t ({mod.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#D8E0EE] dark:bg-[#252D40]">
                    <div
                      className="h-full rounded-full bg-[#22D3EE] transition-all"
                      style={{ width: `${Math.max(4, mod.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
