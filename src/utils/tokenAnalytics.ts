import type {
  QuotaHealthStatus,
  TokenUsageBreakdown,
  TokenUsageCategoryKey,
  TokenUsageCategorySummary,
  TokenUsageEventRecord,
  TokenUsageHourlyBucket,
  TokenUsageModelSummary,
} from '../types/assistant.ts';
import { USAGE_WINDOW_HOURS } from './usageWindow.ts';

const CATEGORY_LABELS: Record<TokenUsageCategoryKey, string> = {
  conversational: 'Chat & Reasoning',
  coding: 'Code & Debugging',
  web_search: 'Web Grounded',
  knowledge_db: 'Knowledge DB',
  website_builder: 'Website Builder',
  media_studio: 'Image & Media Studio',
  other: 'Other Tasks',
};

export function mapRouteToTokenCategory(route?: string | null): TokenUsageCategoryKey {
  const r = String(route || '').toLowerCase().trim();
  if (!r) return 'conversational';
  if (r.includes('website') || r.includes('site')) return 'website_builder';
  if (r.includes('google_search') || r.includes('web') || r.includes('search')) return 'web_search';
  if (r.includes('verified_database') || r.includes('knowledge') || r.includes('rag') || r.includes('audit')) {
    return 'knowledge_db';
  }
  if (r.includes('image') || r.includes('video') || r.includes('media') || r.includes('animation')) {
    return 'media_studio';
  }
  if (r.includes('code') || r.includes('coding') || r.includes('debug')) return 'coding';
  if (r.includes('conversational') || r.includes('chat')) return 'conversational';
  return 'other';
}

export function getTokenCategoryLabel(key: TokenUsageCategoryKey): string {
  return CATEGORY_LABELS[key] ?? CATEGORY_LABELS.other;
}

export function getQuotaHealthStatus(
  used: number,
  limit: number | null,
  unlimited: boolean,
): { pct: number; status: QuotaHealthStatus } {
  if (unlimited || limit === null || limit <= 0) {
    return { pct: 0, status: 'unlimited' };
  }
  const safeUsed = Math.max(0, used);
  const rawPct = (safeUsed / limit) * 100;
  const pct = Math.min(100, Math.round(rawPct * 10) / 10);
  if (rawPct >= 90) return { pct, status: 'critical' };
  if (rawPct >= 70) return { pct, status: 'warning' };
  return { pct, status: 'healthy' };
}

function formatHourLabel(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  return `${hh}:00`;
}

