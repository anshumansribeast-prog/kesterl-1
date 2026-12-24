import type { SubscriptionPlan, SubscriptionTierId } from '../types/assistant.ts';

export const KESTREL_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Essential AI chat with daily starter caps',
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    maxConcurrentAgents: 2,
    maxDailyTasks: 15,
    maxDailyMessages: 15,
    maxDailyImages: 2,
    maxContextTurns: 8,
    allowDeepReasoning: false,
    allowAllAspectRatios: false,
    allowHdExport: false,
    allowWebGrounding: false,
    allowLiveVoice: false,
    features: [
      '15 AI messages per 5-hour window (8-turn memory context)',
      '2 Image generations per 5-hour window (1:1 aspect ratio, 1K PNG)',
      'Fast & Balanced chat in English, Hindi & Hinglish',
      'Personal Memory Notes & code syntax formatting',
      'Interactive Website & 2D/3D Game Builder with ZIP export',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Everything unlocked — your single upgrade plan',
    priceMonthlyUsd: 9,
    priceAnnualUsd: 86,
    maxConcurrentAgents: 12,
    maxDailyTasks: 250,
    maxDailyMessages: 250,
    maxDailyImages: 40,
    maxContextTurns: 24,
    allowDeepReasoning: true,
    allowAllAspectRatios: true,
    allowHdExport: true,
    allowWebGrounding: true,
    allowLiveVoice: false,
    recommended: true,
    features: [
      '250 AI messages per 5-hour window with 24-turn memory context',
      '40 Image generations per 5-hour window across all 5 ratios + 2K PNG',
      'Deep Think reasoning toggle for architecture, math & debugging',
      'Live Internet Lookup Pipeline & HD Video Studio export',
      'Interactive Website Builder (ZIP export), 2D/3D Games & Projects',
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
    maxContextTurns: 32,
    allowDeepReasoning: true,
    allowAllAspectRatios: true,
    allowHdExport: true,
    allowWebGrounding: true,
    allowLiveVoice: false,
    features: [
      'Unlimited AI messages & unlimited Image Studio artwork',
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
