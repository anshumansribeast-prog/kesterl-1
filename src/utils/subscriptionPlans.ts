import type { SubscriptionPlan, SubscriptionTierId } from '../types/assistant.ts';

export const KESTREL_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Independent workspace with daily starter caps',
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    maxConcurrentAgents: 2,
    maxDailyTasks: 15,
    maxDailyMessages: 15,
    maxDailyImages: 2,
    maxDailyTokens: 50_000,
    maxContextTurns: 8,
    allowDeepReasoning: false,
    allowAllAspectRatios: false,
    allowHdExport: false,
    allowWebGrounding: false,
    allowLiveVoice: false,
    features: [
      '15 messages & 50K tokens per 5-hour window (8-turn context)',
      '2 Vector Studio scenes per 5-hour window (1:1 SVG & 1K PNG)',
      'Independent English, Hindi & Hinglish chat with live search',
      'Personal Memory Notes & formatted code blocks',
      'HTML5 Website & 2D/3D Game Builder with ZIP export',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Higher quotas, Deep Think planner & HD exports',
    priceMonthlyUsd: 9,
    priceAnnualUsd: 86,
    maxConcurrentAgents: 12,
    maxDailyTasks: 250,
    maxDailyMessages: 250,
    maxDailyImages: 40,
    maxDailyTokens: 1_500_000,
    maxContextTurns: 24,
    allowDeepReasoning: true,
    allowAllAspectRatios: true,
    allowHdExport: true,
    allowWebGrounding: true,
    allowLiveVoice: false,
    recommended: true,
    features: [
      '250 messages & 1.5M tokens per 5-hour window (24-turn context)',
      '40 Vector Studio scenes per 5-hour window (5 ratios + 2K PNG/SVG)',
      'Deep Think structured breakdown, math & multi-source comparison',
      'Multi-provider Live Web Pipeline & Motion Video (.webm) export',
      'HTML5 Website & Game Builder (ZIP export), Projects & Doc exports',
    ],
  },
  {
    id: 'max',
    name: 'Max',
    tagline: 'Legacy unlimited tier',
    priceMonthlyUsd: 24,
    priceAnnualUsd: 228,
    maxConcurrentAgents: 20,
    maxDailyTasks: 999999,
    maxDailyMessages: null,
    maxDailyImages: null,
    maxDailyTokens: null,
    maxContextTurns: 32,
    allowDeepReasoning: true,
    allowAllAspectRatios: true,
    allowHdExport: true,
    allowWebGrounding: true,
    allowLiveVoice: false,
    features: [
      'Unlimited AI messages, tokens & Image Studio artwork',
      'Maximum Deep Think depth with 32-turn persistent context',
      'HD Video Studio multi-ratio export & full Project Workbench',
      'Priority live internet lookup, multimodal file & code analysis',
      'Full billing invoice history & priority workspace speed',
    ],
  },
];

export const VESPER_SUBSCRIPTION_PLANS = KESTREL_SUBSCRIPTION_PLANS;

/** Single clean upgrade model shown in UI: Free ($0) and one paid plan (Pro). */
export const VESPER_VISIBLE_PLANS: SubscriptionPlan[] =
  KESTREL_SUBSCRIPTION_PLANS.filter((p) => p.id === 'free' || p.id === 'pro');

export function getSubscriptionPlanById(
  planId?: string | null,
): SubscriptionPlan {
  const match = KESTREL_SUBSCRIPTION_PLANS.find((p) => p.id === planId);
  return match ?? KESTREL_SUBSCRIPTION_PLANS[0];
}

export function isValidSubscriptionTier(
  tier: unknown,
): tier is SubscriptionTierId {
  return tier === 'free' || tier === 'pro' || tier === 'max';
}

export function formatTokenCount(count?: number | null): string {
  if (count === null || count === undefined) return 'Unlimited';
  const safe = Math.max(0, Math.round(count));
  if (safe >= 1_000_000) {
    const val = safe / 1_000_000;
    return `${val >= 10 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 1_000) {
    const val = safe / 1_000;
    return `${val >= 100 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(safe);
}

export function parseStripeReturnParams(
  search: string,
  hash: string,
): { stripeResult: 'success' | 'cancelled' | null; sessionId: string | null } {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search : search ? `?${search}` : '');
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  const hashParams = new URLSearchParams(hashQuery);

  const rawResult = searchParams.get('stripe') || hashParams.get('stripe');
  const rawSessionId = searchParams.get('session_id') || hashParams.get('session_id');
  const stripeResult =
    rawResult === 'success' || rawResult === 'cancelled' ? rawResult : null;
  const sessionId =
    rawSessionId && /^cs_[a-zA-Z0-9_]{8,200}$/.test(rawSessionId) ? rawSessionId : null;
  return { stripeResult, sessionId };
}