export function buildTokenUsageBreakdown(input: {
  events: TokenUsageEventRecord[];
  windowStartedAt?: string;
  tokensUsed: number;
  promptTokens: number;
  completionTokens: number;
  tokensLimit: number | null;
  unlimited: boolean;
  nowMs?: number;
  windowHours?: number;
}): TokenUsageBreakdown {
  const windowHours = input.windowHours ?? USAGE_WINDOW_HOURS;
  const nowMs = input.nowMs ?? Date.now();
  const parsedStart = input.windowStartedAt ? Date.parse(input.windowStartedAt) : NaN;
  const hourMs = 60 * 60 * 1000;
  const baseStartMs = Number.isFinite(parsedStart)
    ? parsedStart
    : nowMs - windowHours * hourMs;
  const windowStartedAt = new Date(baseStartMs).toISOString();

  // Build 5 consecutive hourly slots anchored to the active window start (never drifting far past now)
  const effectiveWindowEndMs = Math.max(nowMs, baseStartMs + windowHours * hourMs);
  const slotStartAnchorMs = Number.isFinite(parsedStart)
    ? baseStartMs
    : Math.floor((effectiveWindowEndMs - (windowHours - 1) * hourMs) / hourMs) * hourMs;

  const hourlyBuckets: TokenUsageHourlyBucket[] = Array.from(
    { length: windowHours },
    (_, idx) => {
      const startMs = slotStartAnchorMs + idx * hourMs;
      return {
        label: formatHourLabel(startMs),
        startIso: new Date(startMs).toISOString(),
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        turns: 0,
      };
    },
  );

  const safeEvents = Array.isArray(input.events)
    ? input.events.filter((e) => {
        const ts = Date.parse(e.createdAt);
        return Number.isFinite(ts) && ts >= slotStartAnchorMs - hourMs;
      })
    : [];

  const categoryMap = new Map<
    TokenUsageCategoryKey,
    { promptTokens: number; completionTokens: number; totalTokens: number; turns: number }
  >();
  const modelMap = new Map<string, { totalTokens: number; turns: number }>();

  let eventsPrompt = 0;
  let eventsCompletion = 0;
  let eventsTotal = 0;

  for (const ev of safeEvents) {
    const prompt = Math.max(0, Math.round(ev.promptTokens));
    const completion = Math.max(0, Math.round(ev.completionTokens));
    const total = Math.max(prompt + completion, Math.round(ev.totalTokens));
    if (total <= 0) continue;

    eventsPrompt += prompt;
    eventsCompletion += completion;
    eventsTotal += total;

    const ts = Date.parse(ev.createdAt);
    const rawIdx = Math.floor((ts - slotStartAnchorMs) / hourMs);
    const bucketIdx = Math.max(0, Math.min(windowHours - 1, rawIdx));
    const bucket = hourlyBuckets[bucketIdx];
    bucket.promptTokens += prompt;
    bucket.completionTokens += completion;
    bucket.totalTokens += total;
    bucket.turns += 1;

    const catKey = ev.category || 'other';
    const existingCat = categoryMap.get(catKey) ?? {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      turns: 0,
    };
    existingCat.promptTokens += prompt;
    existingCat.completionTokens += completion;
    existingCat.totalTokens += total;
    existingCat.turns += 1;
    categoryMap.set(catKey, existingCat);

    const modelKey = (ev.modelUsed || 'vesper-engine').trim().slice(0, 64);
    const existingModel = modelMap.get(modelKey) ?? { totalTokens: 0, turns: 0 };
    existingModel.totalTokens += total;
    existingModel.turns += 1;
    modelMap.set(modelKey, existingModel);
  }

  const promptTokens = Math.max(Math.round(input.promptTokens || 0), eventsPrompt);
  const completionTokens = Math.max(Math.round(input.completionTokens || 0), eventsCompletion);
  const totalTokens = Math.max(
    Math.round(input.tokensUsed || 0),
    promptTokens + completionTokens,
    eventsTotal,
  );
  const hasGranularEvents = safeEvents.length > 0;
  const turns = hasGranularEvents ? safeEvents.length : totalTokens > 0 ? 1 : 0;

  // If pre-v8 aggregate tokens exist without per-turn events, surface them honestly under the current active bucket
  if (!hasGranularEvents && totalTokens > 0) {
    const activeIdx = Math.max(
      0,
      Math.min(windowHours - 1, Math.floor((nowMs - slotStartAnchorMs) / hourMs)),
    );
    hourlyBuckets[activeIdx].promptTokens = promptTokens;
    hourlyBuckets[activeIdx].completionTokens = completionTokens;
    hourlyBuckets[activeIdx].totalTokens = totalTokens;
    categoryMap.set('conversational', {
      promptTokens,
      completionTokens,
      totalTokens,
      turns: 0,
    });
  }

  const shareDenom = Math.max(1, totalTokens);
  const byCategory: TokenUsageCategorySummary[] = Array.from(categoryMap.entries())
    .map(([key, stats]) => ({
      key,
      label: getTokenCategoryLabel(key),
      promptTokens: stats.promptTokens,
      completionTokens: stats.completionTokens,
      totalTokens: stats.totalTokens,
      turns: stats.turns,
      sharePct: Math.min(100, Math.round((stats.totalTokens / shareDenom) * 1000) / 10),
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const byModel: TokenUsageModelSummary[] = Array.from(modelMap.entries())
    .map(([modelUsed, stats]) => ({
      modelUsed,
      totalTokens: stats.totalTokens,
      turns: stats.turns,
      sharePct: Math.min(100, Math.round((stats.totalTokens / shareDenom) * 1000) / 10),
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .slice(0, 6);

  const { pct: quotaPct, status } = getQuotaHealthStatus(
    totalTokens,
    input.tokensLimit,
    input.unlimited,
  );
  const remainingTokens =
    input.unlimited || input.tokensLimit === null
      ? null
      : Math.max(0, input.tokensLimit - totalTokens);
  const avgTokensPerTurn = turns > 0 ? Math.round(totalTokens / turns) : 0;
  const estimatedTurnsRemaining =
    remainingTokens !== null && avgTokensPerTurn > 0
      ? Math.floor(remainingTokens / avgTokensPerTurn)
      : null;

  return {
    windowHours,
    windowStartedAt,
    totalTokens,
    promptTokens,
    completionTokens,
    tokensLimit: input.unlimited ? null : input.tokensLimit,
    remainingTokens,
    turns,
    avgTokensPerTurn,
    estimatedTurnsRemaining,
    quotaPct,
    status,
    hourlyBuckets,
    byCategory,
    byModel,
    hasGranularEvents,
  };
}
